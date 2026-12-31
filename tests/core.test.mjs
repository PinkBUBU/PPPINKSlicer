import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import JSZip from 'jszip'

test('2D bin packing splits overflow models across multiple plates', async () => {
  const { arrangeModelsAcrossPlates } = await import('../src/utils/autoArrange.ts')
  const models = Array.from({ length: 5 }, (_, i) => ({
    id: `m${i}`,
    name: `part_${i}.stl`,
    filePath: `part_${i}.stl`,
    format: 'stl',
    color: '#FF8FB1',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    size: [90, 90, 20],
    visible: true
  }))

  const res = arrangeModelsAcrossPlates(models, 180, 180, 8, 10)
  assert.ok(res.plates.length >= 2, 'Expected 5x90mm models to overflow a 180x180 bed into >=2 plates')
  const totalOut = res.plates.reduce((s, p) => s + p.length, 0)
  assert.equal(totalOut, 5, 'All 5 models should be preserved across plates')
})

test('getRotatedModelBounds & isModelOutOfBounds handle asymmetric 90-degree rotation accurately', async () => {
  const { getRotatedModelBounds, isModelOutOfBounds } = await import('../src/utils/geometryBounds.ts')
  // 20x20x120mm tall pillar rotated 90 deg around Y (printer roll) -> spans X=[0..120] (asymmetric!)
  const model = {
    position: [0, 0, 0],
    size: [20, 20, 120],
    rotation: [0, 90, 0],
    scale: [1, 1, 1]
  }
  const b = getRotatedModelBounds(model)
  assert.ok(b.width >= 119.9, `Expected rotated width ~120mm, got ${b.width}`)
  assert.ok(b.height <= 20.1, `Expected rotated height ~20mm, got ${b.height}`)
  assert.ok(b.bedLiftY > 0, `Expected positive bedLiftY to prevent sinking into bed, got ${b.bedLiftY}`)
  // Tip reaches +/-120mm which exceeds a 180mm bed's halfWidth (90mm)!
  assert.equal(
    isModelOutOfBounds(model, { bedWidth: 180, bedDepth: 180 }),
    true,
    'Asymmetric tip extending past +90mm/-90mm must be detected as out-of-bounds!'
  )
})

test('generateConfigIni includes layer_gcode=G92 E0 for relative E and parseGcodeStats works', async () => {
  const { generateConfigIni, parseGcodeStats } = await import('../electron/slicer.ts')
  const { BAMBU_PRINTERS, BAMBU_FILAMENTS, BAMBU_PROCESSES } = await import('../electron/presets.ts')

  const printer = BAMBU_PRINTERS[0]
  const filament = BAMBU_FILAMENTS[0]
  const proc = BAMBU_PROCESSES[3]

  const ini = generateConfigIni(printer, 'cool_plate', filament, proc, ';TEST\n{if layer_z >= 2}M104 S210{endif}')
  assert.match(ini, /use_relative_e_distances = 1/)
  assert.match(ini, /layer_gcode = G92 E0/)
  assert.match(ini, /bed_temperature = 45/) // 65 - 20 cool_plate offset
  assert.match(ini, /before_layer_gcode = ;TEST\\n\{if layer_z >= 2\}M104 S210\{endif\}/)

  const fakeGcode = [
    ';LAYER_CHANGE',
    'G1 X10 Y10 E1',
    ';LAYER_CHANGE',
    'G1 X20 Y20 E2',
    '; filament used [mm] = 2500.00',
    '; filament used [g] = 7.50',
    '; estimated printing time (normal mode) = 25m 10s'
  ].join('\n')

  const stats = parseGcodeStats(fakeGcode, 120)
  assert.equal(stats.layerCount, 2)
  assert.equal(stats.filamentGrams, 7.5)
  assert.equal(stats.filamentMeters, 2.5)
  assert.equal(stats.estimatedTime, '25m 10s')
  assert.equal(stats.estimatedCost, 0.9)
})

