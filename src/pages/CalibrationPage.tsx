import React, { useState } from 'react'
import { Flame, Droplets, Compass, Sparkles, CheckCircle2 } from 'lucide-react'
import type { CalibrationType } from '../../electron/shared'
import { useSlicerStore } from '../store/useSlicerStore'
import { loadModelFromPath } from '../viewer/modelLoader'

export const CalibrationPage: React.FC = () => {
  const [selected, setSelected] = useState<CalibrationType>('temp_tower')
  const [startTemp, setStartTemp] = useState(230)
  const [endTemp, setEndTemp] = useState(190)
  const [stepTemp, setStepTemp] = useState(10)

  const [bestTemp, setBestTemp] = useState(215)
  const [bestFlow, setBestFlow] = useState(0.98)
  const [generatedNote, setGeneratedNote] = useState('')

  const filaments = useSlicerStore((s) => s.filaments)
  const selectedFilamentId = useSlicerStore((s) => s.selectedFilamentId)
  const updateSelectedFilament = useSlicerStore((s) => s.updateSelectedFilament)
  const addModel = useSlicerStore((s) => s.addModel)
  const setPlateBeforeLayerGcode = useSlicerStore((s) => s.setPlateBeforeLayerGcode)
  const setActiveTab = useSlicerStore((s) => s.setActiveTab)
  const setMascot = useSlicerStore((s) => s.setMascot)
  const lang = useSlicerStore((s) => s.lang)
  const en = lang === 'en'

  const activeFilament = filaments.find((f) => f.id === selectedFilamentId)

  const handleGenerate = async () => {
    try {
      const res = await window.pppink.generateCalibration({
        type: selected,
        startTemp,
        endTemp,
        stepTemp
      })
      const model = await loadModelFromPath(res.filePath, activeFilament?.color ?? '#FF8FB1')
      model.name = res.modelName
      model.isCalibration = true
      addModel(model)
      const tagLabel =
        selected === 'temp_tower'
          ? `${en ? 'Temp Tower' : '温度塔'} ${startTemp}→${endTemp}°C`
          : selected === 'flow_rate'
            ? `${en ? 'Flow Tower' : '流量塔'} 90%→110%`
            : `${en ? 'PA Tower' : 'PA 锐角塔'} 0.00→0.10`
      setPlateBeforeLayerGcode(res.beforeLayerGcode, tagLabel)
      setGeneratedNote(`${res.summary} ${res.recommendedNote}`)
      setActiveTab('prepare')
      setMascot(
        'happy',
        en
          ? 'Calibration model & layer G-code injected! Ready to slice 🎯'
          : '已生成校准模型并注入分层变参指令，直接切片即可 🎯'
      )
    } catch (err) {
      setMascot('sad', `${en ? 'Failed: ' : '生成校准模型失败：'}${(err as Error).message}`)
    }
  }

  const handleApplyTemp = () => {
    updateSelectedFilament({ nozzleTemp: bestTemp, firstLayerNozzleTemp: bestTemp })
    setMascot(
      'happy',
      en
        ? `Saved ${bestTemp}°C to ${activeFilament?.name}! ✨`
        : `已把 ${bestTemp}°C 写回「${activeFilament?.name}」预设啦 ✨`
    )
  }

  const handleApplyFlow = () => {
    updateSelectedFilament({ extrusionMultiplier: bestFlow })
    setMascot(
      'happy',
      en
        ? `Saved flow ratio ${bestFlow} to ${activeFilament?.name}! ✨`
        : `已把流量倍率 ${bestFlow} 写回「${activeFilament?.name}」预设啦 ✨`
    )
  }

  const cards: Array<{
    id: CalibrationType
    title: string
    subtitle: string
    icon: React.ReactNode
  }> = [
    {
      id: 'temp_tower',
      title: en ? 'Temperature Tower' : '温度塔校准',
      subtitle: en
        ? 'Stepped bridge tower with automatic per-section M104 temperature G-code'
        : '找出拉丝最少、桥接最平滑的最佳打印温度（自动注入分层变温）',
      icon: <Flame size={20} className="text-[#FF5C93]" />
    },
    {
      id: 'flow_rate',
      title: en ? 'Flow Rate Tower' : '流量倍率校准',
      subtitle: en
        ? '5-tier stepped tower with automatic M221 flow stepping (90%–110%)'
        : '5 层阶梯测试塔，自动注入 M221 分层流量（90%~110%）',
      icon: <Droplets size={20} className="text-[#2F8F7B]" />
    },
    {
      id: 'pressure_advance',
      title: en ? 'Pressure Advance (PA)' : '压力提前 (PA) 校准',
      subtitle: en
        ? '90° corner tower with automatic M900 K stepping (0.00–0.10)'
        : '90° 锐角测试塔，自动注入 M900 K 分层步进改善拐角鼓包',
      icon: <Compass size={20} className="text-[#7B52AB]" />
    }
  ]

  return (
    <div className="h-full overflow-y-auto bg-[#FFF5F8] p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-black text-[#4A3540]">
            🎯 {en ? 'Filament Calibration Wizard' : '耗材校准向导'}
          </h1>
          <p className="mt-1 text-xs text-[#7A5969]">
            {en ? 'Target Filament: ' : '当前目标耗材：'}
            <span className="font-extrabold text-[#FF5C93]">
              {activeFilament?.name ?? '—'}
            </span>
            （{en ? 'Nozzle' : '喷嘴'} {activeFilament?.nozzleTemp}°C ·{' '}
            {en ? 'Flow' : '流量倍率'} {activeFilament?.extrusionMultiplier}）
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {cards.map((c) => {
            const active = selected === c.id
            return (
              <button
                key={c.id}
                onClick={() => setSelected(c.id)}
                className={`kawaii-card p-5 text-left transition hover:-translate-y-0.5 cursor-pointer ${
                  active ? 'ring-2 ring-[#FF5C93] bg-[#FFF0F6]' : ''
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF5F8]">
                  {c.icon}
                </div>
                <div className="mt-3 text-sm font-extrabold text-[#4A3540]">{c.title}</div>
                <div className="mt-1 text-xs leading-relaxed text-[#8C6D7D]">{c.subtitle}</div>
              </button>
            )
          })}
        </div>

        {/* Step 1 */}
        <div className="kawaii-card p-6">
          <div className="text-sm font-extrabold text-[#FF5C93]">
            {en ? 'Step 1 · Generate Calibration Model' : '步骤 1 · 生成测试模型'}
          </div>

          {selected === 'temp_tower' && (
            <div className="mt-4 grid grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-bold text-[#6D5260]">
                  {en ? 'Start Temp (°C)' : '起始温度 (°C)'}
                </label>
                <input
                  type="number"
                  value={startTemp}
                  onChange={(e) => setStartTemp(Number(e.target.value))}
                  className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-[#6D5260]">
                  {en ? 'End Temp (°C)' : '结束温度 (°C)'}
                </label>
                <input
                  type="number"
                  value={endTemp}
                  onChange={(e) => setEndTemp(Number(e.target.value))}
                  className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-[#6D5260]">
                  {en ? 'Step (°C)' : '每段步长 (°C)'}
                </label>
                <input
                  type="number"
                  min={5}
                  max={20}
                  step={5}
                  value={stepTemp}
                  onChange={(e) => setStepTemp(Number(e.target.value))}
                  className="kawaii-input mt-1 w-full px-3 py-2 font-bold"
                />
              </div>
            </div>
          )}

          {selected === 'flow_rate' && (
            <p className="mt-3 text-xs text-[#7A5969]">
              {en
                ? 'Generates a 5-tier stepped tower with automatic M221 flow overrides (90%, 95%, 100%, 105%, 110%).'
                : '将自动生成 5 层阶梯流量塔并注入 M221 分层流量指令（90%~110%），切片打印后挑选顶面最细腻的一级。'}
            </p>
          )}

          {selected === 'pressure_advance' && (
            <p className="mt-3 text-xs text-[#7A5969]">
              {en
                ? 'Generates a 40×40×24mm 90° corner tower with automatic M900 K stepping from 0.00 to 0.10.'
                : '将自动生成 40×40×24mm 直角测试塔并注入 M900 K 分层步进指令（0.00→0.10），观察 90° 拐角锐利度。'}
            </p>
          )}

          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={handleGenerate}
              className="kawaii-btn-primary flex items-center gap-1.5 px-5 py-2.5 text-xs font-extrabold cursor-pointer"
            >
              <Sparkles size={14} />
              <span>{en ? 'Generate & Add to Plate' : '生成模型并放入打印盘'}</span>
            </button>
            {generatedNote && <span className="text-xs text-[#2F8F7B]">{generatedNote}</span>}
          </div>
        </div>

        {/* Step 2 */}
        <div className="kawaii-card p-6">
          <div className="text-sm font-extrabold text-[#FF5C93]">
            {en ? 'Step 2 · Save Best Values to Filament Preset' : '步骤 2 · 将最佳结果写回当前耗材预设'}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl bg-[#FFF5F8] p-4 text-xs">
              <div>
                <div className="font-bold text-[#4A3540]">
                  {en ? 'Best Nozzle Temp (°C)' : '最佳喷嘴温度 (°C)'}
                </div>
                <div className="text-[11px] text-[#8C6D7D]">
                  {en ? 'Persisted to active filament' : '写回并持久化保存'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={170}
                  max={300}
                  value={bestTemp}
                  onChange={(e) => setBestTemp(Number(e.target.value))}
                  className="kawaii-input w-16 px-2 py-1 text-center font-bold"
                />
                <button
                  onClick={handleApplyTemp}
                  className="kawaii-btn-primary flex items-center gap-1 px-3 py-1.5 font-bold cursor-pointer"
                >
                  <CheckCircle2 size={12} />
                  <span>{en ? 'Apply' : '写回'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[#EFFBF8] p-4 text-xs">
              <div>
                <div className="font-bold text-[#4A3540]">
                  {en ? 'Best Flow Ratio' : '最佳流量倍率'}
                </div>
                <div className="text-[11px] text-[#8C6D7D]">e.g. 0.96 / 0.98 / 1.00</div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step={0.01}
                  min={0.7}
                  max={1.3}
                  value={bestFlow}
                  onChange={(e) => setBestFlow(Number(e.target.value))}
                  className="kawaii-input w-16 px-2 py-1 text-center font-bold"
                />
                <button
                  onClick={handleApplyFlow}
                  className="kawaii-btn-mint flex items-center gap-1 px-3 py-1.5 font-bold cursor-pointer"
                >
                  <CheckCircle2 size={12} />
                  <span>{en ? 'Apply' : '写回'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
