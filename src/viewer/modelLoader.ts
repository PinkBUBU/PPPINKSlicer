import * as THREE from 'three'
import JSZip from 'jszip'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import type { PlateModel, PrinterPreset } from '../../electron/shared'

/**
 * Checks if a .3mf file on disk is a PPPINKSlicer multi-plate project archive
 * (contains Metadata/pppink_project.json) so drag-drop / import opens it as a full project.
 */
export async function isPppinkProject3mf(filePath: string): Promise<boolean> {
  if (!filePath.toLowerCase().endsWith('.3mf')) return false
  try {
    const base64 = await window.pppink.readFileBase64(filePath)
    if (!base64) return false
    const zip = await JSZip.loadAsync(base64ToArrayBuffer(base64))
    return Boolean(zip.file('Metadata/pppink_project.json'))
  } catch {
    return false
  }
}

const geometryCache = new Map<string, THREE.BufferGeometry>()

export function getCachedGeometry(id: string): THREE.BufferGeometry | undefined {
  return geometryCache.get(id)
}

export function setCachedGeometry(id: string, geo: THREE.BufferGeometry): void {
  geometryCache.set(id, geo)
}

export function cloneCachedGeometry(origId: string, newId: string): void {
  const g = geometryCache.get(origId)
  if (g) geometryCache.set(newId, g.clone())
}

export function removeCachedGeometry(id: string): void {
  const g = geometryCache.get(id)
  if (g) {
    g.dispose()
    geometryCache.delete(id)
  }
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64)
  const len = binaryString.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/**
 * Merges ALL Mesh children in an OBJ/3MF scene graph into one BufferGeometry,
 * preserving each child's world transform so multi-part models never lose parts.
 */
function mergeAllMeshes(object: THREE.Object3D): THREE.BufferGeometry | null {
  object.updateMatrixWorld(true)
  const positions: number[] = []

  object.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return
    const mesh = child as THREE.Mesh
    if (!mesh.geometry) return

    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
    g.applyMatrix4(mesh.matrixWorld)
    const pos = g.getAttribute('position')
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      }
    }
    g.dispose()
  })

  if (positions.length === 0) return null
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  merged.computeVertexNormals()
  return merged
}

