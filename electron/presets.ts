import type { FilamentPreset, PrinterPreset, ProcessSettings } from './shared'

const BAMBU_START_GCODE = `; PPPINKSlicer Start G-code (Bambu Lab Compatible)
M140 S[first_layer_bed_temperature]
M104 S[first_layer_temperature]
G28
M190 S[first_layer_bed_temperature]
M109 S[first_layer_temperature]
G90
M83
G1 Z2.0 F3000
G1 X5 Y10 Z0.3 F5000
G1 X5 Y120 E12 F1500
G1 X5.4 Y120 F5000
G1 X5.4 Y10 E12 F1500
G92 E0`

const makeEndGcode = (parkY: number) => `; PPPINKSlicer End G-code
M400
G91
G1 E-2 F2700
G1 Z5 F1200
G90
G1 X0 Y${parkY} F6000
M104 S0
M140 S0
M106 S0
M84`

const BAMBU_END_GCODE_180 = makeEndGcode(175)
const BAMBU_END_GCODE_256 = makeEndGcode(250)

export const BAMBU_PRINTERS: PrinterPreset[] = [
  {
    id: 'bambu_a1_mini',
    name: 'Bambu Lab A1 mini 0.4 nozzle',
    series: 'A1',
    nozzleDiameter: 0.4,
    bedWidth: 180,
    bedDepth: 180,
    bedHeight: 180,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 10000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_180,
    tag: '桌面小钢炮'
  },
  {
    id: 'bambu_a1',
    name: 'Bambu Lab A1 0.4 nozzle',
    series: 'A1',
    nozzleDiameter: 0.4,
    bedWidth: 256,
    bedDepth: 256,
    bedHeight: 256,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 10000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_256,
    tag: '全尺寸床动'
  },
  {
    id: 'bambu_p1p',
    name: 'Bambu Lab P1P 0.4 nozzle',
    series: 'P1',
    nozzleDiameter: 0.4,
    bedWidth: 256,
    bedDepth: 256,
    bedHeight: 256,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 20000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_256,
    tag: '高速 CoreXY'
  },
  {
    id: 'bambu_p1s',
    name: 'Bambu Lab P1S 0.4 nozzle',
    series: 'P1',
    nozzleDiameter: 0.4,
    bedWidth: 256,
    bedDepth: 256,
    bedHeight: 256,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 20000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_256,
    tag: '热门封箱机'
  },
  {
    id: 'bambu_x1c',
    name: 'Bambu Lab X1 Carbon 0.4 nozzle',
    series: 'X1',
    nozzleDiameter: 0.4,
    bedWidth: 256,
    bedDepth: 256,
    bedHeight: 256,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 20000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_256,
    tag: '旗舰 CoreXY'
  },
  {
    id: 'bambu_x1e',
    name: 'Bambu Lab X1E 0.4 nozzle',
    series: 'X1',
    nozzleDiameter: 0.4,
    bedWidth: 256,
    bedDepth: 256,
    bedHeight: 256,
    gcodeFlavor: 'marlin2',
    maxSpeed: 500,
    maxAccel: 20000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: BAMBU_START_GCODE,
    endGcode: BAMBU_END_GCODE_256,
    tag: '专业加热仓'
  }
]

export const BAMBU_FILAMENTS: FilamentPreset[] = [
  {
    id: 'bambu_pla_sakura',
    name: 'Bambu PLA Basic · 樱花粉',
    material: 'PLA',
    color: '#FF8FB1',
    nozzleTemp: 220,
    firstLayerNozzleTemp: 220,
    bedTemp: 65,
    firstLayerBedTemp: 65,
    extrusionMultiplier: 0.98,
    density: 1.24,
    costPerKg: 119,
    fanMinSpeed: 100,
    fanMaxSpeed: 100,
    retractLength: 0.8
  },
  {
    id: 'bambu_pla_mint',
    name: 'Bambu PLA Matte · 薄荷绿',
    material: 'PLA',
    color: '#7DD3C0',
    nozzleTemp: 220,
    firstLayerNozzleTemp: 220,
    bedTemp: 65,
    firstLayerBedTemp: 65,
    extrusionMultiplier: 0.98,
    density: 1.24,
    costPerKg: 119,
    fanMinSpeed: 100,
    fanMaxSpeed: 100,
    retractLength: 0.8
  },
  {
    id: 'bambu_pla_butter',
    name: 'Bambu PLA Basic · 奶油黄',
    material: 'PLA',
    color: '#FFE08A',
    nozzleTemp: 220,
    firstLayerNozzleTemp: 220,
    bedTemp: 65,
    firstLayerBedTemp: 65,
    extrusionMultiplier: 0.98,
    density: 1.24,
    costPerKg: 119,
    fanMinSpeed: 100,
    fanMaxSpeed: 100,
    retractLength: 0.8
  },
  {
    id: 'bambu_pla_lavender',
    name: 'Bambu PLA Basic · 芋泥紫',
    material: 'PLA',
    color: '#C3B1E1',
    nozzleTemp: 220,
    firstLayerNozzleTemp: 220,
    bedTemp: 65,
    firstLayerBedTemp: 65,
    extrusionMultiplier: 0.98,
    density: 1.24,
    costPerKg: 119,
    fanMinSpeed: 100,
    fanMaxSpeed: 100,
    retractLength: 0.8
  },
  {
    id: 'bambu_petg_hf',
    name: 'Bambu PETG HF · 冰透蓝',
    material: 'PETG',
    color: '#89CFF0',
    nozzleTemp: 245,
    firstLayerNozzleTemp: 245,
    bedTemp: 70,
    firstLayerBedTemp: 70,
    extrusionMultiplier: 0.95,
    density: 1.27,
    costPerKg: 129,
    fanMinSpeed: 30,
    fanMaxSpeed: 60,
    retractLength: 1.0
  },
  {
    id: 'bambu_abs_cream',
    name: 'Bambu ABS · 奶霜白',
    material: 'ABS',
    color: '#F3E5D8',
    nozzleTemp: 270,
    firstLayerNozzleTemp: 270,
    bedTemp: 95,
    firstLayerBedTemp: 95,
    extrusionMultiplier: 0.95,
    density: 1.04,
    costPerKg: 139,
    fanMinSpeed: 0,
    fanMaxSpeed: 30,
    retractLength: 0.8
  },
  {
    id: 'bambu_tpu_peach',
    name: 'Bambu TPU 95A HF · 蜜桃橘',
    material: 'TPU',
    color: '#FFB085',
    nozzleTemp: 230,
    firstLayerNozzleTemp: 230,
    bedTemp: 35,
    firstLayerBedTemp: 35,
    extrusionMultiplier: 1.0,
    density: 1.21,
    costPerKg: 179,
    fanMinSpeed: 80,
    fanMaxSpeed: 100,
    retractLength: 0.4
  }
]