test('generateCalibrationModel outputs valid STL and real layer G-code for all 3 modes', async () => {
  const { generateCalibrationModel } = await import('../electron/calibration.ts')

  const temp = generateCalibrationModel({ type: 'temp_tower', startTemp: 230, endTemp: 200, stepTemp: 10 })
  assert.ok(fs.existsSync(temp.filePath))
  assert.match(temp.beforeLayerGcode, /M104 S230/)
  assert.match(temp.beforeLayerGcode, /M104 S200/)

  const flow = generateCalibrationModel({ type: 'flow_rate' })
  assert.ok(fs.existsSync(flow.filePath))
  assert.match(flow.beforeLayerGcode, /M221 S90/)
  assert.match(flow.beforeLayerGcode, /M221 S110/)

  const pa = generateCalibrationModel({ type: 'pressure_advance' })
  assert.ok(fs.existsSync(pa.filePath))
  assert.match(pa.beforeLayerGcode, /M900 K0\.00/)
  assert.match(pa.beforeLayerGcode, /M900 K0\.10/)
})

test('Mainstream printer library (8 brands, 25+ models), spiral vase safety, and custom .ini import', async () => {
  const { MAINSTREAM_PRINTERS, BAMBU_FILAMENTS, BAMBU_PROCESSES } = await import('../electron/presets.ts')
  const { generateConfigIni } = await import('../electron/slicer.ts')
  const { parsePrusaIniToPrinter, sanitizeImportedPrinterJson } = await import('../electron/customPrinters.ts')

  assert.ok(MAINSTREAM_PRINTERS.length >= 25, `Expected >=25 mainstream printers, got ${MAINSTREAM_PRINTERS.length}`)
  const brands = new Set(MAINSTREAM_PRINTERS.map((p) => p.brand))
  assert.ok(brands.size >= 8, `Expected >=8 brands, got ${brands.size}`)
  assert.ok(MAINSTREAM_PRINTERS.some((p) => p.id === 'bambu_h2d'))
  assert.ok(MAINSTREAM_PRINTERS.some((p) => p.id === 'prusa_core_one'))
  assert.ok(MAINSTREAM_PRINTERS.some((p) => p.id === 'creality_k2_plus'))
  assert.ok(MAINSTREAM_PRINTERS.some((p) => p.id === 'elegoo_centauri_carbon'))
  assert.ok(MAINSTREAM_PRINTERS.some((p) => p.id === 'qidi_plus4'))

  // Spiral vase mode must force 1 wall, 0 top layers, 0% infill, and disable supports!
  const vaseProc = { ...BAMBU_PROCESSES[3], spiralVase: true, supportMaterial: true }
  const vaseIni = generateConfigIni(MAINSTREAM_PRINTERS[0], 'textured_pei', BAMBU_FILAMENTS[0], vaseProc)
  assert.match(vaseIni, /spiral_vase = 1/)
  assert.match(vaseIni, /perimeters = 1/)
  assert.match(vaseIni, /top_solid_layers = 0/)
  assert.match(vaseIni, /fill_density = 0%/)
  assert.match(vaseIni, /support_material = 0/)
  assert.match(vaseIni, /machine_max_acceleration_x = 20000/)

  // Custom .ini parser (including circular bed detection)
  const imported = parsePrusaIniToPrinter(
    [
      'printer_model = My Custom Klipper',
      'bed_shape = 0x0,310x0,310x310,0x310',
      'max_print_height = 400',
      'nozzle_diameter = 0.6',
      'gcode_flavor = klipper',
      'machine_max_acceleration_x = 18000'
    ].join('\n'),
    'fallback.ini'
  )
  assert.equal(imported.name, 'My Custom Klipper')
  assert.equal(imported.bedWidth, 310)
  assert.equal(imported.bedHeight, 400)
  assert.equal(imported.nozzleDiameter, 0.6)
  assert.equal(imported.gcodeFlavor, 'klipper')
  assert.equal(imported.maxAccel, 18000)
  assert.equal(imported.isCustom, true)

  // JSON printer sanitizer must reject unrelated JSON files (e.g. package.json) and clamp partial profiles safely
  assert.throws(
    () => sanitizeImportedPrinterJson({ name: 'not-a-printer', version: '1.0.0' }, 'package.json'),
    /缺少打印机核心参数/
  )
  const sanitized = sanitizeImportedPrinterJson(
    { name: 'My Delta', bedShape: 'circular', bedWidth: 260, gcodeFlavor: 'klipper' },
    'delta.json'
  )
  assert.equal(sanitized.bedDepth, 260)
  assert.equal(sanitized.originCenter, true)
  assert.equal(sanitized.kinematics, 'delta')
  assert.equal(sanitized.bedOffsetTemp.cool_plate, -20)
})

