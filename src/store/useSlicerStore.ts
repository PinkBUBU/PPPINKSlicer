import * as THREE from 'three'
import { create } from 'zustand'
import JSZip from 'jszip'
import type {
  BedPlateType,
  FilamentPreset,
  ObjectProcessOverrides,
  PlateModel,
  PrinterPreset,
  PrintPlate,
  ProcessSettings,
  ProjectFileData,
  RecentProject,
  SliceProgress,
  SlicerEnvInfo,
  TabId
} from '../../electron/shared'
import { arrangeModelsAcrossPlates } from '../utils/autoArrange'
import { getRotatedModelBounds } from '../utils/geometryBounds'
import { splitGeometryAtHeight } from '../utils/meshCut'
import { computeAutoOrient, splitConnectedComponents } from '../utils/meshOps'
import { buildPlate3mfBase64, buildProject3mfBase64 } from '../utils/threemf'
import {
  base64ToArrayBuffer,
  cloneCachedGeometry,
  getCachedGeometry,
  loadModelFromPath,
  parseStlBufferToGeometry,
  removeCachedGeometry,
  setCachedGeometry
} from '../viewer/modelLoader'

export type TransformMode = 'translate' | 'rotate' | 'scale'
export type MascotMood = 'idle' | 'slicing' | 'happy' | 'sad'
export type ThemeMode = 'light' | 'dark'
export type LangMode = 'zh' | 'en'

const RECENT_KEY = 'pppink_recent_projects_v1'
const SLICER_PATH_KEY = 'pppink_slicer_exe_v1'
const FILAMENT_OVERRIDES_KEY = 'pppink_filament_overrides_v1'
const ENABLED_PRINTERS_KEY = 'pppink_enabled_printers_v1'
const LAST_SELECTION_KEY = 'pppink_last_selection_v1'
const MACARON_COLORS = ['#FF8FB1', '#7DD3C0', '#FFE08A', '#C3B1E1', '#89CFF0', '#FFB085']
let sliceAbortRequested = false

const DEFAULT_ENABLED_PRINTERS = [
  'bambu_h2d',
  'bambu_p1s',
  'bambu_a1_mini',
  'prusa_core_one',
  'creality_k2_plus',
  'elegoo_centauri_carbon',
  'qidi_plus4',
  'anycubic_kobra_s1',
  'voron_24_300'
]

function loadEnabledPrinters(): string[] {
  try {
    const raw = localStorage.getItem(ENABLED_PRINTERS_KEY)
    const parsed = raw ? (JSON.parse(raw) as string[]) : null
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ENABLED_PRINTERS
  } catch {
    return DEFAULT_ENABLED_PRINTERS
  }
}

