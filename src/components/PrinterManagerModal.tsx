import React, { useMemo, useState } from 'react'
import {
  X,
  Search,
  Plus,
  Copy,
  Trash2,
  Download,
  Upload,
  Check,
  Printer,
  Wrench
} from 'lucide-react'
import type { BedShapeType, PrinterBrand, PrinterKinematics, PrinterPreset } from '../../electron/shared'
import { useSlicerStore } from '../store/useSlicerStore'

const BRANDS: Array<'ALL' | PrinterBrand> = [
  'ALL',
  'Bambu Lab',
  'Prusa',
  'Creality',
  'Elegoo',
  'QIDI',
  'Anycubic',
  'FlashForge',
  'Voron & DIY',
  'Custom'
]

const KLIPPER_TEMPLATE_START = `; Klipper START_PRINT
START_PRINT EXTRUDER_TEMP=[first_layer_temperature] BED_TEMP=[first_layer_bed_temperature]`

const MARLIN_TEMPLATE_START = `; Marlin Start G-code
M140 S[first_layer_bed_temperature]
M104 S[first_layer_temperature]
G28
M190 S[first_layer_bed_temperature]
M109 S[first_layer_temperature]
G90
M83
G1 X5 Y10 Z0.3 F5000
G1 X5 Y120 E12 F1500
G92 E0`

const DEFAULT_TEMPLATE_END = `; End G-code
M400
G91
G1 E-2 F2700
G1 Z5 F1200
G90
G1 X0 Y200 F6000
M104 S0
M140 S0
M106 S0
M84`

function createBlankCustomPrinter(): PrinterPreset {
  return {
    id: `custom_${Date.now()}`,
    name: '我的自定义打印机',
    brand: 'Custom',
    series: 'Custom',
    kinematics: 'corexy',
    bedShape: 'rectangular',
    originCenter: false,
    extruderCount: 1,
    nozzleDiameter: 0.4,
    nozzleOptions: [0.2, 0.4, 0.6, 0.8],
    bedWidth: 250,
    bedDepth: 250,
    bedHeight: 250,
    maxNozzleTemp: 300,
    maxBedTemp: 110,
    chamberTempMax: 0,
    gcodeFlavor: 'klipper',
    maxSpeed: 500,
    maxAccel: 15000,
    bedOffsetTemp: { textured_pei: 0, smooth_pei: 0, cool_plate: -20, engineering: 5 },
    startGcode: KLIPPER_TEMPLATE_START,
    endGcode: DEFAULT_TEMPLATE_END,
    tag: '自定义',
    isCustom: true
  }
}