test('splitGeometryAtHeight splits a 30x30x24mm cube cleanly into two 12mm halves', async () => {
  const THREE = await import('three')
  const { splitGeometryAtHeight } = await import('../src/utils/meshCut.ts')

  const box = new THREE.BoxGeometry(30, 24, 30)
  box.translate(0, 12, 0) // bottom at Y=0, top at Y=24
  const res = splitGeometryAtHeight(box, 12)
  box.dispose()

  assert.ok(res.lower, 'Lower half geometry should be produced')
  assert.ok(res.upper, 'Upper half geometry should be produced')
  assert.equal(res.lowerSize[2], 12)
  assert.equal(res.upperSize[2], 12)
  res.lower.dispose()
  res.upper.dispose()

  // Hollow ring extrusion: ear-clipping cap must preserve the center hole at (0, 0)!
  const outer = new THREE.Shape()
  outer.moveTo(-20, -20)
  outer.lineTo(20, -20)
  outer.lineTo(20, 20)
  outer.lineTo(-20, 20)
  outer.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-8, -8)
  hole.lineTo(-8, 8)
  hole.lineTo(8, 8)
  hole.lineTo(8, -8)
  hole.closePath()
  outer.holes.push(hole)

  const ring = new THREE.ExtrudeGeometry(outer, { depth: 20, bevelEnabled: false })
  ring.rotateX(-Math.PI / 2) // Y-up: Y in [0..20]
  const cutRing = splitGeometryAtHeight(ring, 10)
  ring.dispose()

  assert.ok(cutRing.lower && cutRing.upper)
  // Verify NO cap vertex sits at the empty hole center (0, 10, 0)
  const lowPos = cutRing.lower.getAttribute('position')
  let centerHit = false
  for (let i = 0; i < lowPos.count; i++) {
    if (Math.abs(lowPos.getX(i)) < 1 && Math.abs(lowPos.getZ(i)) < 1) {
      centerHit = true
      break
    }
  }
  assert.equal(centerHit, false, 'Ear-clipping cap must NOT seal the hollow center with a centroid vertex')
  cutRing.lower.dispose()
  cutRing.upper.dispose()

  // Coplanar vertex cut: heightSegments=2 puts mesh vertices strictly on Y=12
  const coplanarBox = new THREE.BoxGeometry(30, 24, 30, 1, 2, 1)
  coplanarBox.translate(0, 12, 0)
  const coplanarRes = splitGeometryAtHeight(coplanarBox, 12)
  coplanarBox.dispose()
  assert.ok(coplanarRes.lower && coplanarRes.upper, 'Coplanar cut at exact vertex plane must produce both capped halves')
  assert.equal(coplanarRes.lowerSize[2], 12)
  assert.equal(coplanarRes.upperSize[2], 12)
  coplanarRes.lower.dispose()
  coplanarRes.upper.dispose()
})

