export type TabId = 'home' | 'prepare' | 'preview' | 'device' | 'project' | 'calibration'

export type BedPlateType = 'textured_pei' | 'smooth_pei' | 'cool_plate' | 'engineering'

export type PrinterBrand =
  | 'Bambu Lab'
  | 'Prusa'
  | 'Creality'
  | 'Elegoo'
  | 'QIDI'
  | 'Anycubic'
  | 'FlashForge'
  | 'Voron & DIY'
  | 'Custom'

export type PrinterKinematics = 'corexy' | 'bedslinger' | 'delta'
export type BedShapeType = 'rectangular' | 'circular'

export interface PrinterPreset {
  id: string
  name: string
  brand: PrinterBrand
  series: string
  kinematics: PrinterKinematics
  bedShape: BedShapeType
  originCenter?: boolean
  extruderCount: 1 | 2
  nozzleDiameter: number
  nozzleOptions: number[]
  bedWidth: number // For circular beds, equals bed diameter
  bedDepth: number // For circular beds, equals bed diameter
  bedHeight: number
  maxNozzleTemp: number
  maxBedTemp: number
  chamberTempMax: number
  gcodeFlavor: 'marlin2' | 'klipper' | 'reprapfirmware' | 'marlin'
  maxSpeed: number
  maxAccel: number
  bedOffsetTemp: Record<BedPlateType, number>
  startGcode: string
  endGcode: string
  tag: string
  isCustom?: boolean
}

export interface FilamentPreset {
  id: string
  name: string
  material: 'PLA' | 'PETG' | 'ABS' | 'ASA' | 'PA-CF' | 'TPU'
  color: string
  nozzleTemp: number
  firstLayerNozzleTemp: number
  bedTemp: number
  firstLayerBedTemp: number
  extrusionMultiplier: number
  density: number
  costPerKg: number
  fanMinSpeed: number
  fanMaxSpeed: number
  retractLength: number
  isCustom?: boolean
}

export interface ProcessSettings {
  id: string
  name: string
  isCustom?: boolean
  // 质量
  layerHeight: number
  firstLayerHeight: number
  seamPosition: 'aligned' | 'nearest' | 'rear' | 'random'
  ironing: boolean
  // 强度
  perimeters: number
  topSolidLayers: number
  bottomSolidLayers: number
  fillDensity: number // 0-100
  fillPattern: 'gyroid' | 'grid' | 'cubic' | 'honeycomb' | 'rectilinear' | 'stars'
  // 速度
  perimeterSpeed: number
  externalPerimeterSpeed: number
  infillSpeed: number
  travelSpeed: number
  firstLayerSpeed: number
  // 支撑
  supportMaterial: boolean
  supportStyle: 'grid' | 'organic' | 'snug'
  supportThresholdAngle: number
  supportOnBuildPlateOnly: boolean
  // 其他
  brimWidth: number
  skirtLoops: number
  spiralVase: boolean
}

export interface ObjectProcessOverrides {
  perimeters?: number
  fillDensity?: number
  fillPattern?: ProcessSettings['fillPattern']
  supportMaterial?: boolean
}

export interface PlateModel {
  id: string
  name: string
  filePath: string
  format: 'stl' | 'obj' | '3mf'
  color: string
  position: [number, number, number] // X, Y (bed plane), Z (height) in mm
  rotation: [number, number, number] // degrees [rx, ry, rz]
  scale: [number, number, number] // multiplier [sx, sy, sz]
  size: [number, number, number] // bounding box mm [w, d, h]
  visible: boolean
  isCalibration?: boolean
  overrides?: ObjectProcessOverrides
}

export interface PrintPlate {
  id: string
  name: string
  bedPlate: BedPlateType
  locked: boolean
  models: PlateModel[]
  sliceResult: SliceResult | null
  customBeforeLayerGcode?: string
  calibrationTag?: string
}

export interface ProjectFileData {
  version: string
  name: string
  savedAt: string
  selectedPrinterId: string
  selectedFilamentId: string
  selectedProcessId: string
  process: ProcessSettings | null
  plates: Array<{
    id: string
    name: string
    bedPlate: BedPlateType
    locked: boolean
    models: PlateModel[]
    customBeforeLayerGcode?: string
    calibrationTag?: string
  }>
}

export interface RecentProject {
  name: string
  filePath: string
  savedAt: string
  plateCount: number
  modelCount: number
}

export type PrinterProtocol = 'moonraker' | 'octoprint' | 'prusalink'

export interface PrinterDevice {
  id: string
  name: string
  protocol: PrinterProtocol
  host: string // e.g. http://192.168.1.100 or http://192.168.1.100:7125
  apiKey: string
  webcamUrl: string
}

export interface DiscoveredPrinter {
  name: string
  protocol: PrinterProtocol
  host: string
  ip: string
  port: number
  source: 'mdns'
}

export interface PrinterStatus {
  online: boolean
  state: string // idle | printing | paused | error | offline
  nozzleTemp: number
  nozzleTarget: number
  bedTemp: number
  bedTarget: number
  progress: number // 0-100
  currentFile: string
  error?: string
}

export type CalibrationType = 'temp_tower' | 'flow_rate' | 'pressure_advance'

export interface CalibrationRequest {
  type: CalibrationType
  startTemp?: number
  endTemp?: number
  stepTemp?: number
}

export interface CalibrationGenerated {
  filePath: string
  modelName: string
  summary: string
  recommendedNote: string
  beforeLayerGcode: string
}

export interface SlicerEnvInfo {
  executablePath: string
  version: string
  found: boolean
}

export interface SliceRequest {
  executablePath: string
  printer: PrinterPreset
  bedPlate: BedPlateType
  filament: FilamentPreset
  process: ProcessSettings
  baked3mfBase64?: string
  bakedStlBase64?: string
  customBeforeLayerGcode?: string
  models: Array<{
    filePath: string
    position: [number, number, number]
    rotation: [number, number, number]
    scale: [number, number, number]
  }>
}

export interface SliceProgress {
  percent: number
  stage: string
  message: string
}

export interface SliceStats {
  estimatedTime: string
  filamentGrams: number
  filamentMeters: number
  estimatedCost: number
  layerCount: number
}

export interface SliceResult {
  success: boolean
  gcodePath?: string
  gcodeContent?: string
  stats?: SliceStats
  warnings: string[]
  error?: string
  log: string
}
