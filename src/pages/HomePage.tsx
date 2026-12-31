import React from 'react'
import { Sparkles, FolderOpen, Layers, FilePlus2, Clock, Settings2 } from 'lucide-react'
import { MESSAGES } from '../i18n/translations'
import { useSlicerStore } from '../store/useSlicerStore'
import { isPppinkProject3mf, loadModelFromPath } from '../viewer/modelLoader'

export const HomePage: React.FC = () => {
  const printers = useSlicerStore((s) => s.printers)
  const enabledPrinterIds = useSlicerStore((s) => s.enabledPrinterIds)
  const selectedPrinterId = useSlicerStore((s) => s.selectedPrinterId)
  const setSelectedPrinter = useSlicerStore((s) => s.setSelectedPrinter)
  const setPrinterManagerOpen = useSlicerStore((s) => s.setPrinterManagerOpen)
  const setActiveTab = useSlicerStore((s) => s.setActiveTab)
  const addModel = useSlicerStore((s) => s.addModel)
  const newProject = useSlicerStore((s) => s.newProject)
  const openProject = useSlicerStore((s) => s.openProject)
  const recentProjects = useSlicerStore((s) => s.recentProjects)
  const filaments = useSlicerStore((s) => s.filaments)
  const selectedFilamentId = useSlicerStore((s) => s.selectedFilamentId)
  const lang = useSlicerStore((s) => s.lang)
  const t = MESSAGES[lang]

  const activeFilament = filaments.find((f) => f.id === selectedFilamentId)

  const handleQuickSample = async () => {
    const samplePath = await window.pppink.createSampleModel()
    const model = await loadModelFromPath(samplePath, activeFilament?.color ?? '#FF8FB1')
    model.name = '🍡 测试方块.stl'
    addModel(model)
    setActiveTab('prepare')
  }

  const handleOpenModel = async () => {
    const paths = await window.pppink.openModelDialog()
    if (paths.length === 0) return
    for (const p of paths) {
      if (await isPppinkProject3mf(p)) {
        await openProject(p)
        return
      }
      const model = await loadModelFromPath(p, activeFilament?.color ?? '#FF8FB1')
      addModel(model)
    }
    setActiveTab('prepare')
  }

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-br from-[#FFF5F8] via-[#FFF9FB] to-[#FFEAF2] p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero */}
        <div className="kawaii-card flex flex-wrap items-center justify-between gap-6 bg-gradient-to-r from-[#FFF0F6] to-white p-7">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-[#4A3540]">
              {t.home_welcome} <span className="text-[#FF5C93]">PPPINKSlicer</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#7A5969]">{t.home_desc}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                onClick={newProject}
                className="kawaii-btn-primary flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold cursor-pointer"
              >
                <FilePlus2 size={15} />
                <span>{t.new_project}</span>
              </button>
              <button
                onClick={() => openProject()}
                className="flex items-center gap-1.5 rounded-full border-2 border-[#FFD1E2] bg-white px-4 py-2.5 text-xs font-bold text-[#FF5C93] hover:bg-[#FFF0F5] cursor-pointer"
              >
                <FolderOpen size={15} />
                <span>{t.open_project}</span>
              </button>
              <button
                onClick={handleOpenModel}
                className="flex items-center gap-1.5 rounded-full border-2 border-[#FFD1E2] bg-white px-4 py-2.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFF0F5] cursor-pointer"
              >
                <Layers size={15} />
                <span>{t.import_btn}</span>
              </button>
              <button
                onClick={handleQuickSample}
                className="kawaii-btn-mint flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold cursor-pointer"
              >
                <Sparkles size={15} />
                <span>{t.quick_sample}</span>
              </button>
            </div>
          </div>
          <div className="text-7xl animate-float">🧁</div>
        </div>

        {/* Recent Projects */}
        {recentProjects.length > 0 && (
          <div>
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-extrabold text-[#FF5C93]">
              <Clock size={15} />
              <span>{t.recent_projects}</span>
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {recentProjects.map((proj) => (
                <button
                  key={proj.filePath}
                  onClick={() => openProject(proj.filePath)}
                  className="kawaii-card p-4 text-left transition hover:-translate-y-0.5 cursor-pointer"
                >
                  <div className="truncate text-sm font-extrabold text-[#4A3540]">{proj.name}</div>
                  <div className="mt-1 text-[11px] text-[#8C6D7D]">
                    {proj.plateCount} 个打印盘 · {proj.modelCount} 个模型
                  </div>
                  <div className="mt-2 truncate text-[10px] text-[#B08FA0]">
                    {new Date(proj.savedAt).toLocaleString()}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Printer Picker Cards */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#FF5C93]">🖨️ {t.choose_printer}</h2>
            <button
              onClick={() => setPrinterManagerOpen(true)}
              className="flex items-center gap-1.5 rounded-full bg-[#FFE3ED] px-3.5 py-1.5 text-xs font-extrabold text-[#FF4D8D] hover:bg-[#FFD1E2] cursor-pointer"
            >
              <Settings2 size={13} />
              <span>
                {lang === 'en'
                  ? `All ${printers.length} Printers / Add Custom`
                  : `管理全部 ${printers.length} 款机型 / 添加自定义`}
              </span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {printers
              .filter((p) => p.isCustom || enabledPrinterIds.includes(p.id) || p.id === selectedPrinterId)
              .map((p) => {
                const active = p.id === selectedPrinterId
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      setSelectedPrinter(p.id)
                      setActiveTab('prepare')
                    }}
                    className={`kawaii-card p-4 text-left transition hover:-translate-y-0.5 cursor-pointer ${
                      active ? 'ring-2 ring-[#FF5C93] bg-[#FFF5F9]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#FFE3ED] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF4D8D]">
                        {p.brand}
                      </span>
                      <span className="text-[11px] font-bold text-[#2F8F7B]">{p.tag}</span>
                    </div>
                    <div className="mt-2 text-sm font-extrabold text-[#4A3540]">{p.name}</div>
                    <div className="mt-1 text-xs text-[#8C6D7D]">
                      {p.bedShape === 'circular'
                        ? `圆形 Ø${p.bedWidth}×${p.bedHeight} mm`
                        : `${p.bedWidth}×${p.bedDepth}×${p.bedHeight} mm`}{' '}
                      · {p.nozzleDiameter}mm
                    </div>
                  </button>
                )
              })}
          </div>
        </div>
      </div>
    </div>
  )
}
