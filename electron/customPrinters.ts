import fs from 'fs'
import path from 'path'
import { KLIPPER_START_GCODE, makeEndGcode, STANDARD_START_GCODE } from './presets.ts'
import type { PrinterPreset } from './shared'

export function getCustomPrintersPath(userDataDir: string): string {
  return path.join(userDataDir, 'custom-printers.json')
}

export function loadCustomPrinters(userDataDir: string): PrinterPreset[] {
  const filePath = getCustomPrintersPath(userDataDir)
  if (!fs.existsSync(filePath)) return []
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PrinterPreset[]) : []
  } catch {
    return []
  }
}

export function saveCustomPrinters(userDataDir: string, printers: PrinterPreset[]): void {
  const filePath = getCustomPrintersPath(userDataDir)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(printers, null, 2), 'utf-8')
}

function unescapeIniMultiline(val: string): string {
  return val.replace(/\\n/g, '\n').trim()
}

/**
 * Parses a PrusaSlicer / OrcaSlicer .ini printer profile into a PPPINKSlicer PrinterPreset.
 */
export function parsePrusaIniToPrinter(iniText: string, fallbackName: string): PrinterPreset {
  const kv = new Map<string, string>()
  for (const rawLine of iniText.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith(';') || line.startsWith('[')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const k = line.slice(0, eq).trim()
    const v = line.slice(eq + 1).trim()
    if (!kv.has(k)) kv.set(k, v)
  }

  let bedWidth = 220
  let bedDepth = 220
  let bedShape: 'rectangular' | 'circular' = 'rectangular'
  let originCenter = false

  const bedShapeRaw = kv.get('bed_shape')
  if (bedShapeRaw) {
    const pts = bedShapeRaw
      .split(',')
      .map((pair) => pair.trim().split('x').map(Number))
      .filter((p) => p.length === 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1]))

    if (pts.length >= 4) {
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      const minY = Math.min(...ys)
      const maxY = Math.max(...ys)
      bedWidth = Math.max(50, Math.round(maxX - minX))
      bedDepth = Math.max(50, Math.round(maxY - minY))
      if (minX < -10 && maxX > 10) originCenter = true
      if (pts.length >= 16) bedShape = 'circular'
    }
  }

  const bedHeight = Math.max(50, Math.round(parseFloat(kv.get('max_print_height') || '250') || 250))
  const nozzleDiameter = parseFloat((kv.get('nozzle_diameter') || '0.4').split(',')[0]) || 0.4
  const flavorRaw = (kv.get('gcode_flavor') || 'marlin2').toLowerCase()
  const gcodeFlavor: PrinterPreset['gcodeFlavor'] =
    flavorRaw === 'klipper'
      ? 'klipper'
      : flavorRaw === 'reprapfirmware' || flavorRaw === 'reprap'
        ? 'reprapfirmware'
        : flavorRaw === 'marlin'
          ? 'marlin'
          : 'marlin2'

  const maxSpeed = Math.round(parseFloat((kv.get('machine_max_feedrate_x') || '500').split(',')[0]) || 500)
  const maxAccel = Math.round(
    parseFloat((kv.get('machine_max_acceleration_x') || '10000').split(',')[0]) || 10000
  )

  const startGcode = kv.get('start_gcode')
    ? unescapeIniMultiline(kv.get('start_gcode')!)
    : gcodeFlavor === 'klipper'
      ? KLIPPER_START_GCODE
      : STANDARD_START_GCODE

  const endGcode = kv.get('end_gcode')
    ? unescapeIniMultiline(kv.get('end_gcode')!)
    : makeEndGcode(Math.max(10, bedDepth - 10))

  const name = (kv.get('printer_model') || fallbackName.replace(/\.ini$/i, '')).trim() || '自定义打印机'

  return {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    brand: 'Custom',
    series: 'Custom',
    kinematics: bedShape === 'circular' ? 'delta' : 'corexy',
    bedShape,
    originCenter,
    extruderCount: 1,
    nozzleDiameter,
    nozzleOptions: [0.2, 0.4, 0.6, 0.8],
    bedWidth,
    bedDepth,
    bedHeight,
    maxNozzleTemp: 300,
    maxBedTemp: 110,
    chamberTempMax: 0,
    gcodeFlavor,
    maxSpeed,
    maxAccel,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode,
    endGcode,
    tag: '导入预设',
    isCustom: true
  }
}