export const PrinterManagerModal: React.FC = () => {
  const open = useSlicerStore((s) => s.printerManagerOpen)
  const setOpen = useSlicerStore((s) => s.setPrinterManagerOpen)
  const printers = useSlicerStore((s) => s.printers)
  const enabledPrinterIds = useSlicerStore((s) => s.enabledPrinterIds)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const toggleEnabledPrinter = useSlicerStore((s) => s.toggleEnabledPrinter)
  const setSelectedPrinter = useSlicerStore((s) => s.setSelectedPrinter)
  const saveCustomPrinter = useSlicerStore((s) => s.saveCustomPrinter)
  const deleteCustomPrinter = useSlicerStore((s) => s.deleteCustomPrinter)
  const importCustomPrinter = useSlicerStore((s) => s.importCustomPrinter)
  const exportCustomPrinter = useSlicerStore((s) => s.exportCustomPrinter)
  const lang = useSlicerStore((s) => s.lang)
  const en = lang === 'en'

  const [mode, setMode] = useState<'catalog' | 'builder'>('catalog')
  const [brandFilter, setBrandFilter] = useState<'ALL' | PrinterBrand>('ALL')
  const [search, setSearch] = useState('')
  const [builderStep, setBuilderStep] = useState<1 | 2 | 3 | 4>(1)
  const [draft, setDraft] = useState<PrinterPreset>(() => createBlankCustomPrinter())

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return printers.filter((p) => {
      if (brandFilter !== 'ALL' && p.brand !== brandFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.tag.toLowerCase().includes(q)
      )
    })
  }, [printers, brandFilter, search])

  if (!open) return null

  const startNewCustom = () => {
    setDraft(createBlankCustomPrinter())
    setBuilderStep(1)
    setMode('builder')
  }

  const startCloneOrEdit = (p: PrinterPreset, asClone: boolean) => {
    setDraft({
      ...p,
      id: asClone ? `custom_${Date.now()}` : p.id,
      name: asClone ? `${p.name} (自定义)` : p.name,
      brand: 'Custom',
      isCustom: true
    })
    setBuilderStep(1)
    setMode('builder')
  }

  const handleSaveDraft = async () => {
    const finalDraft: PrinterPreset = {
      ...draft,
      name: draft.name.trim() || '自定义打印机',
      bedDepth: draft.bedShape === 'circular' ? draft.bedWidth : draft.bedDepth,
      originCenter: draft.bedShape === 'circular' ? true : draft.originCenter,
      isCustom: true
    }
    await saveCustomPrinter(finalDraft)
    setMode('catalog')
    setOpen(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="kawaii-card flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden bg-[#FFF9FB]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b-2 border-[#FFD6E5] bg-white px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFE3ED] text-[#FF4D8D]">
              <Printer size={16} />
            </span>
            <div>
              <div className="text-sm font-black text-[#4A3540]">
                {en ? 'Printer Manager & Custom Builder' : '打印机库管理 & 自定义打印机向导'}
              </div>
              <div className="text-[11px] text-[#8C6D7D]">
                {en
                  ? `${printers.length} printers available · Select your machines or build your own`
                  : `内置 8 大主流品牌共 ${printers.length} 款机型，支持勾选启用、克隆改配或自由新建`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode('catalog')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                mode === 'catalog'
                  ? 'bg-[#FF6B9D] text-white'
                  : 'bg-[#FFF2F6] text-[#7A5969] hover:bg-[#FFE3ED]'
              }`}
            >
              {en ? 'Printer Catalog' : '主流机型库'}
            </button>
            <button
              onClick={startNewCustom}
              className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                mode === 'builder'
                  ? 'bg-[#FF6B9D] text-white'
                  : 'bg-[#EFFBF8] text-[#2F8F7B] hover:bg-[#D9F5EE]'
              }`}
            >
              <Plus size={13} />
              <span>{en ? 'Add Custom Printer' : '新建自定义打印机'}</span>
            </button>
            <button
              onClick={importCustomPrinter}
              title="导入 PrusaSlicer .ini 或 PPPINKSlicer .json 配置"
              className="flex items-center gap-1 rounded-full border border-[#FFD1E2] bg-white px-3 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFF0F5] cursor-pointer"
            >
              <Upload size={13} />
              <span>{en ? 'Import .ini' : '导入 .ini'}</span>
            </button>
            <button
              onClick={() => setOpen(false)}
              className="ml-1 rounded-full p-1.5 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#FF4D8D] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Mode 1: Brand Catalog */}
        {mode === 'catalog' ? (
          <div className="flex flex-1 overflow-hidden">
            {/* Brand Sidebar */}
            <div className="w-44 shrink-0 space-y-1 overflow-y-auto border-r border-[#FFD6E5] bg-white/80 p-3">
              {BRANDS.map((b) => {
                const count =
                  b === 'ALL' ? printers.length : printers.filter((p) => p.brand === b).length
                const active = brandFilter === b
                return (
                  <button
                    key={b}
                    onClick={() => setBrandFilter(b)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#FF6B9D] text-white shadow-xs'
                        : 'text-[#6D5260] hover:bg-[#FFF0F5]'
                    }`}
                  >
                    <span className="truncate">
                      {b === 'ALL' ? (en ? 'All Brands' : '全部品牌') : b}
                    </span>
                    <span
                      className={`rounded-full px-1.5 text-[10px] ${
                        active ? 'bg-white/25 text-white' : 'bg-[#FFF0F5] text-[#FF5C93]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Printer Grid */}
            <div className="flex flex-1 flex-col overflow-hidden p-4">
              <div className="mb-3 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#A08090]"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      en
                        ? 'Search H2D, CORE One, K2 Plus, Centauri, Voron...'
                        : '搜索 H2D、CORE One、K2 Plus、半人马、Plus4、Voron…'
                    }
                    className="kawaii-input w-full py-2 pl-9 pr-3 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((p) => {
                  const enabled = enabledPrinterIds.includes(p.id)
                  const isCurrent = p.id === selectedPrinterId
                  return (
                    <div
                      key={p.id}
                      className={`kawaii-card flex flex-col justify-between p-3.5 transition ${
                        isCurrent ? 'ring-2 ring-[#FF5C93] bg-[#FFF0F6]' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="rounded-full bg-[#FFE3ED] px-2 py-0.5 text-[10px] font-extrabold text-[#FF4D8D]">
                              {p.brand}
                            </span>
                            {p.extruderCount === 2 && (
                              <span className="ml-1 rounded-full bg-[#FFF2D6] px-2 py-0.5 text-[10px] font-bold text-[#8A5A00]">
                                双喷头
                              </span>
                            )}
                            {p.chamberTempMax > 0 && (
                              <span className="ml-1 rounded-full bg-[#EFFBF8] px-2 py-0.5 text-[10px] font-bold text-[#2F8F7B]">
                                {p.chamberTempMax}°C 腔温
                              </span>
                            )}
                          </div>
                          <button
                            onClick={() => toggleEnabledPrinter(p.id)}
                            title={enabled ? '从侧边栏隐藏' : '勾选显示到侧边栏'}
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                              enabled
                                ? 'border-[#57BFA8] bg-[#57BFA8] text-white'
                                : 'border-[#FFD1E2] bg-white text-transparent hover:border-[#FF6B9D]'
                            }`}
                          >
                            <Check size={12} />
                          </button>
                        </div>

                        <div className="mt-2 text-sm font-extrabold text-[#4A3540]">{p.name}</div>
                        <div className="mt-1 text-[11px] text-[#8C6D7D]">
                          {p.bedShape === 'circular'
                            ? `圆形热床 Ø${p.bedWidth} × ${p.bedHeight} mm`
                            : `${p.bedWidth}×${p.bedDepth}×${p.bedHeight} mm`}{' '}
                          · {p.gcodeFlavor.toUpperCase()} · {p.maxAccel} mm/s²
                        </div>
                        <div className="mt-1 text-[10px] font-bold text-[#2F8F7B]">{p.tag}</div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#FFEBF2] pt-2.5">
                        <button
                          onClick={() => {
                            setSelectedPrinter(p.id)
                            setOpen(false)
                          }}
                          className="kawaii-btn-primary px-3 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          {isCurrent
                            ? en
                              ? 'Active'
                              : '当前使用'
                            : en
                              ? 'Use Now'
                              : '立即使用'}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            title={p.isCustom ? '编辑' : '克隆为自定义机型'}
                            onClick={() => startCloneOrEdit(p, !p.isCustom)}
                            className="rounded-lg p-1.5 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#FF5C93] cursor-pointer"
                          >
                            {p.isCustom ? <Wrench size={13} /> : <Copy size={13} />}
                          </button>
                          {p.isCustom && (
                            <>
                              <button
                                title="导出 JSON 分享"
                                onClick={() => exportCustomPrinter(p)}
                                className="rounded-lg p-1.5 text-[#8C6D7D] hover:bg-[#EFFBF8] hover:text-[#2F8F7B] cursor-pointer"
                              >
                                <Download size={13} />
                              </button>
                              <button
                                title="删除自定义打印机"
                                onClick={() => deleteCustomPrinter(p.id)}
                                className="rounded-lg p-1.5 text-[#8C6D7D] hover:bg-[#FFE3ED] hover:text-[#E11D48] cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: 4-Step Custom Printer Builder Wizard */
          <div className="flex flex-1 flex-col overflow-hidden p-6">
            {/* Stepper Pills */}
            <div className="mb-5 grid grid-cols-4 gap-2">
              {[
                { s: 1 as const, zh: '1. 基础与热床形状', en: '1. Bed & Shape' },
                { s: 2 as const, zh: '2. 喷头与温控上限', en: '2. Extruder & Temps' },
                { s: 3 as const, zh: '3. 固件与运动学', en: '3. Firmware & Speed' },
                { s: 4 as const, zh: '4. 自定义 G-code', en: '4. Custom G-code' }
              ].map((item) => (
                <button
                  key={item.s}
                  onClick={() => setBuilderStep(item.s)}
                  className={`rounded-2xl py-2 text-xs font-extrabold transition cursor-pointer ${
                    builderStep === item.s
                      ? 'bg-[#FF6B9D] text-white shadow-sm'
                      : 'bg-white text-[#7A5969] border border-[#FFD6E5] hover:bg-[#FFF0F5]'
                  }`}
                >
                  {en ? item.en : item.zh}
                </button>
              ))}
            </div>

            <div className="kawaii-card flex-1 overflow-y-auto p-6 text-xs">
              {builderStep === 1 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Printer Name' : '打印机名称'}
                    </label>
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="kawaii-input mt-1 w-full px-3 py-2 text-sm font-bold"
                      placeholder="例如：我的改装 Voron 300 / 自组三角洲"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Kinematics' : '机械结构'}
                    </label>
                    <select
                      value={draft.kinematics}
                      onChange={(e) => {
                        const kin = e.target.value as PrinterKinematics
                        setDraft({
                          ...draft,
                          kinematics: kin,
                          bedShape: kin === 'delta' ? 'circular' : draft.bedShape,
                          originCenter: kin === 'delta' ? true : draft.originCenter
                        })
                      }}
                      className="kawaii-input mt-1 w-full px-3 py-2 font-semibold"
                    >
                      <option value="corexy">CoreXY</option>
                      <option value="bedslinger">龙门床动 (Bed Slinger)</option>
                      <option value="delta">三角洲 (Delta 圆形热床)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Bed Shape' : '热床形状'}
                    </label>
                    <select
                      value={draft.bedShape}
                      onChange={(e) => {
                        const shape = e.target.value as BedShapeType
                        setDraft({
                          ...draft,
                          bedShape: shape,
                          originCenter: shape === 'circular' ? true : draft.originCenter
                        })
                      }}
                      className="kawaii-input mt-1 w-full px-3 py-2 font-semibold"
                    >
                      <option value="rectangular">{en ? 'Rectangular' : '矩形热床'}</option>
                      <option value="circular">{en ? 'Circular (Delta)' : '圆形热床 (三角洲)'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {draft.bedShape === 'circular'
                        ? en
                          ? 'Bed Diameter (mm)'
                          : '热床直径 (mm)'
                        : en
                          ? 'Bed Width X (mm)'
                          : '热床宽度 X (mm)'}
                    </label>
                    <input
                      type="number"
                      min={80}
                      max={1000}
                      value={draft.bedWidth}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          bedWidth: Math.max(80, Number(e.target.value) || 220),
                          bedDepth:
                            draft.bedShape === 'circular'
                              ? Math.max(80, Number(e.target.value) || 220)
                              : draft.bedDepth
                        })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  {draft.bedShape === 'rectangular' && (
                    <div>
                      <label className="font-bold text-[#6D5260]">
                        {en ? 'Bed Depth Y (mm)' : '热床深度 Y (mm)'}
                      </label>
                      <input
                        type="number"
                        min={80}
                        max={1000}
                        value={draft.bedDepth}
                        onChange={(e) =>
                          setDraft({ ...draft, bedDepth: Math.max(80, Number(e.target.value) || 220) })
                        }
                        className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                      />
                    </div>
                  )}

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Max Print Height Z (mm)' : '最大打印高度 Z (mm)'}
                    </label>
                    <input
                      type="number"
                      min={80}
                      max={1000}
                      value={draft.bedHeight}
                      onChange={(e) =>
                        setDraft({ ...draft, bedHeight: Math.max(80, Number(e.target.value) || 250) })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-5 font-bold text-[#6D5260] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.originCenter)}
                      onChange={(e) => setDraft({ ...draft, originCenter: e.target.checked })}
                      className="h-4 w-4"
                    />
                    <span>{en ? 'Origin at Bed Center (0,0)' : '坐标原点在热床正中心 (0,0)'}</span>
                  </label>
                </div>
              )}

              {builderStep === 2 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Default Nozzle Diameter (mm)' : '默认喷嘴直径 (mm)'}
                    </label>
                    <input
                      type="number"
                      step={0.05}
                      min={0.15}
                      max={1.2}
                      value={draft.nozzleDiameter}
                      onChange={(e) =>
                        setDraft({ ...draft, nozzleDiameter: Number(e.target.value) || 0.4 })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Extruder Count' : '喷头数量'}
                    </label>
                    <select
                      value={draft.extruderCount}
                      onChange={(e) =>
                        setDraft({ ...draft, extruderCount: Number(e.target.value) as 1 | 2 })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-semibold"
                    >
                      <option value={1}>{en ? 'Single Extruder' : '单喷头'}</option>
                      <option value={2}>{en ? 'Dual Extruder' : '双喷头'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Max Nozzle Temp (°C)' : '最高喷嘴温度 (°C)'}
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={450}
                      value={draft.maxNozzleTemp}
                      onChange={(e) =>
                        setDraft({ ...draft, maxNozzleTemp: Number(e.target.value) || 300 })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Max Bed Temp (°C)' : '最高热床温度 (°C)'}
                    </label>
                    <input
                      type="number"
                      min={60}
                      max={150}
                      value={draft.maxBedTemp}
                      onChange={(e) =>
                        setDraft({ ...draft, maxBedTemp: Number(e.target.value) || 110 })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Active Chamber Temp Max (°C, 0 = None)' : '主动加热腔温上限 (°C，0 表示无)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={draft.chamberTempMax}
                      onChange={(e) =>
                        setDraft({ ...draft, chamberTempMax: Number(e.target.value) || 0 })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>
                </div>
              )}

              {builderStep === 3 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Firmware G-code Flavor' : '固件 G-code 风味'}
                    </label>
                    <select
                      value={draft.gcodeFlavor}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          gcodeFlavor: e.target.value as PrinterPreset['gcodeFlavor']
                        })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-semibold"
                    >
                      <option value="klipper">Klipper</option>
                      <option value="marlin2">Marlin 2</option>
                      <option value="reprapfirmware">RepRapFirmware (Duet)</option>
                      <option value="marlin">Marlin (Legacy)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Max Travel/Print Speed (mm/s)' : '机器最大速度 (mm/s)'}
                    </label>
                    <input
                      type="number"
                      min={60}
                      max={1000}
                      value={draft.maxSpeed}
                      onChange={(e) =>
                        setDraft({ ...draft, maxSpeed: Math.max(60, Number(e.target.value) || 300) })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">
                      {en ? 'Max Acceleration (mm/s²)' : '机器最大加速度 (mm/s²)'}
                    </label>
                    <input
                      type="number"
                      min={500}
                      max={60000}
                      step={500}
                      value={draft.maxAccel}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          maxAccel: Math.max(500, Number(e.target.value) || 5000)
                        })
                      }
                      className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                    />
                  </div>
                </div>
              )}

              {builderStep === 4 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#8C6D7D]">
                      {en ? 'Quick Templates:' : '快捷模板：'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, startGcode: KLIPPER_TEMPLATE_START })}
                      className="rounded-full bg-[#FFE3ED] px-3 py-1 text-[11px] font-bold text-[#FF4D8D] hover:bg-[#FFD1E2] cursor-pointer"
                    >
                      Klipper START_PRINT
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, startGcode: MARLIN_TEMPLATE_START })}
                      className="rounded-full bg-[#EFFBF8] px-3 py-1 text-[11px] font-bold text-[#2F8F7B] hover:bg-[#D9F5EE] cursor-pointer"
                    >
                      Marlin G28 + 擦嘴线
                    </button>
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">Start G-code</label>
                    <textarea
                      rows={6}
                      value={draft.startGcode}
                      onChange={(e) => setDraft({ ...draft, startGcode: e.target.value })}
                      className="kawaii-input mt-1 w-full p-3 font-mono text-[11px]"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#6D5260]">End G-code</label>
                    <textarea
                      rows={5}
                      value={draft.endGcode}
                      onChange={(e) => setDraft({ ...draft, endGcode: e.target.value })}
                      className="kawaii-input mt-1 w-full p-3 font-mono text-[11px]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Wizard Footer */}
            <div className="mt-4 flex items-center justify-between">
              <button
                onClick={() =>
                  builderStep > 1
                    ? setBuilderStep((builderStep - 1) as 1 | 2 | 3 | 4)
                    : setMode('catalog')
                }
                className="rounded-full border border-[#FFD1E2] bg-white px-4 py-2 text-xs font-bold text-[#6D5260] hover:bg-[#FFF0F5] cursor-pointer"
              >
                {builderStep > 1 ? (en ? 'Previous' : '上一步') : en ? 'Back' : '返回机型库'}
              </button>

              <div className="flex gap-2">
                {builderStep < 4 ? (
                  <button
                    onClick={() => setBuilderStep((builderStep + 1) as 1 | 2 | 3 | 4)}
                    className="kawaii-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
                  >
                    {en ? 'Next Step' : '下一步'}
                  </button>
                ) : (
                  <button
                    onClick={handleSaveDraft}
                    className="kawaii-btn-mint px-6 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    {en ? 'Save & Activate Printer' : '保存并启用这台打印机 ✨'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
