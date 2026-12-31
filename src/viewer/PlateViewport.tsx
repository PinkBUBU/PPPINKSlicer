import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, TransformControls, RoundedBox, Line, Html } from '@react-three/drei'
import * as THREE from 'three'
import { Lock, Unlock, Plus, Trash2 } from 'lucide-react'
import type { PlateModel, PrinterPreset, PrintPlate } from '../../electron/shared'
import { useSlicerStore } from '../store/useSlicerStore'
import {
  getCachedGeometry,
  isPppinkProject3mf,
  loadModelFromPath,
  removeCachedGeometry
} from './modelLoader'
import { getRotatedModelBounds, isModelOutOfBounds } from '../utils/geometryBounds'

/**
 * 100% offline 3D plate label rendered via native HTML5 2D CanvasTexture using local system fonts.
 * Supports crisp Chinese characters & emojis with zero external CDN requests!
 */
const OfflinePlateLabel: React.FC<{
  text: string
  color: string
  position: [number, number, number]
}> = ({ text, color, position }) => {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.font = 'bold 54px "PingFang SC", "Microsoft YaHei UI", "Nunito", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = color
      ctx.fillText(text, canvas.width / 2, canvas.height / 2)
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }, [text, color])

  useEffect(() => {
    return () => texture.dispose()
  }, [texture])

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[160, 20]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

