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
  return new THREE.Vector3(
    a.x + (b.x - a.x) * t,
    y,
    a.z + (b.z - a.z) * t
  )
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
 * Caps the cut cross-section on both halves so both resulting meshes are sliceable solids.
 */
export function splitGeometryAtHeight(
  source: THREE.BufferGeometry,
  cutY: number
): CutMeshResult {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone()
  const pos = nonIndexed.getAttribute('position')
  const triCount = Math.floor(pos.count / 3)

  const lowerPos: number[] = []
  const upperPos: number[] = []
  const cutEdges: Array<[THREE.Vector3, THREE.Vector3]> = []

  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]

  for (let i = 0; i < triCount; i++) {
    const i3 = i * 3
    v[0].fromBufferAttribute(pos, i3)
    v[1].fromBufferAttribute(pos, i3 + 1)
    v[2].fromBufferAttribute(pos, i3 + 2)

    const above = [v[0].y >= cutY, v[1].y >= cutY, v[2].y >= cutY]
    const aboveCount = (above[0] ? 1 : 0) + (above[1] ? 1 : 0) + (above[2] ? 1 : 0)

    if (aboveCount === 3) {
      pushTri(upperPos, v[0], v[1], v[2])
    } else if (aboveCount === 0) {
      pushTri(lowerPos, v[0], v[1], v[2])
    } else if (aboveCount === 1) {
      // 1 vertex above, 2 below — rotate indices so idx0 is the lone upper vertex
      const idx0 = above[0] ? 0 : above[1] ? 1 : 2
      const a = v[idx0]
      const b = v[(idx0 + 1) % 3]
      const c = v[(idx0 + 2) % 3]
      const ab = intersectAtY(a, b, cutY)
      const ac = intersectAtY(a, c, cutY)

      pushTri(upperPos, a, ab, ac)
      pushTri(lowerPos, ab, b, c)
      pushTri(lowerPos, ab, c, ac)
      cutEdges.push([ab, ac])
    } else {
      // 2 vertices above, 1 below — rotate indices so idx0 is the lone lower vertex
      const idx0 = !above[0] ? 0 : !above[1] ? 1 : 2
      const a = v[idx0]
      const b = v[(idx0 + 1) % 3]
      const c = v[(idx0 + 2) % 3]
      const ab = intersectAtY(a, b, cutY)
      const ac = intersectAtY(a, c, cutY)

      pushTri(lowerPos, a, ab, ac)
      pushTri(upperPos, ab, b, c)
      pushTri(upperPos, ab, c, ac)
      cutEdges.push([ac, ab])
    }
  }

  // Cap both halves at y = cutY using centroid fan
  if (cutEdges.length >= 3) {
    const centroid = new THREE.Vector3()
    for (const [p1, p2] of cutEdges) {
      centroid.add(p1).add(p2)
    }
    centroid.divideScalar(cutEdges.length * 2)
    centroid.y = cutY

    for (const [p1, p2] of cutEdges) {
      // Top cap for lower half (+Y normal)
      pushTri(lowerPos, centroid, p2, p1)
      // Bottom cap for upper half (-Y normal)
      pushTri(upperPos, centroid, p1, p2)
    }
  }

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
