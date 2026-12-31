import { contextBridge, ipcRenderer } from 'electron'
import type {
  CalibrationGenerated,
  CalibrationRequest,
  DiscoveredPrinter,
  FilamentPreset,
  PrinterDevice,
  PrinterPreset,
  PrinterStatus,
  ProcessSettings,
  SliceProgress,
  SliceRequest,
  SliceResult,
  SlicerEnvInfo
} from './shared'

const api = {
  detectSlicer: (customPath?: string): Promise<SlicerEnvInfo> =>
    ipcRenderer.invoke('slicer:detect', customPath),
  selectSlicerExe: (): Promise<SlicerEnvInfo | null> =>
    ipcRenderer.invoke('slicer:select-exe'),
  getPresets: () => ipcRenderer.invoke('slicer:get-presets'),
  saveCustomPrinter: (printer: PrinterPreset): Promise<PrinterPreset[]> =>
    ipcRenderer.invoke('custom-printer:save', printer),
  deleteCustomPrinter: (printerId: string): Promise<PrinterPreset[]> =>
    ipcRenderer.invoke('custom-printer:delete', printerId),
  importCustomPrinter: (): Promise<{
    imported: PrinterPreset
    printers: PrinterPreset[]
  } | null> => ipcRenderer.invoke('custom-printer:import'),
  exportCustomPrinter: (printer: PrinterPreset): Promise<string | null> =>
    ipcRenderer.invoke('custom-printer:export', printer),
  saveCustomFilament: (filament: FilamentPreset): Promise<FilamentPreset[]> =>
    ipcRenderer.invoke('custom-filament:save', filament),
  deleteCustomFilament: (id: string): Promise<FilamentPreset[]> =>
    ipcRenderer.invoke('custom-filament:delete', id),
  saveCustomProcess: (proc: ProcessSettings): Promise<ProcessSettings[]> =>
    ipcRenderer.invoke('custom-process:save', proc),
  deleteCustomProcess: (id: string): Promise<ProcessSettings[]> =>
    ipcRenderer.invoke('custom-process:delete', id),
  slice: (request: SliceRequest): Promise<SliceResult> =>
    ipcRenderer.invoke('slicer:slice', request),
  cancelSlice: (): Promise<boolean> => ipcRenderer.invoke('slicer:cancel'),
  onSliceProgress: (callback: (progress: SliceProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: SliceProgress) =>
      callback(progress)
    ipcRenderer.on('slicer:progress', listener)
    return () => ipcRenderer.removeListener('slicer:progress', listener)
  },
  openModelDialog: (): Promise<string[]> => ipcRenderer.invoke('file:open-model'),
  readFileBase64: (filePath: string): Promise<string> =>
    ipcRenderer.invoke('file:read-base64', filePath),
  readFileText: (filePath: string): Promise<string> =>
    ipcRenderer.invoke('file:read-text', filePath),
  saveGcodeDialog: (sourcePath: string, defaultName: string): Promise<string | null> =>
    ipcRenderer.invoke('file:save-gcode', sourcePath, defaultName),
  createSampleModel: (): Promise<string> => ipcRenderer.invoke('file:create-sample'),
  saveProject3mf: (base64Zip: string, defaultName: string): Promise<string | null> =>
    ipcRenderer.invoke('project:save-3mf', base64Zip, defaultName),
  openProject3mf: (
    directPath?: string
  ): Promise<{ filePath: string; base64: string; is3mf: boolean } | null> =>
    ipcRenderer.invoke('project:open-3mf', directPath),
  discoverLanPrinters: (timeoutMs?: number): Promise<DiscoveredPrinter[]> =>
    ipcRenderer.invoke('printer:discover', timeoutMs),
  getPrinterStatus: (device: PrinterDevice): Promise<PrinterStatus> =>
    ipcRenderer.invoke('printer:status', device),
  sendPrinterGcode: (
    device: PrinterDevice,
    gcode: string
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('printer:gcode', device, gcode),
  controlPrinterJob: (
    device: PrinterDevice,
    action: 'pause' | 'resume' | 'cancel'
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('printer:control', device, action),
  uploadAndPrintGcode: (
    device: PrinterDevice,
    gcodePath: string,
    startPrint: boolean
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('printer:upload', device, gcodePath, startPrint),
  generateCalibration: (req: CalibrationRequest): Promise<CalibrationGenerated> =>
    ipcRenderer.invoke('calibration:generate', req)
}

contextBridge.exposeInMainWorld('pppink', api)

export type PPPinkApi = typeof api