export function parseStlBufferToGeometry(buffer: ArrayBuffer): THREE.BufferGeometry {
  const geometry = new STLLoader().parse(buffer)
  geometry.rotateX(-Math.PI / 2)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const center = new THREE.Vector3()
  box.getCenter(center)
  geometry.translate(-center.x, -box.min.y, -center.z)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

export async function loadModelFromPath(
  filePath: string,
  defaultColor: string
): Promise<PlateModel> {
  const base64 = await window.pppink.readFileBase64(filePath)
  const buffer = base64ToArrayBuffer(base64)
  const ext = filePath.split('.').pop()?.toLowerCase() ?? 'stl'
  const fileName = filePath.split(/[\\/]/).pop() ?? 'model.stl'

  let geometry: THREE.BufferGeometry | null = null
  let format: 'stl' | 'obj' | '3mf' = 'stl'

  if (ext === 'obj') {
    format = 'obj'
    const text = new TextDecoder().decode(buffer)
    const group = new OBJLoader().parse(text)
    geometry = mergeAllMeshes(group)
  } else if (ext === '3mf') {
    format = '3mf'
    const group = new ThreeMFLoader().parse(buffer)
    geometry = mergeAllMeshes(group)
  } else {
    format = 'stl'
    geometry = new STLLoader().parse(buffer)
  }

  if (!geometry) {
    throw new Error(`无法解析模型文件：${fileName}`)
  }

  // Convert printer Z-up to Three.js Y-up
  geometry.rotateX(-Math.PI / 2)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const center = new THREE.Vector3()
  const size = new THREE.Vector3()
  box.getCenter(center)
  box.getSize(size)

  // Center X/Z at 0, place bottom on bed (Y = 0)
  geometry.translate(-center.x, -box.min.y, -center.z)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()

  const id = `model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  geometryCache.set(id, geometry)

  return {
    id,
    name: fileName,
    filePath,
    format,
    color: defaultColor,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    size: [+size.x.toFixed(1), +size.z.toFixed(1), +size.y.toFixed(1)],
    visible: true
  }
}

/**
 * Serializes a non-indexed BufferGeometry (already in printer Z-up coordinates) to Binary STL bytes.
 */
export function geometryToBinaryStl(geometry: THREE.BufferGeometry): Uint8Array {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry
  const pos = nonIndexed.getAttribute('position')
  const triCount = Math.floor(pos.count / 3)
  const buf = new ArrayBuffer(84 + triCount * 50)
  const view = new DataView(buf)

  // 80-byte header
  const header = 'PPPINKSlicer Binary STL'
  for (let i = 0; i < header.length; i++) {
    view.setUint8(i, header.charCodeAt(i))
  }
  view.setUint32(80, triCount, true)

  const vA = new THREE.Vector3()
  const vB = new THREE.Vector3()
  const vC = new THREE.Vector3()
  const cb = new THREE.Vector3()
  const ab = new THREE.Vector3()

  let offset = 84
  for (let i = 0; i < triCount; i++) {
    const i3 = i * 3
    vA.fromBufferAttribute(pos, i3)
    vB.fromBufferAttribute(pos, i3 + 1)
    vC.fromBufferAttribute(pos, i3 + 2)
    cb.subVectors(vC, vB)
    ab.subVectors(vA, vB)
    cb.cross(ab).normalize()

    view.setFloat32(offset, cb.x, true)
    view.setFloat32(offset + 4, cb.y, true)
    view.setFloat32(offset + 8, cb.z, true)

    view.setFloat32(offset + 12, vA.x, true)
    view.setFloat32(offset + 16, vA.y, true)
    view.setFloat32(offset + 20, vA.z, true)

    view.setFloat32(offset + 24, vB.x, true)
    view.setFloat32(offset + 28, vB.y, true)
    view.setFloat32(offset + 32, vB.z, true)

    view.setFloat32(offset + 36, vC.x, true)
    view.setFloat32(offset + 40, vC.y, true)
    view.setFloat32(offset + 44, vC.z, true)

    view.setUint16(offset + 48, 0, true)
    offset += 50
  }

  if (nonIndexed !== geometry) nonIndexed.dispose()
  return new Uint8Array(buf)
}

/**
 * Exports a single model's un-transformed geometry (back in Z-up) for embedding inside .3mf project files.
 */
export function exportModelGeometryToStlBytes(modelId: string): Uint8Array | null {
  const cached = geometryCache.get(modelId)
  if (!cached) return null
  const g = cached.clone()
  g.rotateX(Math.PI / 2)
  const bytes = geometryToBinaryStl(g)
  g.dispose()
  return bytes
}

/**
 * Bakes ALL visible models on a plate with their exact 3D position, rotation, and non-uniform scale
 * into a single Binary STL positioned on the printer's bed (Z-up, origin at [0,0]..[bedW,bedD]).
 * Ensures 100% WYSIWYG slicing for single or multiple models!
 */
export function exportPlateAsBakedBinaryStlBase64(
  models: PlateModel[],
  printer: PrinterPreset
): string | null {
  const allPositions: number[] = []
  const halfW = printer.bedWidth / 2
  const halfD = printer.bedDepth / 2

  for (const model of models) {
    if (!model.visible) continue
    const cached = geometryCache.get(model.id)
    if (!cached) continue

    const g = cached.index ? cached.toNonIndexed() : cached.clone()

    // Apply exact Three.js transform matrix (position, rotation, non-uniform scale)
    const mat = new THREE.Matrix4()
    const quat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(model.rotation[0]),
        THREE.MathUtils.degToRad(model.rotation[2]),
        THREE.MathUtils.degToRad(model.rotation[1]),
        'XYZ'
      )
    )
    const pos = new THREE.Vector3(model.position[0], model.position[2], -model.position[1])
    const scl = new THREE.Vector3(model.scale[0], model.scale[1], model.scale[2])
    mat.compose(pos, quat, scl)
    g.applyMatrix4(mat)

    // Ensure bottom does not dip below Y=0 after arbitrary rotation
    g.computeBoundingBox()
    if (g.boundingBox && g.boundingBox.min.y < 0) {
      g.translate(0, -g.boundingBox.min.y, 0)
    }

    // Convert Three.js Y-up back to printer Z-up and shift origin to bed center
    g.rotateX(Math.PI / 2)
    g.translate(halfW, halfD, 0)

    const pAttr = g.getAttribute('position')
    for (let i = 0; i < pAttr.count; i++) {
      allPositions.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i))
    }
    g.dispose()
  }

  if (allPositions.length === 0) return null
  const combined = new THREE.BufferGeometry()
  combined.setAttribute('position', new THREE.Float32BufferAttribute(allPositions, 3))
  const bytes = geometryToBinaryStl(combined)
  combined.dispose()
  return uint8ToBase64(bytes)
}
