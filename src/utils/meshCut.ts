import * as THREE from 'three'

export interface CutMeshResult {
  lower: THREE.BufferGeometry | null
  upper: THREE.BufferGeometry | null
  lowerSize: [number, number, number]
  upperSize: [number, number, number]
}

function pushTri(arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
  arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
}

function intersectAtY(a: THREE.Vector3, b: THREE.Vector3, y: number): THREE.Vector3 {
  const denom = b.y - a.y
  const t = Math.abs(denom) < 1e-9 ? 0.5 : (y - a.y) / denom
  return new THREE.Vector3(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t)
}

function pointInPolygon2D(pt: THREE.Vector2, poly: THREE.Vector2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const yi = poly[i].y
    const xj = poly[j].x
    const yj = poly[j].y
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Chains unordered 2D cut segments into closed polygon loops, pairs holes with their
 * enclosing outer contours, and ear-clips each region with THREE.ShapeUtils.triangulateShape.
 */
function capCrossSection(
  cutEdges: Array<[THREE.Vector3, THREE.Vector3]>,
  cutY: number,
  lowerPos: number[],
  upperPos: number[]
): void {
  if (cutEdges.length < 3) return

  const keyOf = (v: THREE.Vector3) => `${Math.round(v.x * 1000)},${Math.round(v.z * 1000)}`
  const adj = new Map<string, Array<{ to: THREE.Vector3; toKey: string; used: boolean }>>()
  const coordOf = new Map<string, THREE.Vector3>()

  for (const [p1, p2] of cutEdges) {
    const k1 = keyOf(p1)
    const k2 = keyOf(p2)
    if (k1 === k2) continue
    coordOf.set(k1, p1)
    coordOf.set(k2, p2)
    let list = adj.get(k1)
    if (!list) {
      list = []
      adj.set(k1, list)
    }
    list.push({ to: p2, toKey: k2, used: false })
  }

  // Extract closed loops
  const loops: THREE.Vector2[][] = []
  for (const [startKey, edges] of adj.entries()) {
    for (const edge of edges) {
      if (edge.used) continue
      const startPt = coordOf.get(startKey)
      if (!startPt) continue
      const pts: THREE.Vector2[] = [new THREE.Vector2(startPt.x, startPt.z)]
      edge.used = true
      let curKey = edge.toKey
      let curPt = edge.to
      let guard = 0
      while (curKey !== startKey && guard < 100000) {
        guard++
        pts.push(new THREE.Vector2(curPt.x, curPt.z))
        const nextEdges = adj.get(curKey)
        const next = nextEdges?.find((e) => !e.used)
        if (!next) break
        next.used = true
        curKey = next.toKey
        curPt = next.to
      }
      if (curKey === startKey && pts.length >= 3) {
        loops.push(pts)
      }
    }
  }

  if (loops.length === 0) return

  // Compute absolute area and nesting depth of each loop to separate outer rings from holes
  const loopMeta = loops.map((pts) => ({
    pts,
    absArea: Math.abs(THREE.ShapeUtils.area(pts))
  }))
  loopMeta.sort((a, b) => b.absArea - a.absArea)

  const parentIdx = new Int32Array(loopMeta.length).fill(-1)
  const depth = new Int32Array(loopMeta.length).fill(0)

  for (let i = 0; i < loopMeta.length; i++) {
    const sample = loopMeta[i].pts[0]
    for (let j = i - 1; j >= 0; j--) {
      if (pointInPolygon2D(sample, loopMeta[j].pts)) {
        parentIdx[i] = j
        depth[i] = depth[j] + 1
        break
      }
    }
  }

  // Every even-depth loop is an outer contour; its direct children (depth + 1) are its holes
  for (let i = 0; i < loopMeta.length; i++) {
    if (depth[i] % 2 !== 0) continue
    const contour = loopMeta[i].pts
    const holes: THREE.Vector2[][] = []
    for (let j = i + 1; j < loopMeta.length; j++) {
      if (parentIdx[j] === i) holes.push(loopMeta[j].pts)
    }

    const faces = THREE.ShapeUtils.triangulateShape(contour, holes)
    const allPts: THREE.Vector2[] = [...contour]
    for (const h of holes) allPts.push(...h)

    for (const [ia, ib, ic] of faces) {
      const a2 = allPts[ia]
      const b2 = allPts[ib]
      const c2 = allPts[ic]
      if (!a2 || !b2 || !c2) continue

      // Check 2D cross product in (x, z): in Three.js Y-up, cross = (b.x-a.x)*(c.z-a.z) - (b.z-a.z)*(c.x-a.x)
      // For +Y normal (top cap of lower half), (b-a) x (c-a) has y = (b.z-a.z)*(c.x-a.x) - (b.x-a.x)*(c.z-a.z) > 0
      const crossY = (b2.y - a2.y) * (c2.x - a2.x) - (b2.x - a2.x) * (c2.y - a2.y)
      const va = new THREE.Vector3(a2.x, cutY, a2.y)
      const vb = new THREE.Vector3(b2.x, cutY, b2.y)
      const vc = new THREE.Vector3(c2.x, cutY, c2.y)

      if (crossY >= 0) {
        pushTri(lowerPos, va, vb, vc) // +Y normal
        pushTri(upperPos, va, vc, vb) // -Y normal
      } else {
        pushTri(lowerPos, va, vc, vb) // +Y normal
        pushTri(upperPos, va, vb, vc) // -Y normal
      }
    }
  }
}

function finalizeHalf(positions: number[]): {
  geo: THREE.BufferGeometry | null
  size: [number, number, number]
} {
  if (positions.length < 9) return { geo: null, size: [0, 0, 0] }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeBoundingBox()
  const box = geo.boundingBox!
  const center = new THREE.Vector3()
  const size = new THREE.Vector3()
  box.getCenter(center)
  box.getSize(size)
  geo.translate(-center.x, -box.min.y, -center.z)
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  return {
    geo,
    size: [+size.x.toFixed(1), +size.z.toFixed(1), +size.y.toFixed(1)]
  }
}

/**
 * Splits a Three.js BufferGeometry (Y-up, resting on Y=0) along horizontal plane y = cutY.
 * Caps the cut cross-section using polygon loop extraction + ear-clipping triangulation
 * so both convex, concave, and hollow/ring cross-sections stay manifold and preserve holes.
 */
export function splitGeometryAtHeight(
  source: THREE.BufferGeometry,
  cutY: number
): CutMeshResult {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone()
  const pos = nonIndexed.getAttribute('position')
  const triCount = Math.floor(pos.count / 3)

  // Nudge cut plane by sub-micron epsilon if any vertex is exactly coplanar with cutY
  // so stepped ledges / horizontal faces never emit degenerate zero-length or duplicate cut edges.
  let effectiveCutY = cutY
  for (let attempt = 0; attempt < 5; attempt++) {
    let coplanar = false
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - effectiveCutY) < 1e-5) {
        coplanar = true
        break
      }
    }
    if (!coplanar) break
    effectiveCutY += 1.37e-5
  }

  const lowerPos: number[] = []
  const upperPos: number[] = []
  const cutEdges: Array<[THREE.Vector3, THREE.Vector3]> = []

  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]

  for (let i = 0; i < triCount; i++) {
    const i3 = i * 3
    v[0].fromBufferAttribute(pos, i3)
    v[1].fromBufferAttribute(pos, i3 + 1)
    v[2].fromBufferAttribute(pos, i3 + 2)

    const above = [
      v[0].y >= effectiveCutY,
      v[1].y >= effectiveCutY,
      v[2].y >= effectiveCutY
    ]
    const aboveCount = (above[0] ? 1 : 0) + (above[1] ? 1 : 0) + (above[2] ? 1 : 0)

    if (aboveCount === 3) {
      pushTri(upperPos, v[0], v[1], v[2])
    } else if (aboveCount === 0) {
      pushTri(lowerPos, v[0], v[1], v[2])
    } else if (aboveCount === 1) {
      const idx0 = above[0] ? 0 : above[1] ? 1 : 2
      const a = v[idx0]
      const b = v[(idx0 + 1) % 3]
      const c = v[(idx0 + 2) % 3]
      const ab = intersectAtY(a, b, effectiveCutY)
      const ac = intersectAtY(a, c, effectiveCutY)

      pushTri(upperPos, a, ab, ac)
      pushTri(lowerPos, ab, b, c)
      pushTri(lowerPos, ab, c, ac)
      cutEdges.push([ab, ac])
    } else {
      const idx0 = !above[0] ? 0 : !above[1] ? 1 : 2
      const a = v[idx0]
      const b = v[(idx0 + 1) % 3]
      const c = v[(idx0 + 2) % 3]
      const ab = intersectAtY(a, b, effectiveCutY)
      const ac = intersectAtY(a, c, effectiveCutY)

      pushTri(lowerPos, a, ab, ac)
      pushTri(upperPos, ab, b, c)
      pushTri(upperPos, ab, c, ac)
      cutEdges.push([ac, ab])
    }
  }

  capCrossSection(cutEdges, effectiveCutY, lowerPos, upperPos)

  nonIndexed.dispose()

  const lowerRes = finalizeHalf(lowerPos)
  const upperRes = finalizeHalf(upperPos)

  return {
    lower: lowerRes.geo,
    upper: upperRes.geo,
    lowerSize: lowerRes.size,
    upperSize: upperRes.size
  }
}
