import * as THREE from 'three'
import type { PlateModel, PrinterPreset, ProjectFileData } from '../../electron/shared'
import { getCachedGeometry, exportModelGeometryToStlBytes } from '../viewer/modelLoader'
import type { ThreeMfWorkerRequest, WorkerMeshInput } from '../workers/threemfBuilder.worker'

function prepareZUpMeshPositions(
  model: PlateModel,
  geometry: THREE.BufferGeometry
): Float32Array {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone()

  const rotScaleMat = new THREE.Matrix4()
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(model.rotation[0]),
      THREE.MathUtils.degToRad(model.rotation[2]),
      THREE.MathUtils.degToRad(model.rotation[1]),
      'XYZ'
    )
  )
  const scl = new THREE.Vector3(model.scale[0], model.scale[1], model.scale[2])
  rotScaleMat.compose(new THREE.Vector3(0, 0, 0), quat, scl)
  nonIndexed.applyMatrix4(rotScaleMat)

  // Ensure rotated/scaled object's lowest point rests cleanly on Y = 0
  nonIndexed.computeBoundingBox()
  if (nonIndexed.boundingBox) {
    nonIndexed.translate(0, -nonIndexed.boundingBox.min.y, 0)
  }

  // Convert Three.js Y-up back to printer Z-up
  nonIndexed.rotateX(Math.PI / 2)

  const posAttr = nonIndexed.getAttribute('position')
  const copy = new Float32Array(posAttr.array.length)
  copy.set(posAttr.array as Float32Array)
  nonIndexed.dispose()
  return copy
}

function runThreeMfWorker(req: ThreeMfWorkerRequest, transferList: Transferable[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/threemfBuilder.worker.ts', import.meta.url), {
      type: 'module'
    })
    worker.onmessage = (ev: MessageEvent<{ base64: string }>) => {
      worker.terminate()
      resolve(ev.data.base64)
    }
    worker.onerror = (err) => {
      worker.terminate()
      reject(err)
    }
    worker.postMessage(req, transferList)
  })
}

/**
 * Asynchronously builds a spec-compliant multi-object 3MF archive in a Web Worker
 * so high-poly (500k+ triangle) models never freeze the UI thread.
 */
export async function buildPlate3mfBase64(
  models: PlateModel[],
  printer: PrinterPreset,
  suppressOverrides = false
): Promise<string | null> {
  const meshes: WorkerMeshInput[] = []
  const transfers: Transferable[] = []
  const originOffsetX = printer.originCenter ? 0 : printer.bedWidth / 2
  const originOffsetY = printer.originCenter ? 0 : printer.bedDepth / 2

  for (const model of models) {
    if (!model.visible) continue
    const geo = getCachedGeometry(model.id)
    if (!geo) continue
    const positions = prepareZUpMeshPositions(model, geo)
    transfers.push(positions.buffer)
    meshes.push({
      id: model.id,
      name: model.name,
      positions,
      tx: originOffsetX + model.position[0],
      ty: originOffsetY + model.position[1],
      tz: Math.max(0, model.position[2]),
      overrides: suppressOverrides ? undefined : model.overrides
    })
  }

  if (meshes.length === 0) return null
  return runThreeMfWorker({ meshes }, transfers)
}

/**
 * Asynchronously packages a full multi-plate .3mf project archive in a Web Worker.
 */
export async function buildProject3mfBase64(
  payload: ProjectFileData,
  printer: PrinterPreset
): Promise<string> {
  const meshes: WorkerMeshInput[] = []
  const transfers: Transferable[] = []

  for (let pIdx = 0; pIdx < payload.plates.length; pIdx++) {
    const plate = payload.plates[pIdx]
    const plateOffsetX = pIdx * (printer.bedWidth + 40)
    for (const m of plate.models) {
      const geo = getCachedGeometry(m.id)
      const rawStlBytes = exportModelGeometryToStlBytes(m.id) ?? undefined
      if (rawStlBytes) transfers.push(rawStlBytes.buffer)

      if (geo) {
        const positions = prepareZUpMeshPositions(m, geo)
        transfers.push(positions.buffer)
        meshes.push({
          id: m.id,
          name: m.name,
          positions,
          tx: printer.bedWidth / 2 + m.position[0] + plateOffsetX,
          ty: printer.bedDepth / 2 + m.position[1],
          tz: Math.max(0, m.position[2]),
          rawStlBytes
        })
      }
    }
  }

  return runThreeMfWorker(
    { meshes, projectMetadataJson: JSON.stringify(payload, null, 2) },
    transfers
  )
}