const SinglePlateBed: React.FC<{
  printer: PrinterPreset
  plate: PrintPlate
  offsetX: number
  isActive: boolean
  isDark: boolean
  onSelectPlate: () => void
}> = ({ printer, plate, offsetX, isActive, isDark, onSelectPlate }) => {
  const { bedWidth: w, bedDepth: d, bedHeight: h, bedShape } = printer
  const isCircular = bedShape === 'circular'

  const gridLines = useMemo(() => {
    const pts: number[] = []
    const step = 16
    const halfW = w / 2
    const halfD = d / 2
    if (isCircular) {
      const r = halfW
      // Crosshairs + concentric rings for circular Delta beds
      pts.push(-r, 0.15, 0, r, 0.15, 0, 0, 0.15, -r, 0, 0.15, r)
      for (let rad = step * 2; rad <= r; rad += step * 2) {
        const segs = 48
        for (let i = 0; i < segs; i++) {
          const a1 = (i / segs) * Math.PI * 2
          const a2 = ((i + 1) / segs) * Math.PI * 2
          pts.push(
            Math.cos(a1) * rad,
            0.15,
            Math.sin(a1) * rad,
            Math.cos(a2) * rad,
            0.15,
            Math.sin(a2) * rad
          )
        }
      }
    } else {
      for (let x = -halfW; x <= halfW + 0.01; x += step) {
        pts.push(x, 0.15, -halfD, x, 0.15, halfD)
      }
      for (let z = -halfD; z <= halfD + 0.01; z += step) {
        pts.push(-halfW, 0.15, z, halfW, 0.15, z)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return geo
  }, [w, d, isCircular])

  const volumeEdges = useMemo(() => {
    const shapeGeo = isCircular
      ? new THREE.CylinderGeometry(w / 2, w / 2, h, 36, 1, true)
      : new THREE.BoxGeometry(w, h, d)
    const edges = new THREE.EdgesGeometry(shapeGeo)
    shapeGeo.dispose()
    return edges
  }, [w, h, d, isCircular])

  useEffect(() => {
    return () => {
      gridLines.dispose()
      volumeEdges.dispose()
    }
  }, [gridLines, volumeEdges])

  const bedSurfaceColor = isDark
    ? isActive
      ? '#3D2947'
      : '#2E2036'
    : isActive
      ? '#FFE3ED'
      : '#F8ECF0'
  const rimColor = isDark
    ? isActive
      ? '#FF7AA8'
      : '#553C63'
    : isActive
      ? '#FF8FB1'
      : '#E2C6D0'

  return (
    <group position={[offsetX, 0, 0]}>
      {/* PEI bed (Circular or Rectangular) */}
      {isCircular ? (
        <>
          <mesh
            position={[0, -2.05, 0]}
            receiveShadow
            onClick={(e) => {
              e.stopPropagation()
              onSelectPlate()
            }}
          >
            <cylinderGeometry args={[w / 2, w / 2, 4, 64]} />
            <meshStandardMaterial color={bedSurfaceColor} roughness={0.65} metalness={0.05} />
          </mesh>
          <mesh position={[0, -2.2, 0]}>
            <cylinderGeometry args={[w / 2 + 3, w / 2 + 3, 3.6, 64]} />
            <meshStandardMaterial color={rimColor} roughness={0.5} />
          </mesh>
        </>
      ) : (
        <>
          <RoundedBox
            args={[w, 4, d]}
            radius={3}
            smoothness={4}
            position={[0, -2.05, 0]}
            receiveShadow
            onClick={(e) => {
              e.stopPropagation()
              onSelectPlate()
            }}
          >
            <meshStandardMaterial color={bedSurfaceColor} roughness={0.65} metalness={0.05} />
          </RoundedBox>
          <mesh position={[0, -2.2, 0]}>
            <boxGeometry args={[w + 6, 3.6, d + 6]} />
            <meshStandardMaterial color={rimColor} roughness={0.5} />
          </mesh>
          <RoundedBox args={[58, 3.8, 12]} radius={2} smoothness={4} position={[0, -2.05, d / 2 + 6]}>
            <meshStandardMaterial color={isActive ? '#FF6B9D' : rimColor} roughness={0.45} />
          </RoundedBox>
        </>
      )}

      {/* Grid */}
      <lineSegments geometry={gridLines}>
        <lineBasicMaterial
          color={isActive ? '#FF9EBF' : '#9B7D8A'}
          transparent
          opacity={isActive ? 0.55 : 0.3}
        />
      </lineSegments>

      {/* Active build volume cage */}
      {isActive && (
        <lineSegments position={[0, h / 2, 0]} geometry={volumeEdges}>
          <lineBasicMaterial color="#FFB8D0" transparent opacity={0.35} />
        </lineSegments>
      )}

      {/* 100% Offline Plate Label */}
      <OfflinePlateLabel
        text={`${plate.name}${plate.locked ? ' 🔒' : ''} · ${isCircular ? `Ø${w}mm` : `${w}×${d}mm`}`}
        color={isActive ? '#FF5C93' : '#9B7D8A'}
        position={[0, 0.35, d / 2 - 14]}
      />
    </group>
  )
}

const ModelMesh: React.FC<{
  model: PlateModel
  printer: PrinterPreset
  offsetX: number
  isOnActivePlate: boolean
  selected: boolean
  onSelect: () => void
}> = ({ model, printer, offsetX, isOnActivePlate, selected, onSelect }) => {
  const meshRef = useRef<THREE.Mesh>(null)
  const transformMode = useSlicerStore((s) => s.transformMode)
  const updateModel = useSlicerStore((s) => s.updateModel)
  const pushUndoSnapshot = useSlicerStore((s) => s.pushUndoSnapshot)

  const geometry = getCachedGeometry(model.id)
  const bounds = useMemo(
    () => getRotatedModelBounds(model, geometry),
    [
      geometry,
      model.size[0],
      model.size[1],
      model.size[2],
      model.rotation[0],
      model.rotation[1],
      model.rotation[2],
      model.scale[0],
      model.scale[1],
      model.scale[2]
    ]
  )
  if (!geometry || !model.visible) return null

  const outOfBounds = isModelOutOfBounds(model, printer, geometry)

  const mesh = (
    <mesh
      ref={meshRef}
      geometry={geometry}
      position={[
        offsetX + model.position[0],
        bounds.bedLiftY + model.position[2],
        -model.position[1]
      ]}
      rotation={[
        THREE.MathUtils.degToRad(model.rotation[0]),
        THREE.MathUtils.degToRad(model.rotation[2]),
        THREE.MathUtils.degToRad(model.rotation[1])
      ]}
      scale={model.scale}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <meshStandardMaterial
        color={outOfBounds ? '#FF5E5E' : model.color}
        roughness={0.38}
        metalness={0.08}
        opacity={isOnActivePlate ? 1 : 0.72}
        transparent={!isOnActivePlate}
        emissive={outOfBounds ? '#FF2D2D' : selected ? '#FF6B9D' : '#000000'}
        emissiveIntensity={outOfBounds ? 0.25 : selected ? 0.14 : 0}
      />
    </mesh>
  )

  if (!selected || !isOnActivePlate) return mesh

  return (
    <TransformControls
      mode={transformMode}
      onMouseDown={() => {
        pushUndoSnapshot(model.id)
      }}
      onObjectChange={() => {
        const obj = meshRef.current
        if (!obj) return

        // Strictly update ONLY the active transform property to prevent bedLiftY height-ratcheting feedback during rotate/scale!
        if (transformMode === 'translate') {
          updateModel(model.id, {
            position: [
              +(obj.position.x - offsetX).toFixed(1),
              +(-obj.position.z).toFixed(1),
              +Math.max(0, obj.position.y - bounds.bedLiftY).toFixed(1)
            ]
          })
        } else if (transformMode === 'rotate') {
          updateModel(model.id, {
            rotation: [
              +THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(1),
              +THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(1),
              +THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(1)
            ]
          })
        } else if (transformMode === 'scale') {
          updateModel(model.id, {
            scale: [
              +Math.max(0.05, obj.scale.x).toFixed(3),
              +Math.max(0.05, obj.scale.y).toFixed(3),
              +Math.max(0.05, obj.scale.z).toFixed(3)
            ]
          })
        }
      }}
    >
      {mesh}
    </TransformControls>
  )
}

export const PlateViewport: React.FC = () => {
  const printers = useSlicerStore((s) => s.printers)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const filaments = useSlicerStore((s) => s.filaments)
  const selectedFilamentId = useSlicerStore((s) => s.selectedFilamentId)
  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const selectedModelId = useSlicerStore((s) => s.selectedModelId)
  const selectPlate = useSlicerStore((s) => s.selectPlate)
  const addPlate = useSlicerStore((s) => s.addPlate)
  const removePlate = useSlicerStore((s) => s.removePlate)
  const renamePlate = useSlicerStore((s) => s.renamePlate)
  const togglePlateLock = useSlicerStore((s) => s.togglePlateLock)
  const selectModel = useSlicerStore((s) => s.selectModel)
  const removeModel = useSlicerStore((s) => s.removeModel)
  const undoTransform = useSlicerStore((s) => s.undoTransform)
  const addModel = useSlicerStore((s) => s.addModel)
  const openProject = useSlicerStore((s) => s.openProject)
  const setMascot = useSlicerStore((s) => s.setMascot)
  const measureMode = useSlicerStore((s) => s.measureMode)
  const toggleMeasureMode = useSlicerStore((s) => s.toggleMeasureMode)
  const theme = useSlicerStore((s) => s.theme)

  const [measurePts, setMeasurePts] = useState<Array<[number, number, number]>>([])
  const [renamingPlateId, setRenamingPlateId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  useEffect(() => {
    if (!measureMode) setMeasurePts([])
  }, [measureMode, activePlateId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedModelId) {
        e.preventDefault()
        removeCachedGeometry(selectedModelId)
        removeModel(selectedModelId)
      } else if (e.key === 'Escape' && measureMode) {
        toggleMeasureMode()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undoTransform()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedModelId, measureMode, removeModel, toggleMeasureMode, undoTransform])

  const handleMeasurePoint = (pt: THREE.Vector3) => {
    const nextPt: [number, number, number] = [+pt.x.toFixed(2), +pt.y.toFixed(2), +pt.z.toFixed(2)]
    setMeasurePts((prev) => {
      const next = prev.length >= 2 ? [nextPt] : [...prev, nextPt]
      if (next.length === 2) {
        const dx = next[1][0] - next[0][0]
        const dy = next[1][1] - next[0][1]
        const dz = next[1][2] - next[0][2]
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz).toFixed(2)
        setMascot('happy', `测量结果：两点距离 ${dist} mm 📏`)
      }
      return next
    })
  }

  const printer = printers.find((p) => p.id === selectedPrinterId) ?? printers[0]
  const filament = filaments.find((f) => f.id === selectedFilamentId)
  const activePlate = plates.find((p) => p.id === activePlateId)
  const totalModels = plates.reduce((s, p) => s + p.models.length, 0)

  const plateSpacing = (printer?.bedWidth ?? 256) + 56

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files)
    for (const file of files) {
      const filePath = (file as File & { path?: string }).path
      if (!filePath) continue
      const ext = filePath.split('.').pop()?.toLowerCase()
      if (ext === 'json' || (ext === '3mf' && (await isPppinkProject3mf(filePath)))) {
        await openProject(filePath)
        return
      }
      if (!['stl', 'obj', '3mf'].includes(ext ?? '')) continue
      try {
        const model = await loadModelFromPath(filePath, filament?.color ?? '#FF8FB1')
        addModel(model)
      } catch (err) {
        setMascot('sad', `导入失败：${(err as Error).message}`)
      }
    }
  }

  return (
    <div
      className={`relative h-full w-full ${
        theme === 'dark'
          ? 'bg-gradient-to-b from-[#231929] via-[#1E1622] to-[#17101B]'
          : 'bg-gradient-to-b from-[#FFF8FA] via-[#FFF0F5] to-[#FFE5EE]'
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <Canvas
        shadows
        camera={{ position: [210, 195, 255], fov: 42, near: 1, far: 5000 }}
        onPointerMissed={() => selectModel(null)}
      >
        <ambientLight intensity={0.85} />
        <directionalLight
          position={[180, 320, 200]}
          intensity={1.1}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-150, 120, -140]} intensity={0.45} color="#FFD1E2" />

        {printer &&
          plates.map((plate, idx) => {
            const offsetX = idx * plateSpacing
            const isActive = plate.id === activePlateId
            return (
              <group
                key={plate.id}
                onClick={(e) => {
                  if (measureMode) {
                    e.stopPropagation()
                    handleMeasurePoint(e.point)
                  }
                }}
              >
                <SinglePlateBed
                  printer={printer}
                  plate={plate}
                  offsetX={offsetX}
                  isActive={isActive}
                  isDark={theme === 'dark'}
                  onSelectPlate={() => {
                    if (!measureMode) selectPlate(plate.id)
                  }}
                />
                {plate.models.map((m) => (
                  <ModelMesh
                    key={m.id}
                    model={m}
                    printer={printer}
                    offsetX={offsetX}
                    isOnActivePlate={isActive}
                    selected={!measureMode && isActive && m.id === selectedModelId}
                    onSelect={() => {
                      if (measureMode) return
                      if (!isActive) selectPlate(plate.id)
                      selectModel(m.id)
                    }}
                  />
                ))}
              </group>
            )
          })}

        {/* 100% Offline 3D Measurement Overlay */}
        {measureMode && measurePts.length > 0 && (
          <group>
            {measurePts.map((pt, i) => (
              <mesh key={i} position={pt}>
                <sphereGeometry args={[2.2, 16, 16]} />
                <meshBasicMaterial color="#4FC3A1" />
              </mesh>
            ))}
            {measurePts.length === 2 && (
              <>
                <Line points={measurePts} color="#4FC3A1" lineWidth={3} />
                <Html
                  center
                  position={[
                    (measurePts[0][0] + measurePts[1][0]) / 2,
                    (measurePts[0][1] + measurePts[1][1]) / 2 + 8,
                    (measurePts[0][2] + measurePts[1][2]) / 2
                  ]}
                >
                  <div className="pointer-events-none whitespace-nowrap rounded-full border-2 border-[#4FC3A1] bg-white/95 px-2.5 py-0.5 text-xs font-extrabold text-[#2F8F7B] shadow-md">
                    {`${Math.hypot(
                      measurePts[1][0] - measurePts[0][0],
                      measurePts[1][1] - measurePts[0][1],
                      measurePts[1][2] - measurePts[0][2]
                    ).toFixed(2)} mm`}
                  </div>
                </Html>
              </>
            )}
          </group>
        )}

        <OrbitControls
          makeDefault
          minDistance={60}
          maxDistance={1600}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      </Canvas>

      {/* Bottom Multi-Plate Switcher Bar */}
      <div className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-center gap-1.5 rounded-full border-2 border-[#FFD1E2] bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur">
        {plates.map((plate) => {
          const active = plate.id === activePlateId
          return (
            <div
              key={plate.id}
              onClick={() => selectPlate(plate.id)}
              onDoubleClick={(e) => {
                e.stopPropagation()
                setRenamingPlateId(plate.id)
                setRenameDraft(plate.name)
              }}
              title="双击可重命名打印盘"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-[#FF6B9D] text-white shadow-xs'
                  : 'bg-[#FFF2F6] text-[#7A5969] hover:bg-[#FFE3ED]'
              }`}
            >
              {renamingPlateId === plate.id ? (
                <input
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => {
                    if (renameDraft.trim()) renamePlate(plate.id, renameDraft.trim())
                    setRenamingPlateId(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (renameDraft.trim()) renamePlate(plate.id, renameDraft.trim())
                      setRenamingPlateId(null)
                    } else if (e.key === 'Escape') {
                      setRenamingPlateId(null)
                    }
                  }}
                  className="w-20 rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-[#4A3540] outline-none"
                />
              ) : (
                <span>{plate.name}</span>
              )}
              <span
                className={`rounded-full px-1.5 text-[10px] ${
                  active ? 'bg-white/25 text-white' : 'bg-white text-[#FF5C93]'
                }`}
              >
                {plate.models.length}
              </span>
              <button
                title={plate.locked ? '解锁打印盘' : '锁定打印盘（自动摆放不动）'}
                onClick={(e) => {
                  e.stopPropagation()
                  togglePlateLock(plate.id)
                }}
                className="opacity-80 hover:opacity-100 cursor-pointer"
              >
                {plate.locked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
              {plates.length > 1 && (
                <button
                  title="删除该打印盘"
                  onClick={(e) => {
                    e.stopPropagation()
                    removePlate(plate.id)
                  }}
                  className="opacity-80 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          )
        })}

        <button
          onClick={addPlate}
          title="新增打印盘"
          className="flex items-center gap-1 rounded-full bg-[#EFFBF8] px-2.5 py-1 text-xs font-bold text-[#2F8F7B] transition hover:bg-[#D9F5EE] cursor-pointer"
        >
          <Plus size={13} />
          <span>加盘</span>
        </button>
      </div>

      {/* Empty state hint */}
      {totalModels === 0 && activePlate && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-3xl border-2 border-dashed border-[#FFACC8] bg-white/80 px-7 py-5 text-center shadow-md backdrop-blur">
            <div className="text-3xl">🌸</div>
            <div className="mt-1 text-sm font-bold text-[#FF5C93]">
              把 STL / OBJ / 3MF 模型或项目拖到这里
            </div>
            <div className="mt-1 text-xs text-[#8C6D7D]">
              或点击上方工具栏的「导入」/「示例方块」
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
