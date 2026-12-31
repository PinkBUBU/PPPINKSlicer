import * as THREE from 'three'

export interface SplitPartResult {
  geometry: THREE.BufferGeometry
  size: [number, number, number] // [width X, depth Y_printer, height Z_printer]
  offsetBedXY: [number, number] // [dx_printer, dy_printer] relative to original model center
}

export interface AutoOrientResult {
  rotation: [number, number, number] // [rx, ry, rz] degrees matching PlateModel.rotation
  overhangArea: number
  bedContactArea: number
}

/**
 * Splits a multi-shell mesh into independent connected components using spatial vertex welding + Union-Find.
 * Works on both indexed and non-indexed (STL triangle soup) BufferGeometries.
 */
export function splitConnectedComponents(source: THREE.BufferGeometry): SplitPartResult[] {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone()
  const pos = nonIndexed.getAttribute('position')
  const triCount = Math.floor(pos.count / 3)
  if (triCount < 4) {
    nonIndexed.dispose()
    return []
  }

  // Assign a canonical welded vertex ID (1-micron quantization) to every vertex
  const vertMap = new Map<string, number>()
  const triVerts = new Int32Array(triCount * 3)
  let nextVertId = 0

  for (let i = 0; i < triCount * 3; i++) {
    const x = Math.round(pos.getX(i) * 1000)
    const y = Math.round(pos.getY(i) * 1000)
    const z = Math.round(pos.getZ(i) * 1000)
    const key = `${x},${y},${z}`
    let vid = vertMap.get(key)
    if (vid === undefined) {
      vid = nextVertId++
      vertMap.set(key, vid)
    }
    triVerts[i] = vid
  }

  // Disjoint Set Union over welded vertices
  const parent = new Int32Array(nextVertId)
  for (let i = 0; i < nextVertId; i++) parent[i] = i

  const find = (x: number): number => {
    let r = x
    while (parent[r] !== r) r = parent[r]
    let cur = x
    while (parent[cur] !== r) {
      const next = parent[cur]
      parent[cur] = r
      cur = next
    }
    return r
  }

  const union = (a: number, b: number): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  for (let t = 0; t < triCount; t++) {
    const a = triVerts[t * 3]
    const b = triVerts[t * 3 + 1]
    const c = triVerts[t * 3 + 2]
    union(a, b)
    union(b, c)
  }

  // Group triangles by root component
  const groups = new Map<number, number[]>()
  for (let t = 0; t < triCount; t++) {
    const root = find(triVerts[t * 3])
    let arr = groups.get(root)
    if (!arr) {
      arr = []
      groups.set(root, arr)
    }
    const i3 = t * 3
    for (let k = 0; k < 3; k++) {
      arr.push(pos.getX(i3 + k), pos.getY(i3 + k), pos.getZ(i3 + k))
    }
  }

  nonIndexed.dispose()

  const parts: SplitPartResult[] = []
  for (const coords of groups.values()) {
    if (coords.length < 12) continue // skip degenerate <4-tri fragments
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3))
    geo.computeBoundingBox()
    const box = geo.boundingBox!
    const center = new THREE.Vector3()
    const size = new THREE.Vector3()
    box.getCenter(center)
    box.getSize(size)

    // Re-center part on X/Z and rest bottom at Y=0
    geo.translate(-center.x, -box.min.y, -center.z)
    geo.computeVertexNormals()
    geo.computeBoundingBox()

    parts.push({
      geometry: geo,
      size: [+size.x.toFixed(1), +size.z.toFixed(1), +size.y.toFixed(1)],
      offsetBedXY: [+center.x.toFixed(2), +(-center.z).toFixed(2)]
    })
  }

  return parts
}

/**
 * Evaluates candidate orientations (6 cardinal axes + top planar face-normal clusters)
 * to minimize >45° overhang area while maximizing flat bed contact area.
 */
