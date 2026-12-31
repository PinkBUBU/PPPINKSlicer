import React, { useState } from 'react'
import {
  Printer,
  Palette,
  Box,
  Copy,
  Trash2,
  Eye,
  EyeOff,
  RotateCcw,
  Lock,
  Unlock,
  ArrowRightLeft,
  Settings2,
  X
} from 'lucide-react'
import type { BedPlateType, ProcessSettings } from '../../electron/shared'
import { MESSAGES, type MessageKey } from '../i18n/translations'
import { useSlicerStore } from '../store/useSlicerStore'
import { removeCachedGeometry } from '../viewer/modelLoader'

type ProcessTab = 'quality' | 'strength' | 'speed' | 'support' | 'others'

const BED_PLATES: Array<{ id: BedPlateType; zh: string; en: string }> = [
  { id: 'textured_pei', zh: '✨ 纹理 PEI 打印板（推荐）', en: '✨ Textured PEI Plate' },
  { id: 'smooth_pei', zh: '🪞 光面 PEI 打印板', en: '🪞 Smooth PEI Plate' },
  { id: 'cool_plate', zh: '❄️ 低温打印板', en: '❄️ Cool Plate' },
  { id: 'engineering', zh: '🛠️ 工程材料板', en: '🛠️ Engineering Plate' }
]

const PROCESS_TABS: Array<{ id: ProcessTab; labelKey: MessageKey }> = [
  { id: 'quality', labelKey: 'tab_quality' },
  { id: 'strength', labelKey: 'tab_strength' },
  { id: 'speed', labelKey: 'tab_speed' },
  { id: 'support', labelKey: 'tab_support' },
  { id: 'others', labelKey: 'tab_others' }
]

