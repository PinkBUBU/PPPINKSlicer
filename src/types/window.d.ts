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
} from '../../electron/shared'

export interface PPPinkApi {
  detectSlicer: (customPath?: string) => Promise<SlicerEnvInfo>
  selectSlicerExe: () => Promise<SlicerEnvInfo | null>
  getPresets: () => Promise<{
    printers: PrinterPreset[]
    filaments: FilamentPreset[]
    processes: ProcessSettings[]
  }>
  saveCustomPrinter: (printer: PrinterPreset) => Promise<PrinterPreset[]>
  deleteCustomPrinter: (printerId: string) => Promise<PrinterPreset[]>
  importCustomPrinter: () => Promise<{
    imported: PrinterPreset
    printers: PrinterPreset[]
  } | null>
  exportCustomPrinter: (printer: PrinterPreset) => Promise<string | null>
  saveCustomFilament: (filament: FilamentPreset) => Promise<FilamentPreset[]>
  deleteCustomFilament: (id: string) => Promise<FilamentPreset[]>
  saveCustomProcess: (proc: ProcessSettings) => Promise<ProcessSettings[]>
  deleteCustomProcess: (id: string) => Promise<ProcessSettings[]>
  slice: (request: SliceRequest) => Promise<SliceResult>
  cancelSlice: () => Promise<boolean>
  onSliceProgress: (callback: (progress: SliceProgress) => void) => () => void
  openModelDialog: () => Promise<string[]>
  readFileBase64: (filePath: string) => Promise<string>
  readFileText: (filePath: string) => Promise<string>
  saveGcodeDialog: (sourcePath: string, defaultName: string) => Promise<string | null>
  createSampleModel: () => Promise<string>
  saveProject3mf: (base64Zip: string, defaultName: string) => Promise<string | null>
  openProject3mf: (
    directPath?: string
  ) => Promise<{ filePath: string; base64: string; is3mf: boolean } | null>
  discoverLanPrinters: (timeoutMs?: number) => Promise<DiscoveredPrinter[]>
  getPrinterStatus: (device: PrinterDevice) => Promise<PrinterStatus>
  sendPrinterGcode: (
    device: PrinterDevice,
    gcode: string
  ) => Promise<{ ok: boolean; error?: string }>
  controlPrinterJob: (
    device: PrinterDevice,
    action: 'pause' | 'resume' | 'cancel'
  ) => Promise<{ ok: boolean; error?: string }>
  uploadAndPrintGcode: (
    device: PrinterDevice,
    gcodePath: string,
    startPrint: boolean
  ) => Promise<{ ok: boolean; error?: string }>
  generateCalibration: (req: CalibrationRequest) => Promise<CalibrationGenerated>
}

declare global {
  interface Window {
    pppink: PPPinkApi
  }
}

export {}
