import React from 'react'
import {
  FilePlus2,
  Sparkles,
  Move,
  RotateCw,
  Maximize2,
  AlignCenterHorizontal,
  LayoutGrid,
  PlusSquare,
  ArrowDownToLine,
  Ruler,
  Trash2
} from 'lucide-react'
import { MESSAGES } from '../i18n/translations'
import { useSlicerStore, type TransformMode } from '../store/useSlicerStore'
import { getRotatedModelBounds, isModelOutOfBounds } from '../utils/geometryBounds'
import { getCachedGeometry, isPppinkProject3mf, loadModelFromPath } from '../viewer/modelLoader'

export const PrepareToolbar: React.FC = () => {
  const printers = useSlicerStore((s) => s.printers)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const filaments = useSlicerStore((s) => s.filaments)
  const selectedFilamentId = useSlicerStore((s) => s.selectedFilamentId)
  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const selectedModelId = useSlicerStore((s) => s.selectedModelId)
  const transformMode = useSlicerStore((s) => s.transformMode)
  const setTransformMode = useSlicerStore((s) => s.setTransformMode)
  const measureMode = useSlicerStore((s) => s.measureMode)
  const toggleMeasureMode = useSlicerStore((s) => s.toggleMeasureMode)
  const lang = useSlicerStore((s) => s.lang)
  const t = MESSAGES[lang]
  const addModel = useSlicerStore((s) => s.addModel)
  const openProject = useSlicerStore((s) => s.openProject)
  const addPlate = useSlicerStore((s) => s.addPlate)
  const autoArrangePlates = useSlicerStore((s) => s.autoArrangePlates)
  const updateModel = useSlicerStore((s) => s.updateModel)
  const clearActivePlate = useSlicerStore((s) => s.clearActivePlate)
  const setMascot = useSlicerStore((s) => s.setMascot)

  const activePrinter = printers.find((p) => p.id === selectedPrinterId)
  const activeFilament = filaments.find((f) => f.id === selectedFilamentId)
  const activePlate = plates.find((p) => p.id === activePlateId)
  const models = activePlate?.models ?? []
  const selectedModel = models.find((m) => m.id === selectedModelId)
  const selectedBounds = selectedModel
    ? getRotatedModelBounds(selectedModel, getCachedGeometry(selectedModel.id))
    : null

  const hasOutOfBounds = Boolean(
    activePrinter &&
      models.some((m) => m.visible && isModelOutOfBounds(m, activePrinter, getCachedGeometry(m.id)))
  )

  const handleImport = async () => {
    const paths = await window.pppink.openModelDialog()
    for (const p of paths) {
      if (await isPppinkProject3mf(p)) {
        await openProject(p)
        return
      }
      try {
        const model = await loadModelFromPath(p, activeFilament?.color ?? '#FF8FB1')
        addModel(model)
      } catch (err) {
        setMascot('sad', `导入失败：${(err as Error).message}`)
      }
    }
  }

  const handleAddSample = async () => {
    try {
      const samplePath = await window.pppink.createSampleModel()
      const model = await loadModelFromPath(samplePath, activeFilament?.color ?? '#FF8FB1')
      model.name = '🍡 测试方块.stl'
      addModel(model)
    } catch (err) {
      setMascot('sad', `生成示例失败：${(err as Error).message}`)
    }
  }

  const handleLayFlat = () => {
    if (!selectedModel) return
    updateModel(
      selectedModel.id,
      {
        position: [selectedModel.position[0], selectedModel.position[1], 0],
        rotation: [0, 0, selectedModel.rotation[2]]
      },
      true
    )
    setMascot('idle', '模型已放平贴紧热床啦 ✨')
  }

  const handleCenterSelected = () => {
    if (!selectedModel) return
    updateModel(selectedModel.id, { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, true)
    setMascot('idle', '已居中并重置变换 🎀')
  }

  const handleRotateZ90 = () => {
    if (!selectedModel) return
    const nextZ = (selectedModel.rotation[2] + 90) % 360
    updateModel(
      selectedModel.id,
      { rotation: [selectedModel.rotation[0], selectedModel.rotation[1], nextZ] },
      true
    )
  }

  const modeBtn = (mode: TransformMode, label: string, icon: React.ReactNode) => (
    <button
      onClick={() => setTransformMode(mode)}
      className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
        transformMode === mode
          ? 'bg-[#FF6B9D] text-white shadow-xs'
          : 'text-[#6D5260] hover:bg-[#FFE3ED] hover:text-[#FF4D8D]'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  )

  return (
    <div className="pointer-events-none absolute left-4 right-4 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
      {/* Left: Import, Plate & Transform Tools */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-full border-2 border-[#FFD1E2] bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur">
        <button
          onClick={handleImport}
          className="flex items-center gap-1 rounded-full bg-[#FFE3ED] px-3 py-1.5 text-xs font-extrabold text-[#FF4D8D] transition hover:bg-[#FFD1E2] cursor-pointer"
        >
          <FilePlus2 size={14} />
          <span>{t.import_model}</span>
        </button>

        <button
          onClick={handleAddSample}
          className="flex items-center gap-1 rounded-full bg-[#EFFBF8] px-2.5 py-1.5 text-xs font-bold text-[#2F8F7B] transition hover:bg-[#D9F5EE] cursor-pointer"
        >
          <Sparkles size={13} />
          <span>{t.sample_cube}</span>
        </button>

        <button
          onClick={addPlate}
          title={t.add_plate}
          className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFE3ED] cursor-pointer"
        >
          <PlusSquare size={13} />
          <span>{t.add_plate}</span>
        </button>

        <button
          onClick={() => autoArrangePlates(false)}
          disabled={models.length === 0}
          title={t.auto_arrange}
          className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFE3ED] disabled:opacity-40 cursor-pointer"
        >
          <LayoutGrid size={13} />
          <span>{t.auto_arrange}</span>
        </button>

        <div className="mx-1 h-4 w-px bg-[#FFD6E5]" />

        {modeBtn('translate', t.move, <Move size={13} />)}
        {modeBtn('rotate', t.rotate, <RotateCw size={13} />)}
        {modeBtn('scale', t.scale, <Maximize2 size={13} />)}

        <div className="mx-1 h-4 w-px bg-[#FFD6E5]" />

        <button
          onClick={handleLayFlat}
          disabled={!selectedModel}
          title="放平到底面"
          className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFE3ED] disabled:opacity-40 cursor-pointer"
        >
          <ArrowDownToLine size={13} />
          <span>{t.lay_flat}</span>
        </button>

        <button
          onClick={toggleMeasureMode}
          title="点到点距离测量"
          className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            measureMode
              ? 'bg-[#57BFA8] text-white shadow-xs'
              : 'text-[#6D5260] hover:bg-[#EFFBF8] hover:text-[#2F8F7B]'
          }`}
        >
          <Ruler size={13} />
          <span>{t.measure}</span>
        </button>

        <button
          onClick={handleRotateZ90}
          disabled={!selectedModel}
          title="绕 Z 轴顺时针转 90°"
          className="rounded-full px-2 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFE3ED] disabled:opacity-40 cursor-pointer"
        >
          90°
        </button>

        <button
          onClick={handleCenterSelected}
          disabled={!selectedModel}
          title="居中并重置变换"
          className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFE3ED] disabled:opacity-40 cursor-pointer"
        >
          <AlignCenterHorizontal size={13} />
        </button>

        {models.length > 0 && (
          <button
            onClick={clearActivePlate}
            title="清空当前打印盘"
            className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-bold text-[#D9467A] hover:bg-[#FFE3ED] cursor-pointer"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>

      {/* Right: Out-of-bounds Warning + Numeric Inspector */}
      <div className="pointer-events-auto flex items-center gap-2">
        {hasOutOfBounds && (
          <button
            onClick={() => autoArrangePlates(false)}
            className="flex items-center gap-1 rounded-full border-2 border-[#FF6B6B] bg-[#FFF0F0] px-3 py-1.5 text-[11px] font-extrabold text-[#D92D20] shadow-md cursor-pointer"
          >
            <span>⚠️ {t.out_of_bounds}</span>
          </button>
        )}
        {selectedModel && selectedBounds && (
          <div className="flex items-center gap-2 rounded-full border-2 border-[#FFD1E2] bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-[#5C4150] shadow-md backdrop-blur">
            <span className="text-[#FF5C93]">{t.size}</span>
            <span>
              {Math.round(selectedBounds.width)}×{Math.round(selectedBounds.depth)}×
              {Math.round(selectedBounds.height)} mm
            </span>
            <div className="h-3.5 w-px bg-[#FFD6E5]" />
            <span className="text-[#FF5C93]">{t.scale}</span>
            <input
              type="number"
              step={0.1}
              min={0.1}
              max={10}
              value={+selectedModel.scale[0].toFixed(2)}
              onChange={(e) => {
                const v = Math.max(0.1, Number(e.target.value) || 1)
                updateModel(selectedModel.id, { scale: [v, v, v] }, true)
              }}
              className="kawaii-input w-14 px-1.5 py-0.5 text-center text-xs font-bold"
            />
            <span>×</span>
          </div>
        )}
      </div>
    </div>
  )
}
