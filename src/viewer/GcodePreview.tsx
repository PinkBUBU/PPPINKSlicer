import React, { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { MESSAGES } from '../i18n/translations'
import { useSlicerStore } from '../store/useSlicerStore'
import type { GcodeWorkerResponse } from '../workers/gcodeParser.worker'

type ColorMode = 'type' | 'speed' | 'height'

const TYPE_META: Array<{ key: string; labelZh: string; labelEn: string; color: string }> = [
  { key: 'External perimeter', labelZh: '外墙', labelEn: 'Outer Wall', color: '#FF5C93' },
  { key: 'Perimeter', labelZh: '内墙', labelEn: 'Inner Wall', color: '#A685E2' },
  { key: 'Internal infill', labelZh: '内部填充', labelEn: 'Sparse Infill', color: '#F4B942' },
  { key: 'Solid infill', labelZh: '实心填充', labelEn: 'Solid Infill', color: '#4FC3A1' },
  { key: 'Top solid infill', labelZh: '顶层填充', labelEn: 'Top Surface', color: '#2FA88B' },
  { key: 'Support material', labelZh: '支撑', labelEn: 'Support', color: '#69B7F5' },
  { key: 'Skirt/Brim', labelZh: '裙边/边缘', labelEn: 'Skirt / Brim', color: '#FF9F7F' },
  { key: 'Other', labelZh: '其他', labelEn: 'Other', color: '#FF8FB1' }
]

const TYPE_RGB = TYPE_META.map((m) => {
  const c = new THREE.Color(m.color)
  return [c.r, c.g, c.b] as const
})

function speedToRgb(speed: number, out: THREE.Color): void {
  const t = Math.min(1, Math.max(0, (speed - 20) / 260))
  out.setHSL(0.45 - t * 0.52, 0.82, 0.58)
}

function heightToRgb(layer: number, maxLayer: number, out: THREE.Color): void {
  const t = layer / Math.max(1, maxLayer)
  out.setHSL(0.92 - t * 0.35, 0.78, 0.62)
}

const GcodePaths: React.FC<{
  parsed: GcodeWorkerResponse
  visibleLayer: number
  moveRatio: number
  colorMode: ColorMode
  showTravel: boolean
  hiddenTypeIds: Set<number>
}> = ({ parsed, visibleLayer, moveRatio, colorMode, showTravel, hiddenTypeIds }) => {
  const { extrudeGeo, travelGeo, nozzlePos } = useMemo(() => {
    const { segmentCount, maxLayer, coords, layers, typeIds, speeds, extrudes } = parsed

    // Count segments in visibleLayer for in-layer scrubbing
    let currentLayerTotal = 0
    for (let i = 0; i < segmentCount; i++) {
      if (layers[i] === visibleLayer) currentLayerTotal++
    }
    const maxInLayerIdx = Math.ceil(currentLayerTotal * moveRatio)

    const pos: number[] = []
    const col: number[] = []
    const travelPos: number[] = []
    let inLayerSeen = 0
    let lastPos: [number, number, number] | null = null
    const tmpColor = new THREE.Color()

    for (let i = 0; i < segmentCount; i++) {
      const l = layers[i]
      if (l > visibleLayer) continue
      const c6 = i * 6
      if (l === visibleLayer) {
        inLayerSeen++
        if (inLayerSeen > maxInLayerIdx) continue
        lastPos = [coords[c6 + 3], coords[c6 + 4], coords[c6 + 5]]
      }

      if (extrudes[i] === 0) {
        if (showTravel) {
          travelPos.push(
            coords[c6],
            coords[c6 + 1],
            coords[c6 + 2],
            coords[c6 + 3],
            coords[c6 + 4],
            coords[c6 + 5]
          )
        }
        continue
      }

      const tid = typeIds[i]
      if (colorMode === 'type' && hiddenTypeIds.has(tid)) continue

      pos.push(
        coords[c6],
        coords[c6 + 1],
        coords[c6 + 2],
        coords[c6 + 3],
        coords[c6 + 4],
        coords[c6 + 5]
      )

      if (colorMode === 'type') {
        const [r, g, b] = TYPE_RGB[tid] ?? TYPE_RGB[TYPE_RGB.length - 1]
        col.push(r, g, b, r, g, b)
      } else if (colorMode === 'speed') {
        speedToRgb(speeds[i], tmpColor)
        col.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b)
      } else {
        heightToRgb(l, maxLayer, tmpColor)
        col.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b)
      }
    }

    const eGeo = new THREE.BufferGeometry()
    eGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    eGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))

    const tGeo = new THREE.BufferGeometry()
    tGeo.setAttribute('position', new THREE.Float32BufferAttribute(travelPos, 3))

    return { extrudeGeo: eGeo, travelGeo: tGeo, nozzlePos: lastPos }
  }, [parsed, visibleLayer, moveRatio, colorMode, showTravel, hiddenTypeIds])

  useEffect(() => {
    return () => {
      extrudeGeo.dispose()
      travelGeo.dispose()
    }
  }, [extrudeGeo, travelGeo])

  return (
    <group>
      <lineSegments geometry={extrudeGeo}>
        <lineBasicMaterial vertexColors />
      </lineSegments>
      {showTravel && (
        <lineSegments geometry={travelGeo}>
          <lineBasicMaterial color="#69B7F5" transparent opacity={0.4} />
        </lineSegments>
      )}
      {nozzlePos && (
        <mesh position={[nozzlePos[0], nozzlePos[1] + 5, nozzlePos[2]]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[3.2, 9, 16]} />
          <meshStandardMaterial color="#FFD166" />
        </mesh>
      )}
    </group>
  )
}

