import React from 'react'
import { Save, FolderOpen, Sparkles } from 'lucide-react'
import { useSlicerStore } from '../store/useSlicerStore'

export const ProjectPage: React.FC = () => {
  const projectName = useSlicerStore((s) => s.projectName)
  const setProjectName = useSlicerStore((s) => s.setProjectName)
  const projectPath = useSlicerStore((s) => s.projectPath)
  const plates = useSlicerStore((s) => s.plates)
  const saveProject = useSlicerStore((s) => s.saveProject)
  const openProject = useSlicerStore((s) => s.openProject)
  const startSlice = useSlicerStore((s) => s.startSlice)
  const selectPlate = useSlicerStore((s) => s.selectPlate)
  const setActiveTab = useSlicerStore((s) => s.setActiveTab)
  const lang = useSlicerStore((s) => s.lang)
  const en = lang === 'en'

  const totalModels = plates.reduce((sum, p) => sum + p.models.length, 0)
  const totalGrams = +plates
    .reduce((sum, p) => sum + (p.sliceResult?.stats?.filamentGrams ?? 0), 0)
    .toFixed(2)
  const totalCost = +plates
    .reduce((sum, p) => sum + (p.sliceResult?.stats?.estimatedCost ?? 0), 0)
    .toFixed(2)

  return (
    <div className="h-full overflow-y-auto bg-[#FFF5F8] p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="kawaii-card flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="min-w-[240px] flex-1">
            <label className="text-xs font-extrabold text-[#FF5C93]">
              📁 {en ? 'Project Name' : '项目名称'}
            </label>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="kawaii-input mt-1.5 w-full px-3.5 py-2 text-base font-extrabold"
            />
            {projectPath && (
              <div className="mt-1.5 truncate text-[11px] text-[#8C6D7D]">
                {en ? 'Path: ' : '路径：'}
                {projectPath}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={saveProject}
              className="kawaii-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Save size={14} />
              <span>{en ? 'Save (.3mf)' : '保存项目 (.3mf)'}</span>
            </button>
            <button
              onClick={() => openProject()}
              className="flex items-center gap-1.5 rounded-full border-2 border-[#FFD1E2] bg-white px-4 py-2 text-xs font-bold text-[#FF5C93] hover:bg-[#FFF0F5] cursor-pointer"
            >
              <FolderOpen size={14} />
              <span>{en ? 'Open Project' : '打开项目'}</span>
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4">
          <div className="kawaii-card p-4 text-center">
            <div className="text-xs text-[#8C6D7D]">
              {en ? 'Plates / Total Models' : '打印盘 / 模型总数'}
            </div>
            <div className="mt-1 text-xl font-black text-[#FF5C93]">
              {en
                ? `${plates.length} Plates · ${totalModels} Models`
                : `${plates.length} 盘 · ${totalModels} 个`}
            </div>
          </div>
          <div className="kawaii-card p-4 text-center">
            <div className="text-xs text-[#8C6D7D]">
              {en ? 'Total Sliced Filament' : '已切片总耗材'}
            </div>
            <div className="mt-1 text-xl font-black text-[#2F8F7B]">{totalGrams} g</div>
          </div>
          <div className="kawaii-card p-4 text-center">
            <div className="text-xs text-[#8C6D7D]">
              {en ? 'Estimated Total Cost' : '预估总材料费'}
            </div>
            <div className="mt-1 text-xl font-black text-[#8A5A00]">¥{totalCost}</div>
          </div>
        </div>

        {/* Per-Plate BOM Table */}
        <div className="kawaii-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#FFE3ED] px-5 py-3.5">
            <span className="text-sm font-extrabold text-[#FF5C93]">
              🧾 {en ? 'Per-Plate Bill of Materials' : '分盘用料清单'}
            </span>
            <button
              onClick={() => startSlice(true)}
              disabled={totalModels === 0}
              className="kawaii-btn-mint flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              <Sparkles size={13} />
              <span>{en ? 'Slice All Plates' : '全部切片统计'}</span>
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#8C6D7D]">
              <tr>
                <th className="px-5 py-2.5">{en ? 'Plate' : '打印盘'}</th>
                <th className="px-4 py-2.5">{en ? 'Models' : '模型数'}</th>
                <th className="px-4 py-2.5">{en ? 'Est. Time' : '预计时间'}</th>
                <th className="px-4 py-2.5">{en ? 'Filament' : '耗材用量'}</th>
                <th className="px-4 py-2.5">{en ? 'Cost' : '预估费用'}</th>
                <th className="px-4 py-2.5 text-right">{en ? 'Action' : '操作'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFEBF2]">
              {plates.map((plate) => {
                const stats = plate.sliceResult?.stats
                return (
                  <tr key={plate.id} className="hover:bg-[#FFF9FB]">
                    <td className="px-5 py-3 font-bold text-[#4A3540]">{plate.name}</td>
                    <td className="px-4 py-3">{plate.models.length}</td>
                    <td className="px-4 py-3">
                      {stats ? stats.estimatedTime : en ? 'Unsliced' : '未切片'}
                    </td>
                    <td className="px-4 py-3">{stats ? `${stats.filamentGrams} g` : '—'}</td>
                    <td className="px-4 py-3">{stats ? `¥${stats.estimatedCost}` : '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          selectPlate(plate.id)
                          setActiveTab(stats ? 'preview' : 'prepare')
                        }}
                        className="rounded-full bg-[#FFE3ED] px-3 py-1 text-[11px] font-bold text-[#FF4D8D] hover:bg-[#FFD1E2] cursor-pointer"
                      >
                        {stats ? (en ? 'Preview' : '看预览') : en ? 'Prepare' : '去准备'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
