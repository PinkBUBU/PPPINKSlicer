export const TYPE_NAMES = [
  'External perimeter',
  'Perimeter',
  'Internal infill',
  'Solid infill',
  'Top solid infill',
  'Support material',
  'Skirt/Brim',
  'Other'
] as const

const TYPE_MAP = new Map<string, number>(TYPE_NAMES.map((n, i) => [n, i]))

export interface GcodeWorkerRequest {
  gcode: string
  bedW: number
  bedD: number
  originCenter?: boolean
}

export interface GcodeWorkerResponse {
  segmentCount: number
  maxLayer: number
  coords: Float32Array // length = segmentCount * 6
  layers: Uint16Array // length = segmentCount
  typeIds: Uint8Array // length = segmentCount
  speeds: Float32Array // length = segmentCount
  extrudes: Uint8Array // length = segmentCount (1 = extrude, 0 = travel)
}

self.onmessage = (event: MessageEvent<GcodeWorkerRequest>) => {
  const { gcode, bedW, bedD, originCenter } = event.data
  const halfW = originCenter ? 0 : bedW / 2
  const halfD = originCenter ? 0 : bedD / 2

  // Dynamic growable typed buffers to avoid allocating millions of JS objects
  let capacity = 32768
  let coords = new Float32Array(capacity * 6)
  let layers = new Uint16Array(capacity)
  let typeIds = new Uint8Array(capacity)
  let speeds = new Float32Array(capacity)
  let extrudes = new Uint8Array(capacity)
  let count = 0

  const ensureCapacity = () => {
    if (count < capacity) return
    capacity *= 2
    const nCoords = new Float32Array(capacity * 6)
    nCoords.set(coords)
    coords = nCoords

    const nLayers = new Uint16Array(capacity)
    nLayers.set(layers)
    layers = nLayers

    const nTypeIds = new Uint8Array(capacity)
    nTypeIds.set(typeIds)
    typeIds = nTypeIds

    const nSpeeds = new Float32Array(capacity)
    nSpeeds.set(speeds)
    speeds = nSpeeds

    const nExtrudes = new Uint8Array(capacity)
    nExtrudes.set(extrudes)
    extrudes = nExtrudes
  }

  let x = 0
  let y = 0
  let z = 0
  let e = 0
  let f = 3000
  let relativeE = false
  let layer = 0
  let currentTypeId = TYPE_NAMES.length - 1

  let lineStart = 0
  const totalLen = gcode.length

  while (lineStart < totalLen) {
    let lineEnd = gcode.indexOf('\n', lineStart)
    if (lineEnd === -1) lineEnd = totalLen
    const raw = gcode.slice(lineStart, lineEnd).trim()
    lineStart = lineEnd + 1
    if (!raw) continue

    if (raw.charCodeAt(0) === 59 /* ';' */) {
      if (raw.startsWith(';LAYER_CHANGE')) {
        layer++
      } else if (raw.startsWith(';TYPE:')) {
        const t = raw.slice(6).trim()
        currentTypeId = TYPE_MAP.get(t) ?? TYPE_NAMES.length - 1
      }
      continue
    }

    if (raw.startsWith('M83')) {
      relativeE = true
      continue
    }
    if (raw.startsWith('M82')) {
      relativeE = false
      continue
    }
    if (raw.startsWith('G92')) {
      if (raw.includes('E0')) e = 0
      continue
    }

    if (raw.startsWith('G1 ') || raw.startsWith('G0 ')) {
      let nx = x
      let ny = y
      let nz = z
      let hasE = false
      let eVal = 0

      const parts = raw.split(' ')
      for (let p = 1; p < parts.length; p++) {
        const token = parts[p]
        if (!token) continue
        if (token.charCodeAt(0) === 59) break
        const code = token.charCodeAt(0)
        const val = parseFloat(token.slice(1))
        if (Number.isNaN(val)) continue
        if (code === 88 /* X */) nx = val
        else if (code === 89 /* Y */) ny = val
        else if (code === 90 /* Z */) nz = val
        else if (code === 70 /* F */) f = val
        else if (code === 69 /* E */) {
          hasE = true
          eVal = val
        }
      }

      const extruding = hasE && (relativeE ? eVal > 0 : eVal > e)
      if ((nx !== x || ny !== y) && layer > 0) {
        ensureCapacity()
        const c6 = count * 6
        coords[c6] = x - halfW
        coords[c6 + 1] = z
        coords[c6 + 2] = -(y - halfD)
        coords[c6 + 3] = nx - halfW
        coords[c6 + 4] = nz
        coords[c6 + 5] = -(ny - halfD)
        layers[count] = layer
        typeIds[count] = currentTypeId
        speeds[count] = f / 60
        extrudes[count] = extruding ? 1 : 0
        count++
      }

      x = nx
      y = ny
      z = nz
      if (hasE) e = relativeE ? e + eVal : eVal
    }
  }

  // Trim to exact length before zero-copy transfer
  const outCoords = coords.slice(0, count * 6)
  const outLayers = layers.slice(0, count)
  const outTypeIds = typeIds.slice(0, count)
  const outSpeeds = speeds.slice(0, count)
  const outExtrudes = extrudes.slice(0, count)

  const response: GcodeWorkerResponse = {
    segmentCount: count,
    maxLayer: Math.max(1, layer),
    coords: outCoords,
    layers: outLayers,
    typeIds: outTypeIds,
    speeds: outSpeeds,
    extrudes: outExtrudes
  }

  ;(self as unknown as Worker).postMessage(response, [
    outCoords.buffer,
    outLayers.buffer,
    outTypeIds.buffer,
    outSpeeds.buffer,
    outExtrudes.buffer
  ])
}