export const GcodePreview: React.FC = () => {
  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const selectPlate = useSlicerStore((s) => s.selectPlate)
  const printers = useSlicerStore((s) => s.printers)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const setActiveTab = useSlicerStore((s) => s.setActiveTab)
  const theme = useSlicerStore((s) => s.theme)
  const lang = useSlicerStore((s) => s.lang)
  const t = MESSAGES[lang]

  const activePlate = plates.find((p) => p.id === activePlateId)
  const sliceResult = activePlate?.sliceResult ?? null
  const printer = printers.find((p) => p.id === selectedPrinterId) ?? printers[0]

  const [parsed, setParsed] = useState<GcodeWorkerResponse | null>(null)
  const [parsing, setParsing] = useState(false)
  const [maxLayerInput, setMaxLayerInput] = useState<number | null>(null)
  const [moveRatio, setMoveRatio] = useState<number>(1)
  const [colorMode, setColorMode] = useState<ColorMode>('type')
  const [showTravel, setShowTravel] = useState<boolean>(false)
  const [hiddenTypeIds, setHiddenTypeIds] = useState<Set<number>>(new Set())

  // Read G-code on demand from disk and parse asynchronously in Web Worker (zero multi-MB strings resident in Zustand!)
  useEffect(() => {
    if (!sliceResult?.success || (!sliceResult.gcodePath && !sliceResult.gcodeContent) || !printer) {
      setParsed(null)
      setParsing(false)
      return
    }
    let cancelled = false
    let worker: Worker | null = null
    setParsing(true)

    ;(async () => {
      const gcodeText =
        sliceResult.gcodeContent ??
        (sliceResult.gcodePath ? await window.pppink.readFileText(sliceResult.gcodePath) : '')
      if (cancelled || !gcodeText) {
        if (!cancelled) setParsing(false)
        return
      }
      worker = new Worker(new URL('../workers/gcodeParser.worker.ts', import.meta.url), {
        type: 'module'
      })
      worker.onmessage = (ev: MessageEvent<GcodeWorkerResponse>) => {
        if (cancelled) return
        setParsed(ev.data)
        setMaxLayerInput(null)
        setMoveRatio(1)
        setParsing(false)
      }
      worker.onerror = () => {
        if (!cancelled) setParsing(false)
      }
      worker.postMessage({
        gcode: gcodeText,
        bedW: printer.bedWidth,
        bedD: printer.bedDepth,
        originCenter: Boolean(printer.originCenter)
      })
    })()

    return () => {
      cancelled = true
      worker?.terminate()
    }
  }, [
    sliceResult?.gcodePath,
    sliceResult?.gcodeContent,
    sliceResult?.success,
    printer?.bedWidth,
    printer?.bedDepth,
    printer?.originCenter
  ])

  const visibleLayer =
    maxLayerInput === null ? (parsed?.maxLayer ?? 1) : Math.min(maxLayerInput, parsed?.maxLayer ?? 1)

  if (!sliceResult?.success || !printer) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#FFF5F8] p-8 text-center">
        <div className="text-5xl">🔍</div>
        <div className="text-lg font-extrabold text-[#FF5C93]">
          {activePlate?.name ?? ''} · {t.preview_empty_title}
        </div>
        <p className="max-w-sm text-xs text-[#8C6D7D]">{t.preview_empty_desc}</p>
        <button
          onClick={() => setActiveTab('prepare')}
          className="kawaii-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
        >
          {t.back_to_prepare} 🍡
        </button>
      </div>
    )
  }

  if (parsing || !parsed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#FFF5F8] text-xs font-bold text-[#FF5C93]">
        <div className="text-4xl animate-pop">🧁</div>
        <div>{lang === 'en' ? 'Parsing toolpaths in background…' : '正在后台解析 G-code 路径…'}</div>
      </div>
    )
  }

  const toggleTypeId = (id: number) => {
    setHiddenTypeIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div
      className={`relative h-full w-full ${
        theme === 'dark'
          ? 'bg-gradient-to-b from-[#231929] to-[#17101B]'
          : 'bg-gradient-to-b from-[#FFF8FA] to-[#FFE5EE]'
      }`}
    >
      <Canvas camera={{ position: [190, 170, 220], fov: 42, near: 1, far: 3000 }}>
        <ambientLight intensity={0.9} />
        <directionalLight position={[120, 200, 120]} intensity={0.8} />
        <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {printer.bedShape === 'circular' ? (
            <circleGeometry args={[printer.bedWidth / 2, 64]} />
          ) : (
            <planeGeometry args={[printer.bedWidth, printer.bedDepth]} />
          )}
          <meshStandardMaterial color={theme === 'dark' ? '#3B2844' : '#FFE3ED'} />
        </mesh>
        <GcodePaths
          parsed={parsed}
          visibleLayer={visibleLayer}
          moveRatio={moveRatio}
          colorMode={colorMode}
          showTravel={showTravel}
          hiddenTypeIds={hiddenTypeIds}
        />
        <OrbitControls makeDefault />
      </Canvas>

      {/* Top-left Legend & Color Mode Panel */}
      <div className="kawaii-card absolute left-4 top-4 w-60 p-3.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-extrabold text-[#FF5C93]">🎨 {t.color_scheme}</span>
          <select
            value={colorMode}
            onChange={(e) => setColorMode(e.target.value as ColorMode)}
            className="kawaii-input px-2 py-0.5 text-[11px] font-bold"
          >
            <option value="type">{t.color_type}</option>
            <option value="speed">{t.color_speed}</option>
            <option value="height">{t.color_height}</option>
          </select>
        </div>

        {colorMode === 'type' ? (
          <div className="mt-2.5 space-y-1">
            {TYPE_META.map((info, idx) => {
              const hidden = hiddenTypeIds.has(idx)
              return (
                <button
                  key={info.key}
                  onClick={() => toggleTypeId(idx)}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left transition cursor-pointer ${
                    hidden ? 'opacity-40 line-through' : 'hover:bg-[#FFF0F5]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: info.color }}
                    />
                    <span className="font-semibold text-[#4A3540]">
                      {lang === 'en' ? info.labelEn : info.labelZh}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="mt-3 rounded-xl bg-[#FFF5F8] p-2.5 text-[11px] text-[#7A5969]">
            <div className="mb-1.5 font-bold">
              {colorMode === 'speed'
                ? lang === 'en'
                  ? 'Speed (Slow → Fast)'
                  : '速度分布（慢 → 快）'
                : lang === 'en'
                  ? 'Height (Bottom → Top)'
                  : '层高渐变（底 → 顶）'}
            </div>
            <div
              className="h-2.5 w-full rounded-full"
              style={{
                background:
                  colorMode === 'speed'
                    ? 'linear-gradient(90deg, #4FC3A1, #F4B942, #FF5C93)'
                    : 'linear-gradient(90deg, #FF7AA8, #A685E2, #69B7F5)'
              }}
            />
          </div>
        )}

        <label className="mt-2.5 flex items-center justify-between border-t border-[#FFE3ED] pt-2 cursor-pointer">
          <span className="font-semibold text-[#5C4150]">{t.show_travel}</span>
          <input
            type="checkbox"
            checked={showTravel}
            onChange={(e) => setShowTravel(e.target.checked)}
            className="h-4 w-4"
          />
        </label>

        {plates.length > 1 && (
          <div className="mt-2.5 border-t border-[#FFE3ED] pt-2">
            <div className="mb-1 text-[10px] font-bold text-[#8C6D7D]">{t.switch_plate}</div>
            <div className="flex flex-wrap gap-1">
              {plates.map((p) => (
                <button
                  key={p.id}
                  onClick={() => selectPlate(p.id)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    p.id === activePlateId
                      ? 'bg-[#FF6B9D] text-white'
                      : 'bg-[#FFF0F5] text-[#7A5969]'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Slice Warnings Badge if any */}
      {sliceResult.warnings.length > 0 && (
        <div className="kawaii-card absolute left-4 top-[390px] w-60 border-[#FFE08A] bg-[#FFFBEB] p-3 text-[11px] text-[#8A5A00]">
          <div className="font-extrabold">⚠️ {lang === 'en' ? 'Warnings' : '切片警告'}</div>
          <div className="mt-1 max-h-20 overflow-y-auto space-y-1">
            {sliceResult.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom In-Layer Move Scrub Slider + Stats */}
      <div className="absolute bottom-4 left-4 right-72 flex flex-col gap-2">
        <div className="kawaii-card flex items-center gap-3 px-4 py-2 text-xs">
          <span className="shrink-0 font-extrabold text-[#FF5C93]">▶ {t.layer_step}</span>
          <input
            type="range"
            min={0.02}
            max={1}
            step={0.01}
            value={moveRatio}
            onChange={(e) => setMoveRatio(Number(e.target.value))}
            className="flex-1 cursor-pointer"
          />
          <span className="w-10 text-right font-bold text-[#7A5969]">
            {Math.round(moveRatio * 100)}%
          </span>
        </div>

        {sliceResult.stats && (
          <div className="kawaii-card flex flex-wrap items-center gap-5 px-5 py-2.5 text-xs">
            <div>
              <div className="text-[10px] text-[#8C6D7D]">{t.est_time}</div>
              <div className="text-sm font-extrabold text-[#FF5C93]">
                ⏱ {sliceResult.stats.estimatedTime}
              </div>
            </div>
            <div className="h-6 w-px bg-[#FFD6E5]" />
            <div>
              <div className="text-[10px] text-[#8C6D7D]">{t.filament_used}</div>
              <div className="text-sm font-extrabold text-[#2F8F7B]">
                🧵 {sliceResult.stats.filamentGrams} g / {sliceResult.stats.filamentMeters} m
              </div>
            </div>
            <div className="h-6 w-px bg-[#FFD6E5]" />
            <div>
              <div className="text-[10px] text-[#8C6D7D]">{t.est_cost}</div>
              <div className="text-sm font-extrabold text-[#8A5A00]">
                💰 ¥{sliceResult.stats.estimatedCost}
              </div>
            </div>
            <div className="h-6 w-px bg-[#FFD6E5]" />
            <div>
              <div className="text-[10px] text-[#8C6D7D]">{t.total_layers}</div>
              <div className="text-sm font-extrabold text-[#7B52AB]">
                🎂 {parsed.maxLayer}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right-side Vertical Layer Slider */}
      <div className="kawaii-card absolute right-5 top-6 flex flex-col items-center gap-2 px-3 py-4">
        <span className="text-[11px] font-extrabold text-[#FF5C93]">{t.layers}</span>
        <span className="rounded-full bg-[#FFE3ED] px-2 py-0.5 text-xs font-bold text-[#FF4D8D]">
          {visibleLayer}/{parsed.maxLayer}
        </span>
        <input
          type="range"
          min={1}
          max={parsed.maxLayer}
          value={visibleLayer}
          onChange={(e) => {
            setMaxLayerInput(Number(e.target.value))
            setMoveRatio(1)
          }}
          style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
          className="h-56 cursor-pointer"
        />
      </div>
    </div>
  )
}
