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

/**
 * Validates and sanitizes an imported JSON object into a safe PrinterPreset.
 * Rejects unrelated or malformed JSON files so invalid fields never corrupt userData or 3D viewports.
 */
export function sanitizeImportedPrinterJson(rawObj: unknown, fallbackName: string): PrinterPreset {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    throw new Error('该 JSON 文件格式无效，不是打印机配置对象')
  }
  const obj = rawObj as Record<string, unknown>
  const hasRecognizableField =
    typeof obj.bedWidth === 'number' ||
    typeof obj.gcodeFlavor === 'string' ||
    typeof obj.nozzleDiameter === 'number' ||
    typeof obj.startGcode === 'string'
  if (!hasRecognizableField) {
    throw new Error('该 JSON 文件缺少打印机核心参数（bedWidth / gcodeFlavor / nozzleDiameter）')
  }

  const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  }

  const bedShape: PrinterPreset['bedShape'] =
    obj.bedShape === 'circular' ? 'circular' : 'rectangular'
  const kinematics: PrinterPreset['kinematics'] =
    obj.kinematics === 'delta' || bedShape === 'circular'
      ? 'delta'
      : obj.kinematics === 'bedslinger'
        ? 'bedslinger'
        : 'corexy'

  const bedWidth = Math.round(clamp(obj.bedWidth, 50, 1200, 250))
  const bedDepth =
    bedShape === 'circular' ? bedWidth : Math.round(clamp(obj.bedDepth, 50, 1200, 250))
  const bedHeight = Math.round(clamp(obj.bedHeight, 50, 1500, 250))
  const nozzleDiameter = +clamp(obj.nozzleDiameter, 0.15, 1.5, 0.4).toFixed(2)

  const flavorRaw = String(obj.gcodeFlavor ?? 'klipper').toLowerCase()
  const gcodeFlavor: PrinterPreset['gcodeFlavor'] =
    flavorRaw === 'klipper'
      ? 'klipper'
      : flavorRaw === 'reprapfirmware'
        ? 'reprapfirmware'
        : flavorRaw === 'marlin'
          ? 'marlin'
          : 'marlin2'

  const rawOffsets =
    obj.bedOffsetTemp && typeof obj.bedOffsetTemp === 'object'
      ? (obj.bedOffsetTemp as Record<string, unknown>)
      : {}

  const rawNozzles = Array.isArray(obj.nozzleOptions)
    ? obj.nozzleOptions.map(Number).filter((n) => Number.isFinite(n) && n >= 0.1 && n <= 2.0)
    : []

  const cleanName =
    (typeof obj.name === 'string' ? obj.name.trim() : '') ||
    fallbackName.replace(/\.json$/i, '').trim() ||
    '导入自定义打印机'

  return {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    brand: 'Custom',
    series: 'Custom',
    kinematics,
    bedShape,
    originCenter: bedShape === 'circular' ? true : Boolean(obj.originCenter),
    extruderCount: obj.extruderCount === 2 ? 2 : 1,
    nozzleDiameter,
    nozzleOptions: rawNozzles.length > 0 ? rawNozzles : [0.2, 0.4, 0.6, 0.8],
    bedWidth,
    bedDepth,
    bedHeight,
    maxNozzleTemp: Math.round(clamp(obj.maxNozzleTemp, 180, 500, 300)),
    maxBedTemp: Math.round(clamp(obj.maxBedTemp, 0, 180, 110)),
    chamberTempMax: Math.round(clamp(obj.chamberTempMax, 0, 120, 0)),
    gcodeFlavor,
    maxSpeed: Math.round(clamp(obj.maxSpeed, 60, 1500, 500)),
    maxAccel: Math.round(clamp(obj.maxAccel, 500, 100000, 15000)),
    bedOffsetTemp: {
      textured_pei: clamp(rawOffsets.textured_pei, -50, 50, 0),
      smooth_pei: clamp(rawOffsets.smooth_pei, -50, 50, 0),
      cool_plate: clamp(rawOffsets.cool_plate, -50, 50, -20),
      engineering: clamp(rawOffsets.engineering, -50, 50, 5)
    },
    startGcode:
      typeof obj.startGcode === 'string' && obj.startGcode.trim()
        ? obj.startGcode
        : gcodeFlavor === 'klipper'
          ? KLIPPER_START_GCODE
          : STANDARD_START_GCODE,
    endGcode:
      typeof obj.endGcode === 'string' && obj.endGcode.trim()
        ? obj.endGcode
        : makeEndGcode(Math.max(10, bedDepth - 10)),
    tag: typeof obj.tag === 'string' && obj.tag.trim() ? obj.tag.trim() : '导入预设',
    isCustom: true
  }
}
