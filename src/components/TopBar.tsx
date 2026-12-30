import React from 'react'
import {
  Home,
  Layers,
  Eye,
  Printer,
  FolderHeart,
  Sliders,
  Sparkles,
  Download,
  Square,
  CheckCircle2,
  AlertCircle,
  Save,
  Moon,
  Sun,
  Languages
} from 'lucide-react'
import type { TabId } from '../../electron/shared'
import { MESSAGES, type MessageKey } from '../i18n/translations'
import { useSlicerStore } from '../store/useSlicerStore'

const TABS: Array<{ id: TabId; labelKey: MessageKey; icon: React.ReactNode }> = [
  { id: 'home', labelKey: 'tab_home', icon: <Home size={15} /> },
  { id: 'prepare', labelKey: 'tab_prepare', icon: <Layers size={15} /> },
  { id: 'preview', labelKey: 'tab_preview', icon: <Eye size={15} /> },
  { id: 'device', labelKey: 'tab_device', icon: <Printer size={15} /> },
  { id: 'project', labelKey: 'tab_project', icon: <FolderHeart size={15} /> },
  { id: 'calibration', labelKey: 'tab_calibration', icon: <Sliders size={15} /> }
]

export const TopBar: React.FC = () => {
  const activeTab = useSlicerStore((s) => s.activeTab)
  const setActiveTab = useSlicerStore((s) => s.setActiveTab)
  const theme = useSlicerStore((s) => s.theme)
  const toggleTheme = useSlicerStore((s) => s.toggleTheme)
  const lang = useSlicerStore((s) => s.lang)
  const toggleLang = useSlicerStore((s) => s.toggleLang)
  const slicerEnv = useSlicerStore((s) => s.slicerEnv)
  const selectSlicerExe = useSlicerStore((s) => s.selectSlicerExe)
  const isSlicing = useSlicerStore((s) => s.isSlicing)
  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const startSlice = useSlicerStore((s) => s.startSlice)
  const cancelSlice = useSlicerStore((s) => s.cancelSlice)
  const exportGcode = useSlicerStore((s) => s.exportGcode)
  const saveProject = useSlicerStore((s) => s.saveProject)

  const t = MESSAGES[lang]
  const activePlate = plates.find((p) => p.id === activePlateId)
  const hasAnyModels = plates.some((p) => p.models.length > 0)
  const hasActiveModels = (activePlate?.models.length ?? 0) > 0
  const canExport = Boolean(activePlate?.sliceResult?.success)

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b-2 border-[#FFD6E5] bg-white/95 px-4 shadow-sm backdrop-blur">
      {/* Brand + 6 Tabs */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-full border border-[#FFC2D9] bg-gradient-to-r from-[#FFE3ED] to-[#FFF0F6] px-3.5 py-1.5">
          <span className="text-lg">🍡</span>
          <span className="text-sm font-extrabold tracking-tight text-[#FF4D8D]">
            PPPINKSlicer
          </span>
        </div>

        <nav className="flex items-center gap-1 rounded-full border border-[#FFDCE8] bg-[#FFF2F6] p-1">
          {TABS.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#FF7AA8] to-[#FF5C93] text-white shadow-sm'
                    : 'text-[#7A5969] hover:bg-white/80 hover:text-[#FF5C93]'
                }`}
              >
                {tab.icon}
                <span>{t[tab.labelKey]}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={toggleTheme}
          title={theme === 'light' ? '切换夜间模式' : '切换浅色模式'}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#FFD1E2] bg-white text-[#FF5C93] hover:bg-[#FFF0F5] cursor-pointer"
        >
          {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        </button>

        <button
          onClick={toggleLang}
          title="Switch Language / 切换语言"
          className="flex items-center gap-1 rounded-full border border-[#FFD1E2] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#7A5969] hover:bg-[#FFF0F5] cursor-pointer"
        >
          <Languages size={13} />
          <span>{lang === 'zh' ? 'EN' : '中'}</span>
        </button>

        <button
          onClick={saveProject}
          title={t.save}
          className="flex items-center gap-1 rounded-full border border-[#FFD1E2] bg-white px-2.5 py-1.5 text-xs font-bold text-[#7A5969] transition hover:bg-[#FFF0F5] hover:text-[#FF5C93] cursor-pointer"
        >
          <Save size={13} />
          <span>{t.save}</span>
        </button>

        <button
          onClick={selectSlicerExe}
          title={slicerEnv.executablePath || 'Select prusa-slicer-console.exe'}
          className={`flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
            slicerEnv.found
              ? 'border-[#B8EBE0] bg-[#EFFBF8] text-[#2F8F7B] hover:bg-[#E0F7F2]'
              : 'border-[#FFBDD4] bg-[#FFF0F5] text-[#D9467A] hover:bg-[#FFE0EB]'
          }`}
        >
          {slicerEnv.found ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
          <span>{slicerEnv.found ? `${t.engine_ready} ${slicerEnv.version}` : t.engine_missing}</span>
        </button>

        {isSlicing ? (
          <button
            onClick={cancelSlice}
            className="flex items-center gap-1.5 rounded-full bg-[#FFE08A] px-3.5 py-2 text-xs font-bold text-[#6E4F00] shadow-sm transition hover:brightness-95 cursor-pointer"
          >
            <Square size={12} fill="currentColor" />
            <span>{t.cancel_slice}</span>
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <button
              onClick={() => startSlice(false)}
              disabled={!slicerEnv.found || !hasActiveModels}
              className="kawaii-btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Sparkles size={13} />
              <span>{t.slice_plate}</span>
            </button>
            {plates.length > 1 && (
              <button
                onClick={() => startSlice(true)}
                disabled={!slicerEnv.found || !hasAnyModels}
                className="rounded-full border-2 border-[#FF8FB1] bg-[#FFF0F5] px-2.5 py-1.5 text-xs font-extrabold text-[#FF4D8D] transition hover:bg-[#FFE3ED] disabled:opacity-45 cursor-pointer"
              >
                {t.slice_all} ({plates.length})
              </button>
            )}
          </div>
        )}

        <button
          onClick={exportGcode}
          disabled={!canExport}
          className="kawaii-btn-mint flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <Download size={13} />
          <span>{t.export_gcode}</span>
        </button>
      </div>
    </header>
  )
}