export function computeAutoOrient(source: THREE.BufferGeometry): AutoOrientResult {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone()
  const pos = nonIndexed.getAttribute('position')
  const triCount = Math.floor(pos.count / 3)

  if (triCount === 0) {
    nonIndexed.dispose()
    return { rotation: [0, 0, 0], overhangArea: 0, bedContactArea: 0 }
  }

  const stride = triCount > 18000 ? Math.ceil(triCount / 18000) : 1
  const v0 = new THREE.Vector3()
  const v1 = new THREE.Vector3()
  const v2 = new THREE.Vector3()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const n = new THREE.Vector3()

  // Extract sampled triangles & cluster major planar face normals
  const tris: Array<{
    a: THREE.Vector3
    b: THREE.Vector3
    c: THREE.Vector3
    normal: THREE.Vector3
    area: number
  }> = []
  const normalClusters = new Map<string, { sum: THREE.Vector3; area: number }>()

  for (let t = 0; t < triCount; t += stride) {
    const i3 = t * 3
    v0.fromBufferAttribute(pos, i3)
    v1.fromBufferAttribute(pos, i3 + 1)
    v2.fromBufferAttribute(pos, i3 + 2)
    e1.subVectors(v1, v0)
    e2.subVectors(v2, v0)
    n.crossVectors(e1, e2)
    const len = n.length()
    if (len < 1e-8) continue
    const area = len * 0.5
    n.divideScalar(len)

    tris.push({
      a: v0.clone(),
      b: v1.clone(),
      c: v2.clone(),
      normal: n.clone(),
      area
    })

    const key = `${Math.round(n.x * 10)},${Math.round(n.y * 10)},${Math.round(n.z * 10)}`
    const cur = normalClusters.get(key)
    if (cur) {
      cur.sum.addScaledVector(n, area)
      cur.area += area
    } else {
      normalClusters.set(key, { sum: n.clone().multiplyScalar(area), area })
    }
  }

  nonIndexed.dispose()

  // Candidate "down" directions (unit vectors in local space that we will align to (0, -1, 0))
  const candidates: THREE.Vector3[] = [
    new THREE.Vector3(0, -1, 0), // current orientation
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1)
  ]

  const topClusters = Array.from(normalClusters.values())
    .sort((a, b) => b.area - a.area)
    .slice(0, 8)
  for (const cl of topClusters) {
    if (cl.sum.lengthSq() > 1e-6) {
      const dir = cl.sum.clone().normalize()
      if (!candidates.some((c) => c.dot(dir) > 0.995)) {
        candidates.push(dir)
      }
    }
  }

  const DOWN = new THREE.Vector3(0, -1, 0)
  const OVERHANG_COS = Math.cos(THREE.MathUtils.degToRad(45)) // ~0.7071
  const q = new THREE.Quaternion()
  const rotN = new THREE.Vector3()
  const ra = new THREE.Vector3()
  const rb = new THREE.Vector3()
  const rc = new THREE.Vector3()

  let bestScore = Infinity
  let bestQuat = new THREE.Quaternion()
  let bestOverhang = 0
  let bestContact = 0

  for (const downDir of candidates) {
    // Handle exact antiparallel vector (0, 1, 0) -> (0, -1, 0)
    if (downDir.dot(DOWN) < -0.9999) {
      q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
    } else {
      q.setFromUnitVectors(downDir, DOWN)
    }

    // First pass: find minY in this orientation
    let minY = Infinity
    for (const tri of tris) {
      const ya = ra.copy(tri.a).applyQuaternion(q).y
      const yb = rb.copy(tri.b).applyQuaternion(q).y
      const yc = rc.copy(tri.c).applyQuaternion(q).y
      if (ya < minY) minY = ya
      if (yb < minY) minY = yb
      if (yc < minY) minY = yc
    }

    // Second pass: compute overhang area (>45 deg, elevated above bed) and flat bed contact area
    let overhangArea = 0
    let bedContactArea = 0
    const bedEps = minY + 0.35

    for (const tri of tris) {
      rotN.copy(tri.normal).applyQuaternion(q)
      if (rotN.y < -OVERHANG_COS) {
        const ya = ra.copy(tri.a).applyQuaternion(q).y
        const yb = rb.copy(tri.b).applyQuaternion(q).y
        const yc = rc.copy(tri.c).applyQuaternion(q).y
        const onBed = ya <= bedEps && yb <= bedEps && yc <= bedEps
        if (onBed && rotN.y < -0.95) {
          bedContactArea += tri.area
        } else if (!onBed) {
          overhangArea += tri.area * (-rotN.y)
        }
      }
    }

    const score = overhangArea * 2.5 - bedContactArea * 0.6
    if (score < bestScore - 1e-4) {
      bestScore = score
      bestQuat = q.clone()
      bestOverhang = overhangArea
      bestContact = bedContactArea
    }
  }

  // Convert Three.js quaternion back to PlateModel.rotation [rx, ry_printer, rz_printer]
  const euler = new THREE.Euler().setFromQuaternion(bestQuat, 'XYZ')
  const normDeg = (rad: number) => {
    let d = +THREE.MathUtils.radToDeg(rad).toFixed(1)
    if (Math.abs(d) < 0.1) d = 0
    return d
  }

  return {
    rotation: [normDeg(euler.x), normDeg(euler.z), normDeg(euler.y)],
    overhangArea: +bestOverhang.toFixed(1),
    bedContactArea: +bestContact.toFixed(1)
  }
}