test('splitConnectedComponents separates two disjoint shells and computeAutoOrient flips overhang T-shape', async () => {
  const THREE = await import('three')
  const { splitConnectedComponents, computeAutoOrient } = await import('../src/utils/meshOps.ts')

  // 1. Build a merged geometry containing two separated 10x10x10 cubes at X=-25 and X=+25
  const b1 = new THREE.BoxGeometry(10, 10, 10).toNonIndexed()
  b1.translate(-25, 5, 0)
  const b2 = new THREE.BoxGeometry(10, 10, 10).toNonIndexed()
  b2.translate(25, 5, 0)

  const p1 = b1.getAttribute('position').array
  const p2 = b2.getAttribute('position').array
  const mergedArr = new Float32Array(p1.length + p2.length)
  mergedArr.set(p1, 0)
  mergedArr.set(p2, p1.length)
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(mergedArr, 3))
  b1.dispose()
  b2.dispose()

  const parts = splitConnectedComponents(merged)
  merged.dispose()
  assert.equal(parts.length, 2, 'Expected 2 independent shells from merged geometry')
  const xs = parts.map((p) => p.offsetBedXY[0]).sort((a, b) => a - b)
  assert.equal(xs[0], -25)
  assert.equal(xs[1], 25)
  parts.forEach((p) => p.geometry.dispose())

  // 2. Build an upside-down T-shape (narrow stem at bottom Y=0..20, wide cap at top Y=20..24)
  // Auto-orient must flip it 180 deg so the wide cap sits flat on the build plate with zero overhang!
  const stem = new THREE.BoxGeometry(8, 20, 8).toNonIndexed()
  stem.translate(0, 10, 0)
  const cap = new THREE.BoxGeometry(40, 4, 40).toNonIndexed()
  cap.translate(0, 22, 0)
  const sArr = stem.getAttribute('position').array
  const cArr = cap.getAttribute('position').array
  const tArr = new Float32Array(sArr.length + cArr.length)
  tArr.set(sArr, 0)
  tArr.set(cArr, sArr.length)
  const tGeo = new THREE.BufferGeometry()
  tGeo.setAttribute('position', new THREE.BufferAttribute(tArr, 3))
  stem.dispose()
  cap.dispose()

  const orient = computeAutoOrient(tGeo)
  tGeo.dispose()
  assert.ok(orient.bedContactArea >= 1500, `Expected wide 40x40 cap on bed (>=1500mm²), got ${orient.bedContactArea}`)
  assert.ok(orient.overhangArea <= 64.1, `Expected overhang reduced from 1600mm² to <=64mm², got ${orient.overhangArea}`)
})

test('mDNS query builder & response parser handle PTR, SRV, TXT, and A records', async () => {
  const { buildMdnsQuery, parseMdnsResponse } = await import('../electron/lanDiscovery.ts')

  const q = buildMdnsQuery(['_moonraker._tcp.local'])
  assert.equal(q.readUInt16BE(4), 1) // QDCOUNT = 1

  // Construct a synthetic mDNS response with 1 PTR + 1 SRV + 1 A record
  const enc = (name) =>
    Buffer.concat([
      ...name.split('.').map((p) => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)])),
      Buffer.from([0])
    ])

  const header = Buffer.alloc(12)
  header.writeUInt16BE(0x8400, 2) // response flags
  header.writeUInt16BE(3, 6) // ANCOUNT = 3

  const svcName = enc('_moonraker._tcp.local')
  const instName = enc('Voron24._moonraker._tcp.local')
  const hostName = enc('voron24.local')

  const makeRr = (nameBuf, type, rdata) => {
    const meta = Buffer.alloc(10)
    meta.writeUInt16BE(type, 0)
    meta.writeUInt16BE(1, 2)
    meta.writeUInt32BE(120, 4)
    meta.writeUInt16BE(rdata.length, 8)
    return Buffer.concat([nameBuf, meta, rdata])
  }

  const ptrRr = makeRr(svcName, 12, instName)
  const srvHead = Buffer.alloc(6)
  srvHead.writeUInt16BE(7125, 4)
  const srvRr = makeRr(instName, 33, Buffer.concat([srvHead, hostName]))
  const aRr = makeRr(hostName, 1, Buffer.from([192, 168, 1, 88]))

  const parsed = parseMdnsResponse(Buffer.concat([header, ptrRr, srvRr, aRr]))
  assert.equal(parsed.ptrs.length, 1)
  assert.equal(parsed.srvs[0].port, 7125)
  assert.equal(parsed.aRecords[0].ip, '192.168.1.88')
})