export const PrepareSidebar: React.FC = () => {
  const [processTab, setProcessTab] = useState<ProcessTab>('quality')
  const lang = useSlicerStore((s) => s.lang)
  const t = MESSAGES[lang]
  const clearPlateCalibrationGcode = useSlicerStore((s) => s.clearPlateCalibrationGcode)

  const printers = useSlicerStore((s) => s.printers)
  const enabledPrinterIds = useSlicerStore((s) => s.enabledPrinterIds)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const selectedNozzle = useSlicerStore((s) => s.selectedNozzle)
  const setSelectedPrinter = useSlicerStore((s) => s.setSelectedPrinter)
  const setSelectedNozzle = useSlicerStore((s) => s.setSelectedNozzle)
  const setPrinterManagerOpen = useSlicerStore((s) => s.setPrinterManagerOpen)
  const setBedPlate = useSlicerStore((s) => s.setBedPlate)

  const filaments = useSlicerStore((s) => s.filaments)
  const selectedFilamentId = useSlicerStore((s) => s.selectedFilamentId)
  const setSelectedFilament = useSlicerStore((s) => s.setSelectedFilament)

  const processes = useSlicerStore((s) => s.processes)
  const selectedProcessId = useSlicerStore((s) => s.selectedProcessId)
  const setSelectedProcess = useSlicerStore((s) => s.setSelectedProcess)
  const process = useSlicerStore((s) => s.process)
  const updateProcessField = useSlicerStore((s) => s.updateProcessField)
  const resetProcessField = useSlicerStore((s) => s.resetProcessField)

  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const selectPlate = useSlicerStore((s) => s.selectPlate)
  const togglePlateLock = useSlicerStore((s) => s.togglePlateLock)
  const moveModelToPlate = useSlicerStore((s) => s.moveModelToPlate)
  const selectedModelId = useSlicerStore((s) => s.selectedModelId)
  const selectModel = useSlicerStore((s) => s.selectModel)
  const updateModel = useSlicerStore((s) => s.updateModel)
  const removeModel = useSlicerStore((s) => s.removeModel)
  const duplicateModel = useSlicerStore((s) => s.duplicateModel)

  const visiblePrinters = printers.filter(
    (p) => p.isCustom || enabledPrinterIds.includes(p.id) || p.id === selectedPrinterId
  )
  const activePlate = plates.find((p) => p.id === activePlateId)
  const baseProcess = processes.find((p) => p.id === selectedProcessId)
  const activePrinter = printers.find((p) => p.id === selectedPrinterId)
  const activeFilament = filaments.find((f) => f.id === selectedFilamentId)
  const totalModels = plates.reduce((s, p) => s + p.models.length, 0)

  const clampNum = (raw: string, min: number, max: number, fallback: number): number => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  }

  const isModified = <K extends keyof ProcessSettings>(key: K) => {
    if (!baseProcess || !process) return false
    return baseProcess[key] !== process[key]
  }

  const renderFieldLabel = <K extends keyof ProcessSettings>(
    key: K,
    zhLabel: string,
    enLabel?: string
  ) => (
    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5C4150]">
      {isModified(key) && (
        <button
          title={lang === 'en' ? 'Modified — click to reset' : '已修改，点击恢复默认值'}
          onClick={() => resetProcessField(key)}
          className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#FF8A3D]/20 text-[#E86400] hover:bg-[#FF8A3D]/35 cursor-pointer"
        >
          <RotateCcw size={10} />
        </button>
      )}
      <span>{lang === 'en' && enLabel ? enLabel : zhLabel}</span>
    </div>
  )

  return (
    <aside className="flex h-full w-[336px] shrink-0 flex-col gap-3 overflow-y-auto border-r-2 border-[#FFD6E5] bg-[#FFF9FB] p-3">
      {/* 1. Printer, Nozzle & Bed Plate Card */}
      <section className="kawaii-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF5C93]">
            <Printer size={14} />
            <span>{t.printer}</span>
          </div>
          <button
            onClick={() => setPrinterManagerOpen(true)}
            className="flex items-center gap-1 rounded-full bg-[#FFE3ED] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF4D8D] hover:bg-[#FFD1E2] cursor-pointer"
          >
            <Settings2 size={11} />
            <span>{lang === 'en' ? 'Manage / Custom' : '机型库 / 自定义'}</span>
          </button>
        </div>

        <select
          value={selectedPrinterId}
          onChange={(e) => setSelectedPrinter(e.target.value)}
          className="kawaii-input w-full px-2.5 py-2 text-xs font-semibold"
        >
          {visiblePrinters.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isCustom ? `★ ${p.name}` : p.name}
            </option>
          ))}
        </select>

        {activePrinter && (
          <div className="mt-2 flex items-center justify-between gap-1 text-[10px]">
            <span className="font-bold text-[#8C6D7D]">
              {activePrinter.bedShape === 'circular'
                ? `Ø${activePrinter.bedWidth}×${activePrinter.bedHeight}mm`
                : `${activePrinter.bedWidth}×${activePrinter.bedDepth}×${activePrinter.bedHeight}mm`}
            </span>
            <div className="flex items-center gap-1">
              {(activePrinter.nozzleOptions?.length ? activePrinter.nozzleOptions : [0.2, 0.4, 0.6, 0.8]).map(
                (n) => (
                  <button
                    key={n}
                    onClick={() => setSelectedNozzle(n)}
                    className={`rounded-full px-1.5 py-0.5 font-bold cursor-pointer ${
                      Math.abs(selectedNozzle - n) < 0.01
                        ? 'bg-[#FF6B9D] text-white'
                        : 'bg-[#FFF0F5] text-[#7A5969] hover:bg-[#FFE3ED]'
                    }`}
                  >
                    {n}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {activePlate && (
          <div className="mt-2.5">
            <div className="mb-1 text-[11px] font-bold text-[#8C6D7D]">
              {t.bed_plate}（{activePlate.name}）
            </div>
            <select
              value={activePlate.bedPlate}
              onChange={(e) => setBedPlate(e.target.value as BedPlateType)}
              className="kawaii-input w-full px-2.5 py-1.5 text-xs font-semibold"
            >
              {BED_PLATES.map((b) => (
                <option key={b.id} value={b.id}>
                  {lang === 'en' ? b.en : b.zh}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* 2. Filament Card */}
      <section className="kawaii-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF5C93]">
            <Palette size={14} />
            <span>{t.filament}</span>
          </div>
          {activeFilament && (
            <span className="text-[11px] font-semibold text-[#8C6D7D]">
              {activeFilament.nozzleTemp}°C / {activeFilament.bedTemp}°C
            </span>
          )}
        </div>

        <div className="mb-2 flex flex-wrap gap-1.5">
          {filaments.map((f) => {
            const active = f.id === selectedFilamentId
            return (
              <button
                key={f.id}
                onClick={() => setSelectedFilament(f.id)}
                title={f.name}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'border-[#FF5C93] bg-[#FFF0F5] text-[#FF4D8D] shadow-sm'
                    : 'border-[#FFE0EC] bg-white text-[#6D5260] hover:border-[#FFB8D0]'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/10"
                  style={{ backgroundColor: f.color }}
                />
                <span>{f.material}</span>
              </button>
            )
          })}
        </div>

        <select
          value={selectedFilamentId}
          onChange={(e) => setSelectedFilament(e.target.value)}
          className="kawaii-input w-full px-2.5 py-1.5 text-xs font-semibold"
        >
          {filaments.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </section>

      {/* 3. Multi-Plate Object Tree */}
      <section className="kawaii-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF5C93]">
            <Box size={14} />
            <span>{t.object_list}</span>
          </div>
          <span className="rounded-full bg-[#EFFBF8] px-2 py-0.5 text-[10px] font-bold text-[#2F8F7B]">
            {plates.length} 盘 · {totalModels} 模型
          </span>
        </div>

        <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
          {plates.map((plate, plateIdx) => {
            const isPlateActive = plate.id === activePlateId
            const nextPlate = plates[(plateIdx + 1) % plates.length]
            return (
              <div key={plate.id} className="space-y-1">
                <div
                  onClick={() => selectPlate(plate.id)}
                  className={`flex items-center justify-between rounded-xl px-2 py-1 text-[11px] font-extrabold cursor-pointer ${
                    isPlateActive
                      ? 'bg-[#FFE3ED] text-[#FF4D8D]'
                      : 'bg-[#FFF5F8] text-[#8C6D7D] hover:bg-[#FFEBF2]'
                  }`}
                >
                  <span>
                    {plate.name} ({plate.models.length})
                  </span>
                  <button
                    title={plate.locked ? '解锁' : '锁定'}
                    onClick={(e) => {
                      e.stopPropagation()
                      togglePlateLock(plate.id)
                    }}
                    className="cursor-pointer"
                  >
                    {plate.locked ? <Lock size={11} /> : <Unlock size={11} />}
                  </button>
                </div>

                {plate.customBeforeLayerGcode && (
                  <div className="ml-2 flex items-center justify-between rounded-lg bg-[#FFF2D6] px-2 py-1 text-[10px] font-bold text-[#8A5A00]">
                    <span className="truncate">🎯 校准脚本：{plate.calibrationTag ?? '已注入'}</span>
                    <button
                      title="清除校准分层指令"
                      onClick={() => clearPlateCalibrationGcode(plate.id)}
                      className="ml-1 rounded p-0.5 hover:bg-[#FFE08A] cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </div>
                )}

                {plate.models.map((m) => {
                  const selected = isPlateActive && m.id === selectedModelId
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        if (!isPlateActive) selectPlate(plate.id)
                        selectModel(m.id)
                      }}
                      className={`ml-2 flex items-center justify-between rounded-xl border px-2 py-1 text-xs transition cursor-pointer ${
                        selected
                          ? 'border-[#FF7AA8] bg-[#FFF0F6]'
                          : 'border-[#FFE3ED] bg-white hover:bg-[#FFF9FB]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="truncate font-semibold">{m.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {plates.length > 1 && (
                          <button
                            title={`移到 ${nextPlate.name}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              moveModelToPlate(m.id, nextPlate.id)
                            }}
                            className="rounded-lg p-1 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#FF5C93] cursor-pointer"
                          >
                            <ArrowRightLeft size={12} />
                          </button>
                        )}
                        <button
                          title={m.visible ? '隐藏' : '显示'}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!isPlateActive) selectPlate(plate.id)
                            updateModel(m.id, { visible: !m.visible })
                          }}
                          className="rounded-lg p-1 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#FF5C93] cursor-pointer"
                        >
                          {m.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                        </button>
                        <button
                          title="复制"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!isPlateActive) selectPlate(plate.id)
                            duplicateModel(m.id)
                          }}
                          className="rounded-lg p-1 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#FF5C93] cursor-pointer"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          title="删除"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!isPlateActive) selectPlate(plate.id)
                            removeCachedGeometry(m.id)
                            removeModel(m.id)
                          }}
                          className="rounded-lg p-1 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#E11D48] cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </section>

      {/* 4. Process Settings (5 tabs) */}
      {process && (
        <section className="kawaii-card flex flex-col p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#FF5C93]">⚙️ {t.process_global}</span>
          </div>

          <select
            value={selectedProcessId}
            onChange={(e) => setSelectedProcess(e.target.value)}
            className="kawaii-input mb-2.5 w-full px-2.5 py-1.5 text-xs font-semibold"
          >
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="mb-3 grid grid-cols-5 gap-1 rounded-xl bg-[#FFF2F6] p-1">
            {PROCESS_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setProcessTab(tab.id)}
                className={`rounded-lg py-1 text-[11px] font-bold transition cursor-pointer ${
                  processTab === tab.id
                    ? 'bg-white text-[#FF5C93] shadow-xs'
                    : 'text-[#8C6D7D] hover:text-[#FF5C93]'
                }`}
              >
                {t[tab.labelKey]}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {processTab === 'quality' && (
              <>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('layerHeight', '层高 (mm)', 'Layer Height (mm)')}
                  <input
                    type="number"
                    step={0.04}
                    min={0.06}
                    max={0.32}
                    value={process.layerHeight}
                    onChange={(e) =>
                      updateProcessField('layerHeight', clampNum(e.target.value, 0.04, 0.6, 0.2))
                    }
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('firstLayerHeight', '首层层高 (mm)', 'First Layer (mm)')}
                  <input
                    type="number"
                    step={0.04}
                    min={0.1}
                    max={0.36}
                    value={process.firstLayerHeight}
                    onChange={(e) =>
                      updateProcessField(
                        'firstLayerHeight',
                        clampNum(e.target.value, 0.08, 0.6, 0.2)
                      )
                    }
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('seamPosition', '接缝位置', 'Seam Position')}
                  <select
                    value={process.seamPosition}
                    onChange={(e) =>
                      updateProcessField(
                        'seamPosition',
                        e.target.value as ProcessSettings['seamPosition']
                      )
                    }
                    className="kawaii-input w-24 px-2 py-1 text-xs font-semibold"
                  >
                    <option value="aligned">{lang === 'en' ? 'Aligned' : '对齐'}</option>
                    <option value="nearest">{lang === 'en' ? 'Nearest' : '最近'}</option>
                    <option value="rear">{lang === 'en' ? 'Rear' : '背面'}</option>
                    <option value="random">{lang === 'en' ? 'Random' : '随机'}</option>
                  </select>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  {renderFieldLabel('ironing', '顶面熨烫（更光滑）', 'Top Surface Ironing')}
                  <input
                    type="checkbox"
                    checked={process.ironing}
                    onChange={(e) => updateProcessField('ironing', e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
              </>
            )}

            {processTab === 'strength' && (
              <>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('perimeters', '墙层数', 'Wall Loops')}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={process.perimeters}
                    onChange={(e) => updateProcessField('perimeters', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('topSolidLayers', '顶部壳层数', 'Top Shell Layers')}
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={process.topSolidLayers}
                    onChange={(e) => updateProcessField('topSolidLayers', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('bottomSolidLayers', '底部壳层数', 'Bottom Shell Layers')}
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={process.bottomSolidLayers}
                    onChange={(e) => updateProcessField('bottomSolidLayers', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('fillDensity', '稀疏填充密度 (%)', 'Sparse Infill (%)')}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={process.fillDensity}
                    onChange={(e) => updateProcessField('fillDensity', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('fillPattern', '填充图案', 'Infill Pattern')}
                  <select
                    value={process.fillPattern}
                    onChange={(e) =>
                      updateProcessField(
                        'fillPattern',
                        e.target.value as ProcessSettings['fillPattern']
                      )
                    }
                    className="kawaii-input w-28 px-2 py-1 text-xs font-semibold"
                  >
                    <option value="gyroid">Gyroid</option>
                    <option value="grid">Grid</option>
                    <option value="cubic">Cubic</option>
                    <option value="honeycomb">Honeycomb</option>
                    <option value="rectilinear">Rectilinear</option>
                    <option value="stars">Stars ✨</option>
                  </select>
                </div>
              </>
            )}

            {processTab === 'speed' && (
              <>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('externalPerimeterSpeed', '外墙速度 (mm/s)', 'Outer Wall (mm/s)')}
                  <input
                    type="number"
                    min={20}
                    max={500}
                    step={10}
                    value={process.externalPerimeterSpeed}
                    onChange={(e) =>
                      updateProcessField('externalPerimeterSpeed', Number(e.target.value))
                    }
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('perimeterSpeed', '内墙速度 (mm/s)', 'Inner Wall (mm/s)')}
                  <input
                    type="number"
                    min={20}
                    max={500}
                    step={10}
                    value={process.perimeterSpeed}
                    onChange={(e) => updateProcessField('perimeterSpeed', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('infillSpeed', '填充速度 (mm/s)', 'Infill Speed (mm/s)')}
                  <input
                    type="number"
                    min={20}
                    max={500}
                    step={10}
                    value={process.infillSpeed}
                    onChange={(e) => updateProcessField('infillSpeed', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('travelSpeed', '空驶速度 (mm/s)', 'Travel Speed (mm/s)')}
                  <input
                    type="number"
                    min={50}
                    max={600}
                    step={20}
                    value={process.travelSpeed}
                    onChange={(e) => updateProcessField('travelSpeed', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('firstLayerSpeed', '首层速度 (mm/s)', 'First Layer (mm/s)')}
                  <input
                    type="number"
                    min={15}
                    max={150}
                    step={5}
                    value={process.firstLayerSpeed}
                    onChange={(e) => updateProcessField('firstLayerSpeed', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
              </>
            )}

            {processTab === 'support' && (
              <>
                <label className="flex items-center justify-between cursor-pointer">
                  {renderFieldLabel('supportMaterial', '启用支撑', 'Enable Support')}
                  <input
                    type="checkbox"
                    checked={process.supportMaterial}
                    onChange={(e) => updateProcessField('supportMaterial', e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('supportStyle', '支撑类型', 'Support Style')}
                  <select
                    value={process.supportStyle}
                    disabled={!process.supportMaterial}
                    onChange={(e) =>
                      updateProcessField(
                        'supportStyle',
                        e.target.value as ProcessSettings['supportStyle']
                      )
                    }
                    className="kawaii-input w-28 px-2 py-1 text-xs font-semibold disabled:opacity-50"
                  >
                    <option value="organic">{lang === 'en' ? 'Tree (Organic)' : '树状 (有机)'}</option>
                    <option value="grid">{lang === 'en' ? 'Normal Grid' : '普通网格'}</option>
                    <option value="snug">{lang === 'en' ? 'Snug' : '贴合'}</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('supportThresholdAngle', '悬垂阈值角度 (°)', 'Threshold Angle (°)')}
                  <input
                    type="number"
                    min={10}
                    max={80}
                    disabled={!process.supportMaterial}
                    value={process.supportThresholdAngle}
                    onChange={(e) =>
                      updateProcessField('supportThresholdAngle', Number(e.target.value))
                    }
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold disabled:opacity-50"
                  />
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  {renderFieldLabel('supportOnBuildPlateOnly', '仅从热床生成', 'On Build Plate Only')}
                  <input
                    type="checkbox"
                    disabled={!process.supportMaterial}
                    checked={process.supportOnBuildPlateOnly}
                    onChange={(e) => updateProcessField('supportOnBuildPlateOnly', e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
              </>
            )}

            {processTab === 'others' && (
              <>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('brimWidth', 'Brim 边缘宽度 (mm)', 'Brim Width (mm)')}
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={1}
                    value={process.brimWidth}
                    onChange={(e) => updateProcessField('brimWidth', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {renderFieldLabel('skirtLoops', '裙边圈数', 'Skirt Loops')}
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={process.skirtLoops}
                    onChange={(e) => updateProcessField('skirtLoops', Number(e.target.value))}
                    className="kawaii-input w-20 px-2 py-1 text-right text-xs font-bold"
                  />
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  {renderFieldLabel('spiralVase', '螺旋花瓶模式', 'Spiral Vase Mode')}
                  <input
                    type="checkbox"
                    checked={process.spiralVase}
                    onChange={(e) => updateProcessField('spiralVase', e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
                {process.spiralVase && (
                  <div className="rounded-xl bg-[#FFF2D6] px-2.5 py-1.5 text-[10px] font-bold text-[#8A5A00]">
                    {lang === 'en'
                      ? 'Vase mode auto-sets: 1 wall, 0 top layers, 0% infill, supports off.'
                      : '花瓶模式已自动联动：1 墙、0 顶层、0% 填充、自动关闭支撑。'}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </aside>
  )
}
