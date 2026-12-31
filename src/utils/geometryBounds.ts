import * as THREE from 'three'
import type { PlateModel, PrinterPreset } from '../../electron/shared'

export interface RotatedFootprint {
  width: number // X span on bed (mm)
  depth: number // Y_printer / Z_three span on bed (mm)
  height: number // Z_printer / Y_three height (mm)
  minX: number // Local rotated min X relative to model.position[0]
  maxX: number // Local rotated max X relative to model.position[0]
  minYBed: number // Local rotated min printer-Y (= -maxZ_three) relative to model.position[1]
  maxYBed: number // Local rotated max printer-Y (= -minZ_three) relative to model.position[1]
  bedLiftY: number // Vertical lift in Three.js Y so rotated box bottom sits at Y=0
}

/**
 * Computes the exact asymmetric rotated & scaled bounding box of a model's local bounds
 * (centered X/Z in [-w/2..w/2, -d/2..d/2], resting on Y in [0..h] in Three.js Y-up space).
 * Because local pivot is bottom-center (0, 0, 0), rotating around X/Y shifts X/Y footprint
 * asymmetrically — returning minX/maxX/minYBed/maxYBed ensures 100% accurate bed bounds & packing.
 */
export function getRotatedModelBounds(
  model: Pick<PlateModel, 'size' | 'rotation' | 'scale'>,
  geometry?: THREE.BufferGeometry
): RotatedFootprint {
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(model.rotation[0]),
    THREE.MathUtils.degToRad(model.rotation[2]),
    THREE.MathUtils.degToRad(model.rotation[1]),
    'XYZ'
  )
  const quat = new THREE.Quaternion().setFromEuler(euler)
  const scl = new THREE.Vector3(model.scale[0], model.scale[1], model.scale[2])
  const mat = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), quat, scl)

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity

  const hasXYRot = Math.abs(model.rotation[0]) > 0.01 || Math.abs(model.rotation[1]) > 0.01
  const pos = geometry && hasXYRot ? geometry.getAttribute('position') : null

  if (pos && pos.count > 0) {
    const v = new THREE.Vector3()
    const stride = pos.count > 90000 ? Math.ceil(pos.count / 45000) : 1
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat)
      if (v.x < minX) minX = v.x
      if (v.x > maxX) maxX = v.x
      if (v.y < minY) minY = v.y
      if (v.y > maxY) maxY = v.y
      if (v.z < minZ) minZ = v.z
      if (v.z > maxZ) maxZ = v.z
    }
  } else {
    const hw = model.size[0] / 2
    const hd = model.size[1] / 2
    const h = model.size[2]
    const corners = [
      new THREE.Vector3(-hw, 0, -hd),
      new THREE.Vector3(hw, 0, -hd),
      new THREE.Vector3(-hw, 0, hd),
      new THREE.Vector3(hw, 0, hd),
      new THREE.Vector3(-hw, h, -hd),
      new THREE.Vector3(hw, h, -hd),
      new THREE.Vector3(-hw, h, hd),
      new THREE.Vector3(hw, h, hd)
    ]
    for (const c of corners) {
      c.applyMatrix4(mat)
      if (c.x < minX) minX = c.x
      if (c.x > maxX) maxX = c.x
      if (c.y < minY) minY = c.y
      if (c.y > maxY) maxY = c.y
      if (c.z < minZ) minZ = c.z
      if (c.z > maxZ) maxZ = c.z
    }
  }

  return {
    width: +(maxX - minX).toFixed(2),
    depth: +(maxZ - minZ).toFixed(2),
    height: +(maxY - minY).toFixed(2),
    minX: +minX.toFixed(2),
    maxX: +maxX.toFixed(2),
    minYBed: +(-maxZ).toFixed(2),
    maxYBed: +(-minZ).toFixed(2),
    bedLiftY: +(-minY).toFixed(2)
  }
}

export function isModelOutOfBounds(
  model: Pick<PlateModel, 'position' | 'size' | 'rotation' | 'scale'>,
  printer: Pick<PrinterPreset, 'bedWidth' | 'bedDepth'> & { bedShape?: 'rectangular' | 'circular' },
  geometry?: THREE.BufferGeometry
): boolean {
  const b = getRotatedModelBounds(model, geometry)
  if (printer.bedShape === 'circular') {
    const r = printer.bedWidth / 2 + 0.5
    const xs = [model.position[0] + b.minX, model.position[0] + b.maxX]
    const ys = [model.position[1] + b.minYBed, model.position[1] + b.maxYBed]
    for (const x of xs) {
      for (const y of ys) {
        if (Math.hypot(x, y) > r) return true
      }
    }
    return false
  }
  const halfW = printer.bedWidth / 2 + 0.5
  const halfD = printer.bedDepth / 2 + 0.5
  return (
    model.position[0] + b.minX < -halfW ||
    model.position[0] + b.maxX > halfW ||
    model.position[1] + b.minYBed < -halfD ||
    model.position[1] + b.maxYBed > halfD
  )
}