function loadLastSelection(): { printerId?: string; filamentId?: string; processId?: string; nozzle?: number } {
  try {
    const raw = localStorage.getItem(LAST_SELECTION_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveLastSelection(patch: { printerId?: string; filamentId?: string; processId?: string; nozzle?: number }): void {
  try {
    const next = { ...loadLastSelection(), ...patch }
    localStorage.setItem(LAST_SELECTION_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}

function loadFilamentOverrides(): Record<string, Partial<FilamentPreset>> {
  try {
    const raw = localStorage.getItem(FILAMENT_OVERRIDES_KEY)
    return raw ? (JSON.parse(raw) as Record<string, Partial<FilamentPreset>>) : {}
  } catch {
    return {}
  }
}

function saveFilamentOverrides(map: Record<string, Partial<FilamentPreset>>): void {
  try {
    localStorage.setItem(FILAMENT_OVERRIDES_KEY, JSON.stringify(map))
  } catch {
    // ignore
  }
}

function applyFilamentOverrides(list: FilamentPreset[]): FilamentPreset[] {
  const overrides = loadFilamentOverrides()
  return list.map((f) => (overrides[f.id] ? { ...f, ...overrides[f.id] } : f))
}

function loadRecentFromStorage(): RecentProject[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    return raw ? (JSON.parse(raw) as RecentProject[]) : []
  } catch {
    return []
  }
}

function saveRecentToStorage(list: RecentProject[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)))
  } catch {
    // ignore storage errors
  }
}

function getNextUniquePlateIndex(plates: PrintPlate[]): number {
  const used = new Set<number>()
  for (const p of plates) {
    const m = p.name.match(/(\d+)$/)
    if (m) used.add(parseInt(m[1], 10))
  }
  let idx = 1
  while (used.has(idx)) idx++
  return idx
}

function createInitialPlate(index = 1): PrintPlate {
  return {
    id: `plate_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 5)}`,
    name: `打印盘 ${index}`,
    bedPlate: 'textured_pei',
    locked: false,
    models: [],
    sliceResult: null
  }
}

interface SlicerState {
  activeTab: TabId
  theme: ThemeMode
  lang: LangMode
  measureMode: boolean
  projectName: string
  projectPath: string | null
  recentProjects: RecentProject[]

  slicerEnv: SlicerEnvInfo
  printers: PrinterPreset[]
  filaments: FilamentPreset[]
  processes: ProcessSettings[]

  selectedPrinterId: string
  selectedNozzle: number
  enabledPrinterIds: string[]
  printerManagerOpen: boolean
  selectedFilamentId: string
  selectedProcessId: string
  process: ProcessSettings | null

  plates: PrintPlate[]
  activePlateId: string
  selectedModelId: string | null
  transformMode: TransformMode
  undoStack: Array<{ plateId: string; modelId: string; prev: Partial<PlateModel> }>

  isSlicing: boolean
  sliceProgress: SliceProgress | null
  mascotMood: MascotMood
  mascotMessage: string

  // Actions
  setActiveTab: (tab: TabId) => void
  toggleTheme: () => void
  toggleLang: () => void
  toggleMeasureMode: () => void
  initApp: () => Promise<void>
  selectSlicerExe: () => Promise<void>
  setSelectedPrinter: (id: string) => void
  setSelectedNozzle: (mm: number) => void
  toggleEnabledPrinter: (id: string) => void
  setPrinterManagerOpen: (open: boolean) => void
  saveCustomPrinter: (printer: PrinterPreset) => Promise<void>
  deleteCustomPrinter: (id: string) => Promise<void>
  importCustomPrinter: () => Promise<void>
  exportCustomPrinter: (printer: PrinterPreset) => Promise<void>
  setBedPlate: (plateType: BedPlateType) => void
  setSelectedFilament: (id: string) => void
  updateSelectedFilament: (patch: Partial<FilamentPreset>) => void
  saveCustomFilament: (filament: FilamentPreset) => Promise<void>
  deleteCustomFilament: (id: string) => Promise<void>
  setSelectedProcess: (id: string) => void
  saveCustomProcess: (name: string) => Promise<void>
  deleteCustomProcess: (id: string) => Promise<void>
  updateProcessField: <K extends keyof ProcessSettings>(key: K, value: ProcessSettings[K]) => void
  resetProcessField: <K extends keyof ProcessSettings>(key: K) => void
  updateModelOverrides: (modelId: string, patch: ObjectProcessOverrides | undefined) => void
  cutModelAtHeight: (modelId: string, cutHeightMm: number, keep: 'both' | 'lower' | 'upper') => void
  splitModelIntoObjects: (modelId: string) => void
  autoOrientModel: (modelId: string) => void

  // Multi-plate actions
  addPlate: () => void
  removePlate: (plateId: string) => void
  selectPlate: (plateId: string) => void
  renamePlate: (plateId: string, name: string) => void
  togglePlateLock: (plateId: string) => void
  setPlateBeforeLayerGcode: (gcode?: string, tag?: string) => void
  clearPlateCalibrationGcode: (plateId?: string) => void
  moveModelToPlate: (modelId: string, targetPlateId: string) => void
  autoArrangePlates: (allPlates?: boolean) => void

  // Model actions (operate on active plate)
  addModel: (model: PlateModel) => void
  pushUndoSnapshot: (id: string) => void
  updateModel: (id: string, patch: Partial<PlateModel>, recordUndo?: boolean) => void
  undoTransform: () => void
  removeModel: (id: string) => void
  duplicateModel: (id: string) => void
  selectModel: (id: string | null) => void
  setTransformMode: (mode: TransformMode) => void
  clearActivePlate: () => void

  // Slicing & export
  startSlice: (allPlates?: boolean) => Promise<void>
  cancelSlice: () => Promise<void>
  exportGcode: () => Promise<void>

  // Project save/load
  setProjectName: (name: string) => void
  saveProject: () => Promise<void>
  openProject: (directPath?: string) => Promise<void>
  newProject: () => void

  setMascot: (mood: MascotMood, message: string) => void
}

const firstPlate = createInitialPlate(1)

export const useSlicerStore = create<SlicerState>((set, get) => ({
  activeTab: 'prepare',
  theme: (localStorage.getItem('pppink_theme') as ThemeMode) || 'light',
  lang: (localStorage.getItem('pppink_lang') as LangMode) || 'zh',
  measureMode: false,
  projectName: '未命名项目',
  projectPath: null,
  recentProjects: loadRecentFromStorage(),

  slicerEnv: { executablePath: '', version: '', found: false },
  printers: [],
  filaments: [],
  processes: [],

  selectedPrinterId: loadLastSelection().printerId || 'bambu_p1s',
  selectedNozzle: loadLastSelection().nozzle || 0.4,
  enabledPrinterIds: loadEnabledPrinters(),
  printerManagerOpen: false,
  selectedFilamentId: loadLastSelection().filamentId || 'pla_sakura',
  selectedProcessId: loadLastSelection().processId || '0.20_standard',
  process: null,

  plates: [firstPlate],
  activePlateId: firstPlate.id,
  selectedModelId: null,
  transformMode: 'translate',
  undoStack: [],

  isSlicing: false,
  sliceProgress: null,
  mascotMood: 'idle',
  mascotMessage: '嗨～拖入模型到打印盘，让我帮你切片吧 🍡',

  setActiveTab: (tab) => set({ activeTab: tab }),

  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light'
    localStorage.setItem('pppink_theme', next)
    document.documentElement.setAttribute('data-theme', next)
    set({
      theme: next,
      mascotMessage: next === 'dark' ? '已开启夜间护眼模式 🌙' : '已切换回奶油樱花模式 ☀️'
    })
  },

  toggleLang: () => {
    const next: LangMode = get().lang === 'zh' ? 'en' : 'zh'
    localStorage.setItem('pppink_lang', next)
    set({
      lang: next,
      mascotMessage: next === 'en' ? 'Switched to English UI! 🌸' : '已切换为中文界面啦 🌸'
    })
  },

  toggleMeasureMode: () => {
    const next = !get().measureMode
    set({
      measureMode: next,
      mascotMessage: next
        ? '测量模式已开启：在 3D 视图点击两点即可测距 📏'
        : '已退出测量模式～'
    })
  },

  initApp: async () => {
    const savedExe = localStorage.getItem(SLICER_PATH_KEY) || undefined
    const [env, presets] = await Promise.all([
      window.pppink.detectSlicer(savedExe),
      window.pppink.getPresets()
    ])
    const defaultProcess =
      presets.processes.find((p) => p.id === get().selectedProcessId) ??
      presets.processes.find((p) => p.id === '0.20_standard') ??
      presets.processes[0] ??
      null
    const mergedFilaments = applyFilamentOverrides(presets.filaments)
    const validPrinterId = presets.printers.some((p) => p.id === get().selectedPrinterId)
      ? get().selectedPrinterId
      : (presets.printers[0]?.id ?? 'bambu_p1s')
    const validFilamentId = mergedFilaments.some((f) => f.id === get().selectedFilamentId)
      ? get().selectedFilamentId
      : (mergedFilaments[0]?.id ?? 'pla_sakura')

    set({
      slicerEnv: env,
      printers: presets.printers,
      filaments: mergedFilaments,
      processes: presets.processes,
      selectedPrinterId: validPrinterId,
      selectedFilamentId: validFilamentId,
      process: defaultProcess ? { ...defaultProcess } : null,
      mascotMood: env.found ? 'idle' : 'sad',
      mascotMessage: env.found
        ? `PrusaSlicer ${env.version} 已就绪！支持 ${presets.printers.length} 款主流与自定义机型 🌸`
        : '还没找到 PrusaSlicer，点右上角指定一下路径吧～'
    })
  },

  selectSlicerExe: async () => {
    const env = await window.pppink.selectSlicerExe()
    if (env) {
      if (env.found && env.executablePath) {
        localStorage.setItem(SLICER_PATH_KEY, env.executablePath)
      }
      set({
        slicerEnv: env,
        mascotMood: env.found ? 'happy' : 'sad',
        mascotMessage: env.found
          ? `找到啦！PrusaSlicer ${env.version} 准备完毕 ✨`
          : '这个文件好像不是 prusa-slicer-console.exe 哦'
      })
    }
  },

  setSelectedPrinter: (id) => {
    const printer = get().printers.find((p) => p.id === id)
    const nextNozzle = printer?.nozzleDiameter ?? 0.4
    saveLastSelection({ printerId: id, nozzle: nextNozzle })
    set((state) => {
      const enabled = state.enabledPrinterIds.includes(id)
        ? state.enabledPrinterIds
        : [...state.enabledPrinterIds, id]
      localStorage.setItem(ENABLED_PRINTERS_KEY, JSON.stringify(enabled))
      return {
        selectedPrinterId: id,
        selectedNozzle: nextNozzle,
        enabledPrinterIds: enabled,
        plates: state.plates.map((p) => ({ ...p, sliceResult: null })),
        mascotMood: 'idle',
        mascotMessage: printer
          ? `已切换到 ${printer.name}（${printer.bedShape === 'circular' ? `Ø${printer.bedWidth}mm` : `${printer.bedWidth}×${printer.bedDepth}mm`}）🎀`
          : state.mascotMessage
      }
    })
  },

  setSelectedNozzle: (mm) => {
    saveLastSelection({ nozzle: mm })
    set((state) => ({
      selectedNozzle: mm,
      plates: state.plates.map((p) => ({ ...p, sliceResult: null }))
    }))
  },

  toggleEnabledPrinter: (id) => {
    set((state) => {
      const exists = state.enabledPrinterIds.includes(id)
      if (exists && state.enabledPrinterIds.length <= 1) return state
      const next = exists
        ? state.enabledPrinterIds.filter((x) => x !== id)
        : [...state.enabledPrinterIds, id]
      localStorage.setItem(ENABLED_PRINTERS_KEY, JSON.stringify(next))
      return { enabledPrinterIds: next }
    })
  },

  setPrinterManagerOpen: (printerManagerOpen) => set({ printerManagerOpen }),

  saveCustomPrinter: async (printer) => {
    const updatedList = await window.pppink.saveCustomPrinter(printer)
    set((state) => {
      const enabled = state.enabledPrinterIds.includes(printer.id)
        ? state.enabledPrinterIds
        : [...state.enabledPrinterIds, printer.id]
      localStorage.setItem(ENABLED_PRINTERS_KEY, JSON.stringify(enabled))
      saveLastSelection({ printerId: printer.id, nozzle: printer.nozzleDiameter })
      return {
        printers: updatedList,
        enabledPrinterIds: enabled,
        selectedPrinterId: printer.id,
        selectedNozzle: printer.nozzleDiameter,
        plates: state.plates.map((p) => ({ ...p, sliceResult: null })),
        mascotMood: 'happy',
        mascotMessage: `自定义打印机「${printer.name}」已保存并切换 ✨`
      }
    })
  },

  deleteCustomPrinter: async (id) => {
    const updatedList = await window.pppink.deleteCustomPrinter(id)
    set((state) => {
      const nextSelected =
        state.selectedPrinterId === id ? (updatedList[0]?.id ?? 'bambu_p1s') : state.selectedPrinterId
      const nextEnabled = state.enabledPrinterIds.filter((x) => x !== id)
      localStorage.setItem(ENABLED_PRINTERS_KEY, JSON.stringify(nextEnabled))
      return {
        printers: updatedList,
        enabledPrinterIds: nextEnabled.length > 0 ? nextEnabled : DEFAULT_ENABLED_PRINTERS,
        selectedPrinterId: nextSelected,
        mascotMessage: '已删除该自定义打印机'
      }
    })
  },

  importCustomPrinter: async () => {
    try {
      const res = await window.pppink.importCustomPrinter()
      if (!res) return
      set((state) => {
        const enabled = state.enabledPrinterIds.includes(res.imported.id)
          ? state.enabledPrinterIds
          : [...state.enabledPrinterIds, res.imported.id]
        localStorage.setItem(ENABLED_PRINTERS_KEY, JSON.stringify(enabled))
        saveLastSelection({ printerId: res.imported.id, nozzle: res.imported.nozzleDiameter })
        return {
          printers: res.printers,
          enabledPrinterIds: enabled,
          selectedPrinterId: res.imported.id,
          selectedNozzle: res.imported.nozzleDiameter,
          plates: state.plates.map((p) => ({ ...p, sliceResult: null })),
          mascotMood: 'happy',
          mascotMessage: `已成功导入自定义打印机「${res.imported.name}」🎉`
        }
      })
    } catch (err) {
      set({
        mascotMood: 'sad',
        mascotMessage: `导入打印机失败：${(err as Error).message}`
      })
    }
  },

  exportCustomPrinter: async (printer) => {
    const saved = await window.pppink.exportCustomPrinter(printer)
    if (saved) {
      set({ mascotMood: 'happy', mascotMessage: `打印机配置已导出，可以分享给社区啦 🎁` })
    }
  },

  setBedPlate: (bedPlate) => {
    set((state) => ({
      plates: state.plates.map((p) =>
        p.id === state.activePlateId ? { ...p, bedPlate, sliceResult: null } : p
      )
    }))
  },

  setSelectedFilament: (id) => {
    saveLastSelection({ filamentId: id })
    const fil = get().filaments.find((f) => f.id === id)
    set((state) => ({
      selectedFilamentId: id,
      plates: state.plates.map((plate) =>
        plate.id !== state.activePlateId
          ? { ...plate, sliceResult: null }
          : {
              ...plate,
              sliceResult: null,
              models: plate.models.map((m) =>
                m.id === state.selectedModelId && fil ? { ...m, color: fil.color } : m
              )
            }
      )
    }))
  },

  updateSelectedFilament: (patch) => {
    const id = get().selectedFilamentId
    const current = get().filaments.find((f) => f.id === id)
    const overrides = loadFilamentOverrides()
    overrides[id] = { ...(overrides[id] ?? {}), ...patch }
    saveFilamentOverrides(overrides)
    if (current?.isCustom) {
      void window.pppink.saveCustomFilament({ ...current, ...patch })
    }
    set((state) => ({
      filaments: state.filaments.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      plates: state.plates.map((p) => ({ ...p, sliceResult: null }))
    }))
  },

  saveCustomFilament: async (filament) => {
    const overrides = loadFilamentOverrides()
    if (overrides[filament.id]) {
      delete overrides[filament.id]
      saveFilamentOverrides(overrides)
    }
    const list = await window.pppink.saveCustomFilament(filament)
    saveLastSelection({ filamentId: filament.id })
    set((state) => ({
      filaments: applyFilamentOverrides(list),
      selectedFilamentId: filament.id,
      plates: state.plates.map((p) => ({ ...p, sliceResult: null })),
      mascotMood: 'happy',
      mascotMessage: `自定义耗材「${filament.name}」已保存啦 🧵`
    }))
  },

  deleteCustomFilament: async (id) => {
    const overrides = loadFilamentOverrides()
    if (overrides[id]) {
      delete overrides[id]
      saveFilamentOverrides(overrides)
    }
    const list = await window.pppink.deleteCustomFilament(id)
    const merged = applyFilamentOverrides(list)
    set((state) => ({
      filaments: merged,
      selectedFilamentId:
        state.selectedFilamentId === id ? (merged[0]?.id ?? 'pla_sakura') : state.selectedFilamentId,
      plates: state.plates.map((p) => ({ ...p, sliceResult: null })),
      mascotMessage: '已删除该自定义耗材预设'
    }))
  },

  setSelectedProcess: (id) => {
    const base = get().processes.find((p) => p.id === id)
    if (base) {
      saveLastSelection({ processId: id })
      set((state) => ({
        selectedProcessId: id,
        process: { ...base },
        plates: state.plates.map((p) => ({ ...p, sliceResult: null }))
      }))
    }
  },

  saveCustomProcess: async (name) => {
    const current = get().process
    if (!current) return
    const custom: ProcessSettings = {
      ...current,
      id: `custom_proc_${Date.now()}`,
      name: name.trim() || '我的自定义工艺',
      isCustom: true
    }
    const list = await window.pppink.saveCustomProcess(custom)
    saveLastSelection({ processId: custom.id })
    set({
      processes: list,
      selectedProcessId: custom.id,
      process: { ...custom },
      mascotMood: 'happy',
      mascotMessage: `工艺预设「${custom.name}」已保存 💾`
    })
  },

  deleteCustomProcess: async (id) => {
    const list = await window.pppink.deleteCustomProcess(id)
    const fallback = list.find((p) => p.id === '0.20_standard') ?? list[0] ?? null
    set((state) => ({
      processes: list,
      selectedProcessId: state.selectedProcessId === id ? (fallback?.id ?? '') : state.selectedProcessId,
      process: state.selectedProcessId === id && fallback ? { ...fallback } : state.process,
      mascotMessage: '已删除该自定义工艺预设'
    }))
  },

  updateModelOverrides: (modelId, patch) => {
    set((state) => ({
      plates: state.plates.map((p) =>
        p.id === state.activePlateId
          ? {
              ...p,
              sliceResult: null,
              models: p.models.map((m) =>
                m.id === modelId
                  ? { ...m, overrides: patch ? { ...(m.overrides ?? {}), ...patch } : undefined }
                  : m
              )
            }
          : p
      )
    }))
  },

  cutModelAtHeight: (modelId, cutHeightMm, keep) => {
    const state = get()
    const active = state.plates.find((p) => p.id === state.activePlateId)
    const target = active?.models.find((m) => m.id === modelId)
    if (!target) return
    const geo = getCachedGeometry(modelId)
    if (!geo) return

    // Bake current rotation & scale before cutting so horizontal Z-cut is 100% WYSIWYG even after Auto-Orient!
    const hasRot =
      Math.abs(target.rotation[0]) > 0.01 ||
      Math.abs(target.rotation[1]) > 0.01 ||
      Math.abs(target.rotation[2]) > 0.01
    let workingGeo = geo
    let workingCutY = cutHeightMm / Math.max(0.05, target.scale[1])
    let resetTransform = false

    if (hasRot) {
      workingGeo = geo.clone()
      const euler = new THREE.Euler(
        THREE.MathUtils.degToRad(target.rotation[0]),
        THREE.MathUtils.degToRad(target.rotation[2]),
        THREE.MathUtils.degToRad(target.rotation[1]),
        'XYZ'
      )
      const mat = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0, 0),
        new THREE.Quaternion().setFromEuler(euler),
        new THREE.Vector3(target.scale[0], target.scale[1], target.scale[2])
      )
      workingGeo.applyMatrix4(mat)
      workingGeo.computeBoundingBox()
      if (workingGeo.boundingBox) {
        const c = new THREE.Vector3()
        workingGeo.boundingBox.getCenter(c)
        workingGeo.translate(-c.x, -workingGeo.boundingBox.min.y, -c.z)
      }
      workingCutY = cutHeightMm
      resetTransform = true
    }

    const res = splitGeometryAtHeight(workingGeo, workingCutY)
    if (workingGeo !== geo) workingGeo.dispose()

    const nextModels: PlateModel[] = []
    const baseName = target.name.replace(/\.[^.]+$/, '')

    if ((keep === 'both' || keep === 'lower') && res.lower) {
      const lowerId = `${target.id}_low_${Date.now()}`
      setCachedGeometry(lowerId, res.lower)
      nextModels.push({
        ...target,
        id: lowerId,
        name: `${baseName}_下.stl`,
        size: res.lowerSize,
        rotation: resetTransform ? [0, 0, 0] : target.rotation,
        scale: resetTransform ? [1, 1, 1] : target.scale,
        position: [target.position[0], target.position[1], 0]
      })
    } else if (res.lower) {
      res.lower.dispose()
    }

    if ((keep === 'both' || keep === 'upper') && res.upper) {
      const upperId = `${target.id}_up_${Date.now()}`
      setCachedGeometry(upperId, res.upper)
      const shiftX =
        keep === 'both'
          ? Math.max(30, (resetTransform ? res.upperSize[0] : target.size[0] * target.scale[0]) + 12)
          : 0
      nextModels.push({
        ...target,
        id: upperId,
        name: `${baseName}_上.stl`,
        size: res.upperSize,
        rotation: resetTransform ? [0, 0, 0] : target.rotation,
        scale: resetTransform ? [1, 1, 1] : target.scale,
        color: keep === 'both' ? '#7DD3C0' : target.color,
        position: [target.position[0] + shiftX, target.position[1], 0]
      })
    } else if (res.upper) {
      res.upper.dispose()
    }

    if (nextModels.length === 0) {
      set({ mascotMood: 'sad', mascotMessage: '切割高度超出模型范围，未切出有效部分哦～' })
      return
    }

    removeCachedGeometry(modelId)
    set((s) => ({
      undoStack: s.undoStack.filter((u) => u.modelId !== modelId),
      plates: s.plates.map((p) =>
        p.id === s.activePlateId
          ? {
              ...p,
              sliceResult: null,
              models: [...p.models.filter((m) => m.id !== modelId), ...nextModels]
            }
          : p
      ),
      selectedModelId: nextModels[0].id,
      mascotMood: 'happy',
      mascotMessage:
        nextModels.length === 2
          ? `已在 Z=${cutHeightMm.toFixed(1)}mm 处一分为二啦 ✂️`
          : `切割完成！已保留选中部分 ✂️`
    }))
  },

  splitModelIntoObjects: (modelId) => {
    const state = get()
    const active = state.plates.find((p) => p.id === state.activePlateId)
    const target = active?.models.find((m) => m.id === modelId)
    if (!target) return
    const geo = getCachedGeometry(modelId)
    if (!geo) return

    const hasRot =
      Math.abs(target.rotation[0]) > 0.01 ||
      Math.abs(target.rotation[1]) > 0.01 ||
      Math.abs(target.rotation[2]) > 0.01
    let workingGeo = geo
    if (hasRot) {
      workingGeo = geo.clone()
      const euler = new THREE.Euler(
        THREE.MathUtils.degToRad(target.rotation[0]),
        THREE.MathUtils.degToRad(target.rotation[2]),
        THREE.MathUtils.degToRad(target.rotation[1]),
        'XYZ'
      )
      const mat = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0, 0),
        new THREE.Quaternion().setFromEuler(euler),
        new THREE.Vector3(target.scale[0], target.scale[1], target.scale[2])
      )
      workingGeo.applyMatrix4(mat)
      workingGeo.computeBoundingBox()
      if (workingGeo.boundingBox) {
        const c = new THREE.Vector3()
        workingGeo.boundingBox.getCenter(c)
        workingGeo.translate(-c.x, -workingGeo.boundingBox.min.y, -c.z)
      }
    }

    const parts = splitConnectedComponents(workingGeo)
    if (workingGeo !== geo) workingGeo.dispose()

    if (parts.length <= 1) {
      parts.forEach((p) => p.geometry.dispose())
      set({
        mascotMood: 'idle',
        mascotMessage:
          state.lang === 'en'
            ? 'This model is already a single connected shell 🧩'
            : '这个模型已经是单一连通体，无需拆分哦 🧩'
      })
      return
    }

    const palette = ['#FF8FB1', '#7DD3C0', '#B8A4FF', '#FFC078', '#74C0FC', '#FFA8A8']
    const baseName = target.name.replace(/\.[^.]+$/, '')
    const now = Date.now()
    const nextModels: PlateModel[] = parts.map((part, idx) => {
      const partId = `${target.id}_part_${idx + 1}_${now}`
      setCachedGeometry(partId, part.geometry)
      return {
        ...target,
        id: partId,
        name: `${baseName}_${idx + 1}.stl`,
        size: part.size,
        rotation: hasRot ? [0, 0, 0] : target.rotation,
        scale: hasRot ? [1, 1, 1] : target.scale,
        color: palette[idx % palette.length],
        position: [
          +(target.position[0] + part.offsetBedXY[0] * (hasRot ? 1 : target.scale[0])).toFixed(2),
          +(target.position[1] + part.offsetBedXY[1] * (hasRot ? 1 : target.scale[2])).toFixed(2),
          0
        ]
      }
    })

    removeCachedGeometry(modelId)
    set((s) => ({
      undoStack: s.undoStack.filter((u) => u.modelId !== modelId),
      plates: s.plates.map((p) =>
        p.id === s.activePlateId
          ? {
              ...p,
              sliceResult: null,
              models: [...p.models.filter((m) => m.id !== modelId), ...nextModels]
            }
          : p
      ),
      selectedModelId: nextModels[0].id,
      mascotMood: 'happy',
      mascotMessage:
        s.lang === 'en'
          ? `Split into ${nextModels.length} independent objects 🧩`
          : `已成功拆分为 ${nextModels.length} 个独立对象啦 🧩`
    }))
  },

  autoOrientModel: (modelId) => {
    const state = get()
    const active = state.plates.find((p) => p.id === state.activePlateId)
    const target = active?.models.find((m) => m.id === modelId)
    if (!target) return
    const geo = getCachedGeometry(modelId)
    if (!geo) return

    const [sx, sy, sz] = target.scale
    const nonUniformScale = Math.abs(sx - sy) > 0.001 || Math.abs(sy - sz) > 0.001
    let evalGeo = geo
    if (nonUniformScale) {
      evalGeo = geo.clone()
      evalGeo.scale(sx, sy, sz)
    }
    const res = computeAutoOrient(evalGeo)
    if (evalGeo !== geo) evalGeo.dispose()

    state.updateModel(
      modelId,
      {
        rotation: res.rotation,
        position: [target.position[0], target.position[1], 0]
      },
      true
    )
    set({
      mascotMood: 'happy',
      mascotMessage:
        state.lang === 'en'
          ? `Auto-oriented for minimal overhangs (${res.overhangArea} mm² overhang, ${res.bedContactArea} mm² bed contact) 🧭`
          : `已自动调整至最少悬垂朝向（悬垂 ${res.overhangArea} mm²，贴床 ${res.bedContactArea} mm²）🧭`
    })
  },

  updateProcessField: (key, value) => {
    set((state) => {
      if (!state.process) return state
      return {
        process: { ...state.process, [key]: value },
        plates: state.plates.map((p) => ({ ...p, sliceResult: null }))
      }
    })
  },

  resetProcessField: (key) => {
    const { processes, selectedProcessId, process } = get()
    const base = processes.find((p) => p.id === selectedProcessId)
    if (base && process) {
      set((state) => ({
        process: { ...process, [key]: base[key] },
        plates: state.plates.map((p) => ({ ...p, sliceResult: null }))
      }))
    }
  },

  // Multi-plate management
  addPlate: () => {
    const nextIdx = getNextUniquePlateIndex(get().plates)
    const newPlate = createInitialPlate(nextIdx)
    set((state) => ({
      plates: [...state.plates, newPlate],
      activePlateId: newPlate.id,
      selectedModelId: null,
      mascotMood: 'happy',
      mascotMessage: `已新增「${newPlate.name}」啦 🍰`
    }))
  },

  removePlate: (plateId) => {
    const state = get()
    if (state.plates.length <= 1) return
    const target = state.plates.find((p) => p.id === plateId)
    target?.models.forEach((m) => removeCachedGeometry(m.id))
    const remaining = state.plates.filter((p) => p.id !== plateId)
    set({
      undoStack: state.undoStack.filter((u) => u.plateId !== plateId),
      plates: remaining,
      activePlateId: state.activePlateId === plateId ? remaining[0].id : state.activePlateId,
      selectedModelId: null
    })
  },

  selectPlate: (plateId) => {
    set({ activePlateId: plateId, selectedModelId: null })
  },

  renamePlate: (plateId, name) => {
    set((state) => ({
      plates: state.plates.map((p) => (p.id === plateId ? { ...p, name } : p))
    }))
  },

  togglePlateLock: (plateId) => {
    set((state) => ({
      plates: state.plates.map((p) => (p.id === plateId ? { ...p, locked: !p.locked } : p))
    }))
  },

  setPlateBeforeLayerGcode: (gcode, tag) => {
    set((state) => ({
      plates: state.plates.map((p) =>
        p.id === state.activePlateId
          ? { ...p, customBeforeLayerGcode: gcode, calibrationTag: tag, sliceResult: null }
          : p
      )
    }))
  },

  clearPlateCalibrationGcode: (plateId) => {
    const targetId = plateId ?? get().activePlateId
    set((state) => ({
      plates: state.plates.map((p) =>
        p.id === targetId
          ? {
              ...p,
              customBeforeLayerGcode: undefined,
              calibrationTag: undefined,
              sliceResult: null
            }
          : p
      ),
      mascotMessage: '已清除该打印盘上的校准分层脚本 ✨'
    }))
  },

  moveModelToPlate: (modelId, targetPlateId) => {
    set((state) => {
      let moved: PlateModel | null = null
      const without = state.plates.map((plate) => {
        const found = plate.models.find((m) => m.id === modelId)
        if (found) moved = { ...found, position: [0, 0, 0] }
        return {
          ...plate,
          models: plate.models.filter((m) => m.id !== modelId),
          sliceResult: found ? null : plate.sliceResult
        }
      })
      if (!moved) return state
      return {
        plates: without.map((plate) =>
          plate.id === targetPlateId
            ? { ...plate, models: [...plate.models, moved!], sliceResult: null }
            : plate
        ),
        activePlateId: targetPlateId,
        selectedModelId: modelId
      }
    })
  },

  autoArrangePlates: (allPlates = false) => {
    const state = get()
    const printer = state.printers.find((p) => p.id === state.selectedPrinterId)
    if (!printer) return

    // For circular Delta beds, constrain packing to the inscribed safe square (diameter / sqrt(2)) so corners stay inside the circle!
    const packW =
      printer.bedShape === 'circular'
        ? Math.floor(printer.bedWidth / Math.SQRT2)
        : printer.bedWidth
    const packD =
      printer.bedShape === 'circular'
        ? Math.floor(printer.bedDepth / Math.SQRT2)
        : printer.bedDepth

    if (!allPlates) {
      const active = state.plates.find((p) => p.id === state.activePlateId)
      if (!active || active.locked || active.models.length === 0) return
      const { plates: packed } = arrangeModelsAcrossPlates(active.models, packW, packD)
      if (packed.length === 0) return

      const runningPlates = [...state.plates]
      const extraPlates: PrintPlate[] = []
      for (const group of packed.slice(1)) {
        const nextIdx = getNextUniquePlateIndex(runningPlates)
        const np: PrintPlate = {
          ...createInitialPlate(nextIdx),
          bedPlate: active.bedPlate,
          models: group
        }
        runningPlates.push(np)
        extraPlates.push(np)
      }

      set({
        plates: [
          ...state.plates.map((p) =>
            p.id === active.id ? { ...p, models: packed[0], sliceResult: null } : p
          ),
          ...extraPlates
        ],
        mascotMood: 'happy',
        mascotMessage:
          extraPlates.length > 0
            ? `已自动摆放，多出来的模型帮你放进 ${extraPlates.length} 个新打印盘啦 ✨`
            : '当前打印盘已经整齐排好啦 ✨'
      })
      return
    }

    // Arrange all unlocked plates together
    const lockedPlates = state.plates.filter((p) => p.locked)
    const unlockedModels = state.plates.filter((p) => !p.locked).flatMap((p) => p.models)
    if (unlockedModels.length === 0) return

    const { plates: packed } = arrangeModelsAcrossPlates(unlockedModels, packW, packD)
    const runningPlates = [...lockedPlates]
    const newUnlocked: PrintPlate[] = []
    for (const group of packed) {
      const nextIdx = getNextUniquePlateIndex(runningPlates)
      const np: PrintPlate = { ...createInitialPlate(nextIdx), models: group }
      runningPlates.push(np)
      newUnlocked.push(np)
    }
    const nextPlates = [...lockedPlates, ...newUnlocked]
    set({
      plates: nextPlates,
      activePlateId: nextPlates[0].id,
      mascotMood: 'happy',
      mascotMessage: `全部模型已自动排好，共 ${nextPlates.length} 个打印盘 🎀`
    })
  },

  addModel: (model) => {
    set((state) => ({
      plates: state.plates.map((p) =>
        p.id === state.activePlateId
          ? { ...p, models: [...p.models, model], sliceResult: null }
          : p
      ),
      selectedModelId: model.id,
      mascotMood: 'happy',
      mascotMessage: `已放入「${model.name}」啦～点右上角就可以切片哦 🍓`
    }))
  },

  pushUndoSnapshot: (id) => {
    set((state) => {
      const active = state.plates.find((p) => p.id === state.activePlateId)
      const orig = active?.models.find((m) => m.id === id)
      if (!orig) return state
      return {
        undoStack: [
          ...state.undoStack.slice(-19),
          {
            plateId: state.activePlateId,
            modelId: id,
            prev: {
              position: [...orig.position] as [number, number, number],
              rotation: [...orig.rotation] as [number, number, number],
              scale: [...orig.scale] as [number, number, number]
            }
          }
        ]
      }
    })
  },

  updateModel: (id, patch, recordUndo = false) => {
    set((state) => {
      let nextUndo = state.undoStack
      if (recordUndo) {
        const active = state.plates.find((p) => p.id === state.activePlateId)
        const orig = active?.models.find((m) => m.id === id)
        if (orig) {
          nextUndo = [
            ...state.undoStack.slice(-19),
            {
              plateId: state.activePlateId,
              modelId: id,
              prev: {
                position: [...orig.position] as [number, number, number],
                rotation: [...orig.rotation] as [number, number, number],
                scale: [...orig.scale] as [number, number, number]
              }
            }
          ]
        }
      }
      return {
        undoStack: nextUndo,
        plates: state.plates.map((p) =>
          p.id === state.activePlateId
            ? {
                ...p,
                sliceResult: null,
                models: p.models.map((m) => (m.id === id ? { ...m, ...patch } : m))
              }
            : p
        )
      }
    })
  },

  undoTransform: () => {
    const state = get()
    const validStack = state.undoStack.filter((u) =>
      state.plates.some((p) => p.id === u.plateId && p.models.some((m) => m.id === u.modelId))
    )
    if (validStack.length === 0) {
      if (state.undoStack.length > 0) set({ undoStack: [] })
      return
    }
    const last = validStack[validStack.length - 1]
    set((s) => ({
      undoStack: validStack.slice(0, -1),
      plates: s.plates.map((p) =>
        p.id === last.plateId
          ? {
              ...p,
              sliceResult: null,
              models: p.models.map((m) => (m.id === last.modelId ? { ...m, ...last.prev } : m))
            }
          : p
      ),
      mascotMessage: '已撤销上一步模型变换 ↩️'
    }))
  },

  removeModel: (id) => {
    set((state) => {
      const plates = state.plates.map((p) => {
        if (p.id !== state.activePlateId) return p
        const removed = p.models.find((m) => m.id === id)
        const nextModels = p.models.filter((m) => m.id !== id)
        const shouldClearCal =
          removed?.isCalibration || !nextModels.some((m) => m.isCalibration) && nextModels.length === 0
        return {
          ...p,
          models: nextModels,
          sliceResult: null,
          ...(shouldClearCal
            ? { customBeforeLayerGcode: undefined, calibrationTag: undefined }
            : {})
        }
      })
      const active = plates.find((p) => p.id === state.activePlateId)
      return {
        undoStack: state.undoStack.filter((u) => u.modelId !== id),
        plates,
        selectedModelId:
          state.selectedModelId === id ? (active?.models[0]?.id ?? null) : state.selectedModelId
      }
    })
  },

  duplicateModel: (id) => {
    const active = get().plates.find((p) => p.id === get().activePlateId)
    const orig = active?.models.find((m) => m.id === id)
    if (!orig || !active) return
    const nextColor = MACARON_COLORS[active.models.length % MACARON_COLORS.length]
    const bounds = getRotatedModelBounds(orig)
    const offsetStep = Math.max(25, Math.round(bounds.width + 10))
    const newId = `${orig.id}_copy_${Date.now()}`
    cloneCachedGeometry(orig.id, newId)
    const copy: PlateModel = {
      ...orig,
      id: newId,
      name: `${orig.name} (副本)`,
      color: nextColor,
      position: [orig.position[0] + offsetStep, orig.position[1], orig.position[2]]
    }
    get().addModel(copy)
  },

  selectModel: (id) => set({ selectedModelId: id }),

  setTransformMode: (transformMode) => set({ transformMode }),

  clearActivePlate: () => {
    const activePlateId = get().activePlateId
    const active = get().plates.find((p) => p.id === activePlateId)
    active?.models.forEach((m) => removeCachedGeometry(m.id))
    set((state) => ({
      undoStack: state.undoStack.filter((u) => u.plateId !== activePlateId),
      plates: state.plates.map((p) =>
        p.id === state.activePlateId
          ? {
              ...p,
              models: [],
              sliceResult: null,
              customBeforeLayerGcode: undefined,
              calibrationTag: undefined
            }
          : p
      ),
      selectedModelId: null
    }))
  },

  startSlice: async (allPlates = false) => {
    const state = get()
    const printer = state.printers.find((p) => p.id === state.selectedPrinterId)
    const filament = state.filaments.find((f) => f.id === state.selectedFilamentId)
    if (!printer || !filament || !state.process) return

    const targets = allPlates
      ? state.plates.filter((p) => p.models.some((m) => m.visible))
      : state.plates.filter((p) => p.id === state.activePlateId && p.models.some((m) => m.visible))

    if (targets.length === 0) {
      set({ mascotMood: 'sad', mascotMessage: '打印盘上还没有可见的模型哦～' })
      return
    }

    sliceAbortRequested = false

    set({
      isSlicing: true,
      sliceProgress: { percent: 5, stage: 'init', message: '准备切片中…' },
      mascotMood: 'slicing',
      mascotMessage: `正在努力切片（共 ${targets.length} 个打印盘）… ✨`
    })

    const unsub = window.pppink.onSliceProgress((progress) => {
      if (!sliceAbortRequested) {
        set({ sliceProgress: progress, mascotMessage: progress.message })
      }
    })

    let successCount = 0
    let lastError = ''

    try {
      for (let i = 0; i < targets.length; i++) {
        if (sliceAbortRequested) break
        const plate = targets[i]
        const visibleModels = plate.models.filter((m) => m.visible)
        const baked3mfBase64 =
          (await buildPlate3mfBase64(visibleModels, printer, Boolean(state.process.spiralVase))) ??
          undefined
        if (sliceAbortRequested) break

        const effectivePrinter: PrinterPreset = {
          ...printer,
          nozzleDiameter: state.selectedNozzle || printer.nozzleDiameter
        }
        const result = await window.pppink.slice({
          executablePath: state.slicerEnv.executablePath,
          printer: effectivePrinter,
          bedPlate: plate.bedPlate,
          filament,
          process: state.process,
          baked3mfBase64,
          customBeforeLayerGcode: plate.customBeforeLayerGcode,
          models: visibleModels.map((m) => ({
            filePath: m.filePath,
            position: m.position,
            rotation: m.rotation,
            scale: m.scale
          }))
        })

        if (sliceAbortRequested) break

        set((prev) => ({
          plates: prev.plates.map((p) =>
            p.id === plate.id ? { ...p, sliceResult: result } : p
          )
        }))

        if (result.success) {
          successCount++
        } else {
          lastError = result.error ?? '切片失败'
        }
      }

      if (sliceAbortRequested) {
        set({ isSlicing: false, sliceProgress: null })
        return
      }

      if (successCount > 0) {
        const firstSliced = get().plates.find((p) => p.id === targets[0].id)
        const stats = firstSliced?.sliceResult?.stats
        set({
          isSlicing: false,
          activePlateId: targets[0].id,
          activeTab: 'preview',
          mascotMood: 'happy',
          mascotMessage:
            targets.length > 1
              ? `全部 ${successCount} 个打印盘切好啦 🎉`
              : `切好啦～预计 ${stats?.estimatedTime ?? ''}，用料 ${stats?.filamentGrams ?? 0}g 🎉`
        })
      } else {
        set({
          isSlicing: false,
          mascotMood: 'sad',
          mascotMessage: lastError || '切片出错了，呜呜…'
        })
      }
    } finally {
      unsub()
    }
  },

  cancelSlice: async () => {
    sliceAbortRequested = true
    await window.pppink.cancelSlice()
    set({
      isSlicing: false,
      sliceProgress: null,
      mascotMood: 'idle',
      mascotMessage: '已取消全部切片队列，随时可以再切哦～'
    })
  },

  exportGcode: async () => {
    const state = get()
    const active = state.plates.find((p) => p.id === state.activePlateId)
    if (!active?.sliceResult?.gcodePath) return
    const baseName = active.models[0]?.name.replace(/\.[^.]+$/, '') ?? active.name
    const defaultName = `${baseName}_${state.selectedPrinterId}.gcode`
    const saved = await window.pppink.saveGcodeDialog(active.sliceResult.gcodePath, defaultName)
    if (saved) {
      set({
        mascotMood: 'happy',
        mascotMessage: 'G-code 已保存好啦，可以直接去打印咯 🎀'
      })
    }
  },

  setProjectName: (projectName) => set({ projectName }),

  saveProject: async () => {
    const state = get()
    const printer =
      state.printers.find((p) => p.id === state.selectedPrinterId) ?? state.printers[0]
    if (!printer) return

    const payload: ProjectFileData = {
      version: '0.6.0',
      name: state.projectName,
      savedAt: new Date().toISOString(),
      selectedPrinterId: state.selectedPrinterId,
      selectedFilamentId: state.selectedFilamentId,
      selectedProcessId: state.selectedProcessId,
      process: state.process,
      plates: state.plates.map((p) => ({
        id: p.id,
        name: p.name,
        bedPlate: p.bedPlate,
        locked: p.locked,
        models: p.models,
        customBeforeLayerGcode: p.customBeforeLayerGcode,
        calibrationTag: p.calibrationTag
      }))
    }

    const base64Zip = await buildProject3mfBase64(payload, printer)
    const defaultFile = `${state.projectName.replace(/[\\/:*?"<>|]/g, '_')}.3mf`
    const savedPath = await window.pppink.saveProject3mf(base64Zip, defaultFile)
    if (!savedPath) return

    const totalModels = state.plates.reduce((sum, p) => sum + p.models.length, 0)
    const entry: RecentProject = {
      name: state.projectName,
      filePath: savedPath,
      savedAt: payload.savedAt,
      plateCount: state.plates.length,
      modelCount: totalModels
    }
    const nextRecent = [entry, ...state.recentProjects.filter((r) => r.filePath !== savedPath)].slice(0, 8)
    saveRecentToStorage(nextRecent)

    set({
      projectPath: savedPath,
      recentProjects: nextRecent,
      mascotMood: 'happy',
      mascotMessage: `项目「${state.projectName}」已保存为标准 .3mf（兼容外部切片软件）💾`
    })
  },

  openProject: async (directPath?: string) => {
    const res = await window.pppink.openProject3mf(directPath)
    if (!res) return
    try {
      let data: ProjectFileData
      let zip: JSZip | null = null

      if (res.is3mf) {
        zip = await JSZip.loadAsync(base64ToArrayBuffer(res.base64))
        const metaFile = zip.file('Metadata/pppink_project.json')
        if (!metaFile) {
          throw new Error('该 3MF 不是 PPPINKSlicer 项目文件，请用「导入模型」打开。')
        }
        data = JSON.parse(await metaFile.async('text')) as ProjectFileData
      } else {
        const text = new TextDecoder().decode(base64ToArrayBuffer(res.base64))
        data = JSON.parse(text) as ProjectFileData
      }

      // Dispose previous project's cached geometries to prevent memory/VRAM leaks
      get().plates.forEach((p) => p.models.forEach((m) => removeCachedGeometry(m.id)))

      const restoredPlates: PrintPlate[] = []
      let missingCount = 0

      for (const plate of data.plates) {
        const loadedModels: PlateModel[] = []
        for (const m of plate.models) {
          const embedded = zip?.file(`Models/${m.id}.stl`)
          if (embedded) {
            const buf = await embedded.async('arraybuffer')
            const geo = parseStlBufferToGeometry(buf)
            setCachedGeometry(m.id, geo)
            loadedModels.push({ ...m })
          } else {
            try {
              const loaded = await loadModelFromPath(m.filePath, m.color)
              loadedModels.push({
                ...loaded,
                name: m.name,
                position: m.position,
                rotation: m.rotation,
                scale: m.scale,
                visible: m.visible,
                isCalibration: m.isCalibration
              })
            } catch {
              missingCount++
            }
          }
        }
        restoredPlates.push({
          id: plate.id,
          name: plate.name,
          bedPlate: plate.bedPlate,
          locked: plate.locked,
          models: loadedModels,
          sliceResult: null,
          customBeforeLayerGcode: plate.customBeforeLayerGcode,
          calibrationTag: plate.calibrationTag
        })
      }

      if (restoredPlates.length === 0) restoredPlates.push(createInitialPlate(1))

      set({
        projectName: data.name || '已打开的项目',
        projectPath: res.filePath,
        selectedPrinterId: data.selectedPrinterId || get().selectedPrinterId,
        selectedFilamentId: data.selectedFilamentId || get().selectedFilamentId,
        selectedProcessId: data.selectedProcessId || get().selectedProcessId,
        process: data.process ?? get().process,
        plates: restoredPlates,
        activePlateId: restoredPlates[0].id,
        selectedModelId: null,
        activeTab: 'prepare',
        mascotMood: missingCount > 0 ? 'sad' : 'happy',
        mascotMessage:
          missingCount > 0
            ? `已打开「${data.name}」，但有 ${missingCount} 个外部模型文件未找到`
            : `项目「${data.name}」已打开，共 ${restoredPlates.length} 个打印盘 🍡`
      })
    } catch (err) {
      set({ mascotMood: 'sad', mascotMessage: `打开项目失败：${(err as Error).message}` })
    }
  },

  newProject: () => {
    get().plates.forEach((p) => p.models.forEach((m) => removeCachedGeometry(m.id)))
    const fresh = createInitialPlate(1)
    set({
      projectName: '未命名项目',
      projectPath: null,
      plates: [fresh],
      activePlateId: fresh.id,
      selectedModelId: null,
      activeTab: 'prepare',
      mascotMood: 'idle',
      mascotMessage: '新建了一个空白项目，开始创作吧 🌸'
    })
  },

  setMascot: (mascotMood, mascotMessage) => set({ mascotMood, mascotMessage })
}))
