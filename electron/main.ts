import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import fs from 'fs'
import path from 'path'
import { BAMBU_FILAMENTS, BAMBU_PRINTERS, BAMBU_PROCESSES } from './presets'
import {
  cancelActiveSlice,
  cleanupTempSliceDirs,
  createSampleHeartCubeStl,
  detectPrusaSlicer,
  runSlice
} from './slicer'
import {
  controlPrinterJob,
  getPrinterStatus,
  sendPrinterGcode,
  uploadAndPrintGcode
} from './printers'
import { generateCalibrationModel } from './calibration'
import type { CalibrationRequest, PrinterDevice, SliceRequest } from './shared'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  const iconPath = path.join(__dirname, '../../resources/icon.png')
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    title: 'PPPINKSlicer 🍡',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#FFF5F8',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.setMenuBarVisibility(false)

  // Security hardening: block unexpected popups and external navigations
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file://')) return
    event.preventDefault()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()

  ipcMain.handle('slicer:detect', async (_event, customPath?: string) => {
    return detectPrusaSlicer(customPath)
  })

  ipcMain.handle('slicer:select-exe', async () => {
    const res = await dialog.showOpenDialog({
      title: '选择 prusa-slicer-console.exe',
      filters: [{ name: 'PrusaSlicer Console', extensions: ['exe'] }],
      properties: ['openFile']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return detectPrusaSlicer(res.filePaths[0])
  })

  ipcMain.handle('slicer:get-presets', () => {
    return {
      printers: BAMBU_PRINTERS,
      filaments: BAMBU_FILAMENTS,
      processes: BAMBU_PROCESSES
    }
  })

  ipcMain.handle('slicer:slice', async (_event, request: SliceRequest) => {
    return runSlice(request, (progress) => {
      mainWindow?.webContents.send('slicer:progress', progress)
    })
  })

  ipcMain.handle('slicer:cancel', () => {
    return cancelActiveSlice()
  })

  ipcMain.handle('file:open-model', async () => {
    const res = await dialog.showOpenDialog({
      title: '导入 3D 模型或项目',
      filters: [
        { name: '3D 模型 / 项目文件', extensions: ['stl', 'obj', '3mf'] },
        { name: 'STL 文件', extensions: ['stl'] },
        { name: 'OBJ 文件', extensions: ['obj'] },
        { name: '3MF 文件', extensions: ['3mf'] }
      ],
      properties: ['openFile', 'multiSelections']
    })
    return res.canceled ? [] : res.filePaths
  })

  ipcMain.handle('file:read-base64', (_event, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error(`文件不存在：${filePath}`)
    }
    return fs.readFileSync(filePath).toString('base64')
  })

  ipcMain.handle('file:read-text', (_event, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) return ''
    try {
      return fs.readFileSync(filePath, 'utf-8')
    } catch {
      return ''
    }
  })

  ipcMain.handle(
    'file:save-gcode',
    async (_event, sourcePath: string, defaultName: string) => {
      if (!sourcePath || !fs.existsSync(sourcePath)) {
        return null
      }
      const res = await dialog.showSaveDialog({
        title: '导出 G-code 文件',
        defaultPath: defaultName,
        filters: [{ name: 'G-code 文件', extensions: ['gcode'] }]
      })
      if (res.canceled || !res.filePath) return null
      try {
        fs.copyFileSync(sourcePath, res.filePath)
        return res.filePath
      } catch {
        return null
      }
    }
  )

  ipcMain.handle('file:create-sample', () => {
    return createSampleHeartCubeStl()
  })

  // Printer device network handlers
  ipcMain.handle('printer:status', (_event, device: PrinterDevice) => getPrinterStatus(device))
  ipcMain.handle('printer:gcode', (_event, device: PrinterDevice, gcode: string) =>
    sendPrinterGcode(device, gcode)
  )
  ipcMain.handle(
    'printer:control',
    (_event, device: PrinterDevice, action: 'pause' | 'resume' | 'cancel') =>
      controlPrinterJob(device, action)
  )
  ipcMain.handle(
    'printer:upload',
    (_event, device: PrinterDevice, gcodePath: string, startPrint: boolean) =>
      uploadAndPrintGcode(device, gcodePath, startPrint)
  )

  // Calibration generator
  ipcMain.handle('calibration:generate', (_event, req: CalibrationRequest) =>
    generateCalibrationModel(req)
  )

  // Standard 3MF project save & open (also supports legacy .json)
  ipcMain.handle('project:save-3mf', async (_event, base64Zip: string, defaultName: string) => {
    const res = await dialog.showSaveDialog({
      title: '保存 PPPINKSlicer 3MF 项目',
      defaultPath: defaultName,
      filters: [{ name: '3MF 项目文件 (*.3mf)', extensions: ['3mf'] }]
    })
    if (res.canceled || !res.filePath) return null
    fs.writeFileSync(res.filePath, Buffer.from(base64Zip, 'base64'))
    return res.filePath
  })

  ipcMain.handle('project:open-3mf', async (_event, directPath?: string) => {
    let targetPath = directPath
    if (!targetPath) {
      const res = await dialog.showOpenDialog({
        title: '打开 PPPINKSlicer 项目',
        filters: [
          { name: '3MF / 项目文件', extensions: ['3mf', 'json'] },
          { name: '3MF 文件 (*.3mf)', extensions: ['3mf'] },
          { name: 'JSON 项目 (*.json)', extensions: ['json'] }
        ],
        properties: ['openFile']
      })
      if (res.canceled || res.filePaths.length === 0) return null
      targetPath = res.filePaths[0]
    }
    if (!targetPath || !fs.existsSync(targetPath)) return null
    try {
      const base64 = fs.readFileSync(targetPath).toString('base64')
      return { filePath: targetPath, base64, is3mf: targetPath.toLowerCase().endsWith('.3mf') }
    } catch {
      return null
    }
  })

  app.on('will-quit', () => {
    cancelActiveSlice()
    cleanupTempSliceDirs()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