export const BAMBU_PROCESSES: ProcessSettings[] = [
  {
    id: '0.08_extra_fine',
    name: '0.08mm 极细 @BBL',
    layerHeight: 0.08,
    firstLayerHeight: 0.16,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 3,
    topSolidLayers: 6,
    bottomSolidLayers: 5,
    fillDensity: 15,
    fillPattern: 'gyroid',
    perimeterSpeed: 160,
    externalPerimeterSpeed: 120,
    infillSpeed: 200,
    travelSpeed: 400,
    firstLayerSpeed: 50,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  },
  {
    id: '0.12_fine',
    name: '0.12mm 精细 @BBL',
    layerHeight: 0.12,
    firstLayerHeight: 0.2,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 2,
    topSolidLayers: 5,
    bottomSolidLayers: 4,
    fillDensity: 15,
    fillPattern: 'gyroid',
    perimeterSpeed: 200,
    externalPerimeterSpeed: 150,
    infillSpeed: 240,
    travelSpeed: 450,
    firstLayerSpeed: 50,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  },
  {
    id: '0.16_optimal',
    name: '0.16mm 最佳 @BBL',
    layerHeight: 0.16,
    firstLayerHeight: 0.2,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 2,
    topSolidLayers: 4,
    bottomSolidLayers: 3,
    fillDensity: 15,
    fillPattern: 'gyroid',
    perimeterSpeed: 220,
    externalPerimeterSpeed: 180,
    infillSpeed: 270,
    travelSpeed: 500,
    firstLayerSpeed: 50,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  },
  {
    id: '0.20_standard',
    name: '0.20mm 标准 @BBL',
    layerHeight: 0.2,
    firstLayerHeight: 0.2,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 2,
    topSolidLayers: 4,
    bottomSolidLayers: 3,
    fillDensity: 15,
    fillPattern: 'gyroid',
    perimeterSpeed: 250,
    externalPerimeterSpeed: 200,
    infillSpeed: 270,
    travelSpeed: 500,
    firstLayerSpeed: 50,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  },
  {
    id: '0.24_draft',
    name: '0.24mm 草稿 @BBL',
    layerHeight: 0.24,
    firstLayerHeight: 0.24,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 2,
    topSolidLayers: 3,
    bottomSolidLayers: 3,
    fillDensity: 12,
    fillPattern: 'grid',
    perimeterSpeed: 280,
    externalPerimeterSpeed: 200,
    infillSpeed: 300,
    travelSpeed: 500,
    firstLayerSpeed: 55,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  },
  {
    id: '0.28_extra_draft',
    name: '0.28mm 极速 @BBL',
    layerHeight: 0.28,
    firstLayerHeight: 0.28,
    seamPosition: 'aligned',
    ironing: false,
    perimeters: 2,
    topSolidLayers: 3,
    bottomSolidLayers: 2,
    fillDensity: 10,
    fillPattern: 'grid',
    perimeterSpeed: 300,
    externalPerimeterSpeed: 200,
    infillSpeed: 320,
    travelSpeed: 500,
    firstLayerSpeed: 60,
    supportMaterial: false,
    supportStyle: 'organic',
    supportThresholdAngle: 30,
    supportOnBuildPlateOnly: true,
    brimWidth: 0,
    skirtLoops: 1,
    spiralVase: false
  }
]