test('Real PrusaSlicer CLI integration: slices temp tower & multi-object standard 3MF cleanly', async (t) => {
  const slicerExe = 'E:\\PrusaSlicer\\prusa-slicer-console.exe'
  if (!fs.existsSync(slicerExe)) {
    t.skip('PrusaSlicer CLI not installed on this runner')
    return
  }

  const { generateConfigIni, parseGcodeStats } = await import('../electron/slicer.ts')
  const { generateCalibrationModel } = await import('../electron/calibration.ts')
  const { BAMBU_PRINTERS, BAMBU_FILAMENTS, BAMBU_PROCESSES } = await import('../electron/presets.ts')

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pppink-cli-test-'))
  try {
    // 1. Slice Temperature Tower with real layer_gcode=G92 E0 + before_layer_gcode
    const cal = generateCalibrationModel({ type: 'temp_tower', startTemp: 230, endTemp: 200, stepTemp: 10 })
    const iniPath = path.join(workDir, 'temp.ini')
    const outGcode = path.join(workDir, 'temp.gcode')
    fs.writeFileSync(
      iniPath,
      generateConfigIni(BAMBU_PRINTERS[0], 'textured_pei', BAMBU_FILAMENTS[0], BAMBU_PROCESSES[3], cal.beforeLayerGcode)
    )
    const r1 = spawnSync(slicerExe, ['--load', iniPath, '--export-gcode', '--output', outGcode, cal.filePath], {
      encoding: 'utf-8'
    })
    assert.equal(r1.status, 0)
    assert.ok(fs.existsSync(outGcode), 'Expected temp.gcode to be created')
    const g1 = fs.readFileSync(outGcode, 'utf-8')
    assert.match(g1, /^M104 S230$/m)
    assert.match(g1, /^M104 S210$/m)
    assert.match(g1, /^M104 S200$/m)
    const stats = parseGcodeStats(g1, 119)
    assert.ok(stats.layerCount > 50)
    assert.ok(stats.filamentGrams > 0)

    // 2. Slice a standard multi-object 3MF with --dont-arrange and verify both objects stay separate!
    const boxXml = (id, name) => `
      <object id="${id}" name="${name}" type="model">
        <mesh>
          <vertices>
            <vertex x="-10" y="-10" z="0" /><vertex x="10" y="-10" z="0" />
            <vertex x="10" y="10" z="0" /><vertex x="-10" y="10" z="0" />
            <vertex x="-10" y="-10" z="10" /><vertex x="10" y="-10" z="10" />
            <vertex x="10" y="10" z="10" /><vertex x="-10" y="10" z="10" />
          </vertices>
          <triangles>
            <triangle v1="0" v2="2" v3="1" /><triangle v1="0" v2="3" v3="2" />
            <triangle v1="4" v2="5" v3="6" /><triangle v1="4" v2="6" v3="7" />
            <triangle v1="0" v2="1" v3="5" /><triangle v1="0" v2="5" v3="4" />
            <triangle v1="2" v2="3" v3="7" /><triangle v1="2" v2="7" v3="6" />
            <triangle v1="3" v2="0" v3="4" /><triangle v1="3" v2="4" v3="7" />
            <triangle v1="1" v2="2" v3="6" /><triangle v1="1" v2="6" v3="5" />
          </triangles>
        </mesh>
      </object>`

    const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>${boxXml(1, 'CubeLeft')}${boxXml(2, 'CubeRight')}</resources>
  <build>
    <item objectid="1" transform="1 0 0 0 1 0 0 0 1 50 90 0" />
    <item objectid="2" transform="1 0 0 0 1 0 0 0 1 130 90 0" />
  </build>
</model>`

    const zip = new JSZip()
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`
    )
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`
    )
    zip.file('3D/3dmodel.model', modelXml)

    const threeMfPath = path.join(workDir, 'multi.3mf')
    const outMulti = path.join(workDir, 'multi.gcode')
    fs.writeFileSync(threeMfPath, await zip.generateAsync({ type: 'nodebuffer' }))

    const iniPlain = path.join(workDir, 'plain.ini')
    fs.writeFileSync(
      iniPlain,
      generateConfigIni(BAMBU_PRINTERS[0], 'textured_pei', BAMBU_FILAMENTS[0], BAMBU_PROCESSES[3])
    )
    const r2 = spawnSync(
      slicerExe,
      ['--load', iniPlain, '--export-gcode', '--dont-arrange', '--output', outMulti, threeMfPath],
      { encoding: 'utf-8' }
    )
    assert.equal(r2.status, 0)
    assert.ok(fs.existsSync(outMulti), 'Expected multi.gcode to be created from standard 3MF')
    const g2 = fs.readFileSync(outMulti, 'utf-8')
    assert.match(g2, /; printing object CubeLeft/i)
    assert.match(g2, /; printing object CubeRight/i)
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true })
  }
})
