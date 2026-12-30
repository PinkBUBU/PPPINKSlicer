import fs from 'fs'
import path from 'path'
import type { PrinterDevice, PrinterStatus } from './shared'

function normalizeHost(host: string): string {
  const trimmed = host.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function getPrinterStatus(device: PrinterDevice): Promise<PrinterStatus> {
  const base = normalizeHost(device.host)
  if (!base) {
    return {
      online: false,
      state: 'offline',
      nozzleTemp: 0,
      nozzleTarget: 0,
      bedTemp: 0,
      bedTarget: 0,
      progress: 0,
      currentFile: '',
      error: '未填写打印机地址'
    }
  }

  try {
    if (device.protocol === 'moonraker') {
      const headers: Record<string, string> = {}
      if (device.apiKey) headers['X-Api-Key'] = device.apiKey
      const res = await fetchWithTimeout(
        `${base}/printer/objects/query?extruder&heater_bed&print_stats&display_status`,
        { headers }
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = (await res.json()) as {
        result?: {
          status?: {
            extruder?: { temperature?: number; target?: number }
            heater_bed?: { temperature?: number; target?: number }
            print_stats?: { state?: string; filename?: string }
            display_status?: { progress?: number }
          }
        }
      }
      const st = json.result?.status
      return {
        online: true,
        state: st?.print_stats?.state ?? 'standby',
        nozzleTemp: +(st?.extruder?.temperature ?? 0).toFixed(1),
        nozzleTarget: +(st?.extruder?.target ?? 0).toFixed(1),
        bedTemp: +(st?.heater_bed?.temperature ?? 0).toFixed(1),
        bedTarget: +(st?.heater_bed?.target ?? 0).toFixed(1),
        progress: Math.round((st?.display_status?.progress ?? 0) * 100),
        currentFile: st?.print_stats?.filename ?? ''
      }
    }

    if (device.protocol === 'octoprint') {
      const headers: Record<string, string> = { 'X-Api-Key': device.apiKey }
      const [printerRes, jobRes] = await Promise.all([
        fetchWithTimeout(`${base}/api/printer`, { headers }),
        fetchWithTimeout(`${base}/api/job`, { headers })
      ])
      if (!printerRes.ok) throw new Error(`HTTP ${printerRes.status}`)
      const pJson = (await printerRes.json()) as {
        state?: { text?: string }
        temperature?: {
          tool0?: { actual?: number; target?: number }
          bed?: { actual?: number; target?: number }
        }
      }
      const jJson = jobRes.ok
        ? ((await jobRes.json()) as {
            job?: { file?: { name?: string } }
            progress?: { completion?: number }
          })
        : {}
      return {
        online: true,
        state: pJson.state?.text?.toLowerCase() ?? 'operational',
        nozzleTemp: +(pJson.temperature?.tool0?.actual ?? 0).toFixed(1),
        nozzleTarget: +(pJson.temperature?.tool0?.target ?? 0).toFixed(1),
        bedTemp: +(pJson.temperature?.bed?.actual ?? 0).toFixed(1),
        bedTarget: +(pJson.temperature?.bed?.target ?? 0).toFixed(1),
        progress: Math.round(jJson.progress?.completion ?? 0),
        currentFile: jJson.job?.file?.name ?? ''
      }
    }

    // PrusaLink
    const headers: Record<string, string> = {}
    if (device.apiKey) headers['X-Api-Key'] = device.apiKey
    const res = await fetchWithTimeout(`${base}/api/v1/status`, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = (await res.json()) as {
      printer?: { state?: string; temp_nozzle?: number; target_nozzle?: number; temp_bed?: number; target_bed?: number }
      job?: { progress?: number; file?: { display_name?: string } }
    }
    return {
      online: true,
      state: json.printer?.state?.toLowerCase() ?? 'idle',
      nozzleTemp: +(json.printer?.temp_nozzle ?? 0).toFixed(1),
      nozzleTarget: +(json.printer?.target_nozzle ?? 0).toFixed(1),
      bedTemp: +(json.printer?.temp_bed ?? 0).toFixed(1),
      bedTarget: +(json.printer?.target_bed ?? 0).toFixed(1),
      progress: Math.round(json.job?.progress ?? 0),
      currentFile: json.job?.file?.display_name ?? ''
    }
  } catch (err) {
    return {
      online: false,
      state: 'offline',
      nozzleTemp: 0,
      nozzleTarget: 0,
      bedTemp: 0,
      bedTarget: 0,
      progress: 0,
      currentFile: '',
      error: (err as Error).message
    }
  }
}

export async function sendPrinterGcode(
  device: PrinterDevice,
  gcode: string
): Promise<{ ok: boolean; error?: string }> {
  const base = normalizeHost(device.host)
  if (!base) return { ok: false, error: '未填写打印机地址' }

  try {
    if (device.protocol === 'moonraker') {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (device.apiKey) headers['X-Api-Key'] = device.apiKey
      const res = await fetchWithTimeout(
        `${base}/printer/gcode/script?script=${encodeURIComponent(gcode)}`,
        { method: 'POST', headers }
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    if (device.protocol === 'octoprint') {
      const res = await fetchWithTimeout(`${base}/api/printer/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': device.apiKey
        },
        body: JSON.stringify({ commands: gcode.split('\n').filter(Boolean) })
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    return { ok: false, error: 'PrusaLink 暂不支持直接下发自定义 G-code' }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}

export async function controlPrinterJob(
  device: PrinterDevice,
  action: 'pause' | 'resume' | 'cancel'
): Promise<{ ok: boolean; error?: string }> {
  const base = normalizeHost(device.host)
  if (!base) return { ok: false, error: '未填写打印机地址' }

  try {
    if (device.protocol === 'moonraker') {
      const headers: Record<string, string> = {}
      if (device.apiKey) headers['X-Api-Key'] = device.apiKey
      const res = await fetchWithTimeout(`${base}/printer/print/${action}`, {
        method: 'POST',
        headers
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    if (device.protocol === 'octoprint') {
      const body =
        action === 'cancel'
          ? { command: 'cancel' }
          : { command: 'pause', action: action === 'pause' ? 'pause' : 'resume' }
      const res = await fetchWithTimeout(`${base}/api/job`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': device.apiKey
        },
        body: JSON.stringify(body)
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    return { ok: false, error: '当前协议暂不支持该控制命令' }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}

export async function uploadAndPrintGcode(
  device: PrinterDevice,
  gcodePath: string,
  startPrint: boolean
): Promise<{ ok: boolean; error?: string }> {
  const base = normalizeHost(device.host)
  if (!base) return { ok: false, error: '未填写打印机地址' }
  if (!fs.existsSync(gcodePath)) return { ok: false, error: '找不到已切片的 G-code 文件' }

  try {
    const fileBuf = fs.readFileSync(gcodePath)
    const fileName = path.basename(gcodePath)
    const form = new FormData()
    form.append('file', new Blob([fileBuf], { type: 'text/plain' }), fileName)

    if (device.protocol === 'moonraker') {
      if (startPrint) form.append('print', 'true')
      const headers: Record<string, string> = {}
      if (device.apiKey) headers['X-Api-Key'] = device.apiKey
      const res = await fetchWithTimeout(
        `${base}/server/files/upload`,
        { method: 'POST', headers, body: form },
        20000
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    if (device.protocol === 'octoprint') {
      form.append('select', 'true')
      form.append('print', startPrint ? 'true' : 'false')
      const res = await fetchWithTimeout(
        `${base}/api/files/local`,
        { method: 'POST', headers: { 'X-Api-Key': device.apiKey }, body: form },
        20000
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { ok: true }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'Print-After-Upload': startPrint ? '?1' : '?0'
    }
    if (device.apiKey) headers['X-Api-Key'] = device.apiKey
    const res = await fetchWithTimeout(
      `${base}/api/v1/files/usb/${encodeURIComponent(fileName)}`,
      { method: 'PUT', headers, body: fileBuf },
      20000
    )
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}
