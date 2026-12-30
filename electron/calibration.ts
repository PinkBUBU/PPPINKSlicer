import fs from 'fs'
import os from 'os'
import path from 'path'
import type { CalibrationGenerated, CalibrationRequest } from './shared'

type Vec3 = [number, number, number]
type Tri = [Vec3, Vec3, Vec3]

function boxTriangles(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
): Tri[] {
  return [
    // Bottom (z0)
    [[x0, y0, z0], [x1, y1, z0], [x1, y0, z0]],
    [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
    // Top (z1)
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1]],
    [[x0, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    // Front (y0)
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1]],
    [[x0, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    // Back (y1)
    [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1]],
    [[x1, y1, z0], [x0, y1, z1], [x1, y1, z1]],
    // Left (x0)
    [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1]],
    [[x0, y1, z0], [x0, y0, z1], [x0, y1, z1]],
    // Right (x1)
    [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    [[x1, y0, z0], [x1, y1, z1], [x1, y0, z1]]
  ]
}

function writeAsciiStl(outPath: string, solidName: string, triangles: Tri[]): void {
  const lines = [`solid ${solidName}`]
  for (const [a, b, c] of triangles) {
    lines.push('  facet normal 0 0 0')
    lines.push('    outer loop')
    lines.push(`      vertex ${a[0].toFixed(3)} ${a[1].toFixed(3)} ${a[2].toFixed(3)}`)
    lines.push(`      vertex ${b[0].toFixed(3)} ${b[1].toFixed(3)} ${b[2].toFixed(3)}`)
    lines.push(`      vertex ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`)
    lines.push('    endloop')
    lines.push('  endfacet')
  }
  lines.push(`endsolid ${solidName}`)
  fs.writeFileSync(outPath, lines.join('\n'), 'utf-8')
}

export function generateCalibrationModel(req: CalibrationRequest): CalibrationGenerated {
  const dir = path.join(os.tmpdir(), 'pppink-calibration')
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })

  if (req.type === 'temp_tower') {
    const startTemp = req.startTemp ?? 230
    const endTemp = req.endTemp ?? 190
    const stepTemp = Math.max(5, Math.abs(req.stepTemp ?? 10))
    const steps = Math.max(2, Math.min(8, Math.floor(Math.abs(startTemp - endTemp) / stepTemp) + 1))

    const tris: Tri[] = []
    // Base plate 44x14x2
    tris.push(...boxTriangles(-22, -7, 0, 22, 7, 2))

    // Each section is 10mm tall: two pillars + top bridge
    for (let i = 0; i < steps; i++) {
      const zBase = 2 + i * 10
      // Left pillar
      tris.push(...boxTriangles(-20, -5, zBase, -10, 5, zBase + 10))
      // Right pillar
      tris.push(...boxTriangles(10, -5, zBase, 20, 5, zBase + 10))
      // Bridge across top of each section (tests bridging & stringing!)
      tris.push(...boxTriangles(-10, -4, zBase + 7.5, 10, 4, zBase + 10))
    }

    const filePath = path.join(dir, `temp_tower_${startTemp}_${endTemp}.stl`)
    writeAsciiStl(filePath, 'temp_tower', tris)

    // Generate PrusaSlicer before_layer_gcode for true per-section temperature stepping
    const conditions: string[] = []
    for (let i = 0; i < steps; i++) {
      const zMin = 2 + i * 10
      const zMax = zMin + 10
      const temp = startTemp >= endTemp
        ? Math.max(endTemp, startTemp - i * stepTemp)
        : Math.min(endTemp, startTemp + i * stepTemp)
      const kw = i === 0 ? 'if' : 'elsif'
      conditions.push(`{${kw} layer_z >= ${zMin} && layer_z < ${zMax}}M104 S${temp}`)
    }
    const beforeLayerGcode = `; PPPINKSlicer Temp Tower\n${conditions.join('')}{endif}`

    return {
      filePath,
      modelName: `🌡️ 温度塔 (${startTemp}°C→${endTemp}°C).stl`,
      summary: `共 ${steps} 段，每段高 10mm，已自动注入分层变温指令。`,
      recommendedNote: `从底到顶每 10mm 自动变温 ${stepTemp}°C，打印完成后选出拉丝最少、桥接最平滑的一段温度写回耗材预设。`,
      beforeLayerGcode
    }
  }

  if (req.type === 'flow_rate') {
    const tris: Tri[] = []
    // 5-tier stepped flow tower (each tier 4mm tall -> 90%, 95%, 100%, 105%, 110% via M221)
    tris.push(...boxTriangles(-18, -12, 0, 18, 12, 1.2))
    for (let i = 0; i < 5; i++) {
      const z0 = 1.2 + i * 4
      const inset = i * 1.2
      tris.push(...boxTriangles(-16 + inset, -10 + inset, z0, 16 - inset, 10 - inset, z0 + 4))
    }
    const filePath = path.join(dir, 'flow_rate_tower.stl')
    writeAsciiStl(filePath, 'flow_rate_tower', tris)

    const flows = [90, 95, 100, 105, 110]
    const conds = flows.map((pct, i) => {
      const zMin = +(1.2 + i * 4).toFixed(1)
      const zMax = +(zMin + 4).toFixed(1)
      const kw = i === 0 ? 'if' : 'elsif'
      return `{${kw} layer_z >= ${zMin} && layer_z < ${zMax}}M221 S${pct}`
    })
    const beforeLayerGcode = `; PPPINKSlicer Flow Rate Tower (90%-110%)\n${conds.join('')}{endif}`

    return {
      filePath,
      modelName: '💧 流量校准阶梯塔 (90%~110%).stl',
      summary: '5 层阶梯测试塔（每层 4mm），已自动注入 M221 分层流量指令（90%/95%/100%/105%/110%）。',
      recommendedNote: '从下往上观察每级台阶表面：无溢料凸起且无缝隙的一级即为最佳流量倍率。',
      beforeLayerGcode
    }
  }

  // Pressure Advance (PA) corner tower with real M900 K stepping
  const tris: Tri[] = []
  tris.push(...boxTriangles(-25, -25, 0, 25, 25, 1.2))
  tris.push(...boxTriangles(-20, -20, 1.2, 20, -16.8, 25.2))
  tris.push(...boxTriangles(-20, -16.8, 1.2, -16.8, 20, 25.2))
  const filePath = path.join(dir, 'pa_corner_tower.stl')
  writeAsciiStl(filePath, 'pa_corner_tower', tris)

  const kValues = [0.0, 0.02, 0.04, 0.06, 0.08, 0.1]
  const paConds = kValues.map((k, i) => {
    const zMin = +(1.2 + i * 4).toFixed(1)
    const zMax = +(zMin + 4).toFixed(1)
    const kw = i === 0 ? 'if' : 'elsif'
    return `{${kw} layer_z >= ${zMin} && layer_z < ${zMax}}M900 K${k.toFixed(2)}`
  })
  const beforeLayerGcode = `; PPPINKSlicer PA Corner Tower (K=0.00..0.10)\n${paConds.join('')}{endif}`

  return {
    filePath,
    modelName: '📐 压力提前 (PA) 锐角塔.stl',
    summary: '40×40×24mm 90° 直角测试塔，已自动注入 M900 K 分层步进指令（0.00→0.10）。',
    recommendedNote: '从底部向上每 4mm 对应 K 值 +0.02，找到最锐利无鼓包的一段即可。',
    beforeLayerGcode
  }
}
