import React, { useEffect, useState } from 'react'
import {
  Plus,
  Trash2,
  RefreshCw,
  Thermometer,
  Play,
  Pause,
  Square,
  Home,
  Send,
  Wifi,
  WifiOff,
  Camera,
  Gauge,
  Radar
} from 'lucide-react'
import type {
  DiscoveredPrinter,
  PrinterDevice,
  PrinterProtocol,
  PrinterStatus
} from '../../electron/shared'
import { useSlicerStore } from '../store/useSlicerStore'

const DEVICES_KEY = 'pppink_printer_devices_v1'

const SPEED_MODES = [
  { zh: '静音 50%', en: 'Silent 50%', pct: 50 },
  { zh: '标准 100%', en: 'Standard 100%', pct: 100 },
  { zh: '运动 124%', en: 'Sport 124%', pct: 124 },
  { zh: '狂暴 166%', en: 'Ludicrous 166%', pct: 166 }
]

function loadDevices(): PrinterDevice[] {
  try {
    const raw = localStorage.getItem(DEVICES_KEY)
    return raw ? (JSON.parse(raw) as PrinterDevice[]) : []
  } catch {
    return []
  }
}

function saveDevices(devices: PrinterDevice[]): void {
  try {
    localStorage.setItem(DEVICES_KEY, JSON.stringify(devices))
  } catch {
    // ignore
  }
}

export const DevicePage: React.FC = () => {
  const [devices, setDevices] = useState<PrinterDevice[]>(() => loadDevices())
  const [selectedId, setSelectedId] = useState<string | null>(() => loadDevices()[0]?.id ?? null)
  const [status, setStatus] = useState<PrinterStatus | null>(null)
  const [polling, setPolling] = useState(false)
  const [adding, setAdding] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredPrinter[]>([])
  const [scanHint, setScanHint] = useState<string | null>(null)

  // Add device form
  const [newName, setNewName] = useState('我的打印机')
  const [newProtocol, setNewProtocol] = useState<PrinterProtocol>('moonraker')
  const [newHost, setNewHost] = useState('http://192.168.1.100:7125')
  const [newApiKey, setNewApiKey] = useState('')
  const [newWebcam, setNewWebcam] = useState('')

  // Temp inputs
  const [nozzleInput, setNozzleInput] = useState(220)
  const [bedInput, setBedInput] = useState(65)
  const [sending, setSending] = useState(false)

  const plates = useSlicerStore((s) => s.plates)
  const activePlateId = useSlicerStore((s) => s.activePlateId)
  const setMascot = useSlicerStore((s) => s.setMascot)
  const lang = useSlicerStore((s) => s.lang)
  const en = lang === 'en'

  const activeDevice = devices.find((d) => d.id === selectedId) ?? null
  const activePlate = plates.find((p) => p.id === activePlateId)
  const slicedGcodePath = activePlate?.sliceResult?.success
    ? activePlate.sliceResult.gcodePath
    : undefined

  const refreshStatus = async (dev: PrinterDevice | null) => {
    if (!dev) {
      setStatus(null)
      return
    }
    setPolling(true)
    const st = await window.pppink.getPrinterStatus(dev)
    setStatus(st)
    setPolling(false)
  }

  useEffect(() => {
    if (!activeDevice) {
      setStatus(null)
      return
    }
    refreshStatus(activeDevice)
    const timer = setInterval(() => refreshStatus(activeDevice), 4000)
    return () => clearInterval(timer)
  }, [activeDevice?.id, activeDevice?.host, activeDevice?.protocol, activeDevice?.apiKey])

  const handleScanLan = async () => {
    setScanning(true)
    setScanHint(null)
    try {
      const list = await window.pppink.discoverLanPrinters(2500)
      setDiscovered(list)
      if (list.length === 0) {
        setScanHint(
          en
            ? 'No mDNS printers found on LAN. You can still add by IP manually.'
            : '局域网暂未发现支持 mDNS 的打印机，可点击「添加」手动填写 IP。'
        )
      } else {
        setMascot('happy', en ? `Found ${list.length} LAN printer(s) 📡` : `在局域网发现了 ${list.length} 台打印机 📡`)
      }
    } catch {
      setScanHint(en ? 'LAN scan unavailable in this network.' : '当前网络环境不支持 mDNS 广播扫描。')
    } finally {
      setScanning(false)
    }
  }

  const handleQuickAddDiscovered = (item: DiscoveredPrinter) => {
    if (devices.some((d) => d.host === item.host)) {
      const existing = devices.find((d) => d.host === item.host)
      if (existing) setSelectedId(existing.id)
      return
    }
    const created: PrinterDevice = {
      id: `dev_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: item.name,
      protocol: item.protocol,
      host: item.host,
      apiKey: '',
      webcamUrl: ''
    }
    const next = [...devices, created]
    setDevices(next)
    saveDevices(next)
    setSelectedId(created.id)
    setMascot('happy', en ? `Added ${created.name} 🖨️` : `已一键添加「${created.name}」🖨️`)
  }

  const handleAddDevice = (e: React.FormEvent) => {
    e.preventDefault()
    const created: PrinterDevice = {
      id: `dev_${Date.now()}`,
      name: newName.trim() || '打印机',
      protocol: newProtocol,
      host: newHost.trim(),
      apiKey: newApiKey.trim(),
      webcamUrl: newWebcam.trim()
    }
    const next = [...devices, created]
    setDevices(next)
    saveDevices(next)
    setSelectedId(created.id)
    setAdding(false)
    setMascot('happy', `已添加设备「${created.name}」啦 🖨️`)
  }

  const handleRemoveDevice = (id: string) => {
    const next = devices.filter((d) => d.id !== id)
    setDevices(next)
    saveDevices(next)
    if (selectedId === id) setSelectedId(next[0]?.id ?? null)
  }

  const runGcode = async (gcode: string, successMsg: string) => {
    if (!activeDevice) return
    const res = await window.pppink.sendPrinterGcode(activeDevice, gcode)
    if (res.ok) {
      setMascot('happy', successMsg)
      refreshStatus(activeDevice)
    } else {
      setMascot('sad', `指令发送失败：${res.error}`)
    }
  }

  const runJobAction = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!activeDevice) return
    if (action === 'cancel' && !window.confirm('确定要停止当前打印任务吗？')) return
    const res = await window.pppink.controlPrinterJob(activeDevice, action)
    if (res.ok) {
      setMascot('idle', `已发送 ${action} 指令 ✨`)
      refreshStatus(activeDevice)
    } else {
      setMascot('sad', `操作失败：${res.error}`)
    }
  }

  const handleUploadPrint = async (startNow: boolean) => {
    if (!activeDevice || !slicedGcodePath) return
    setSending(true)
    const res = await window.pppink.uploadAndPrintGcode(activeDevice, slicedGcodePath, startNow)
    setSending(false)
    if (res.ok) {
      setMascot(
        'happy',
        startNow ? '已上传并开始打印啦，祝打印顺利 🎉' : 'G-code 已上传到打印机啦 📦'
      )
      refreshStatus(activeDevice)
    } else {
      setMascot('sad', `上传失败：${res.error}`)
    }
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#FFF5F8]">
      {/* Left: Device List */}
      <aside className="flex w-72 shrink-0 flex-col gap-3 border-r-2 border-[#FFD6E5] bg-[#FFF9FB] p-3">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-extrabold text-[#FF5C93]">
            🖨️ {en ? 'My Printers' : '我的设备'}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={handleScanLan}
              disabled={scanning}
              title={en ? 'Auto-discover Moonraker / OctoPrint / PrusaLink via mDNS' : '通过 mDNS 自动扫描局域网打印机'}
              className="flex items-center gap-1 rounded-full bg-[#EFFBF8] px-2 py-1 text-[11px] font-bold text-[#2F8F7B] hover:bg-[#D9F5EE] disabled:opacity-50 cursor-pointer"
            >
              <Radar size={12} className={scanning ? 'animate-spin' : ''} />
              <span>{scanning ? (en ? 'Scanning' : '扫描中') : en ? 'Scan' : '扫描'}</span>
            </button>
            <button
              onClick={() => setAdding((v) => !v)}
              className="flex items-center gap-1 rounded-full bg-[#FFE3ED] px-2.5 py-1 text-[11px] font-bold text-[#FF4D8D] hover:bg-[#FFD1E2] cursor-pointer"
            >
              <Plus size={12} />
              <span>{en ? 'Add' : '添加'}</span>
            </button>
          </div>
        </div>

        {(discovered.length > 0 || scanHint) && (
          <div className="rounded-2xl border border-[#BCEBE0] bg-[#EFFBF8] p-2.5 text-[11px]">
            <div className="mb-1 flex items-center justify-between font-extrabold text-[#2F8F7B]">
              <span>📡 {en ? 'LAN Discovery (mDNS)' : '局域网发现 (mDNS)'}</span>
              <button
                onClick={() => {
                  setDiscovered([])
                  setScanHint(null)
                }}
                className="text-[10px] font-bold text-[#6D8F87] hover:text-[#2F8F7B] cursor-pointer"
              >
                ✕
              </button>
            </div>
            {scanHint && <div className="text-[10px] text-[#5C7A73]">{scanHint}</div>}
            <div className="space-y-1.5">
              {discovered.map((d) => (
                <div
                  key={d.host}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 shadow-2xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-extrabold text-[#4A3540]">{d.name}</div>
                    <div className="truncate text-[10px] text-[#8C6D7D]">
                      {d.protocol.toUpperCase()} · {d.host}
                    </div>
                  </div>
                  <button
                    onClick={() => handleQuickAddDiscovered(d)}
                    className="shrink-0 rounded-full bg-[#FF6B9D] px-2.5 py-0.5 text-[10px] font-bold text-white hover:brightness-105 cursor-pointer"
                  >
                    {en ? 'Add' : '添加'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {adding && (
          <form onSubmit={handleAddDevice} className="kawaii-card space-y-2 p-3 text-xs">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="设备名称"
              className="kawaii-input w-full px-2.5 py-1.5"
              required
            />
            <select
              value={newProtocol}
              onChange={(e) => setNewProtocol(e.target.value as PrinterProtocol)}
              className="kawaii-input w-full px-2.5 py-1.5 font-semibold"
            >
              <option value="moonraker">Moonraker (Klipper)</option>
              <option value="octoprint">OctoPrint</option>
              <option value="prusalink">PrusaLink</option>
            </select>
            <input
              value={newHost}
              onChange={(e) => setNewHost(e.target.value)}
              placeholder="http://192.168.1.100:7125"
              className="kawaii-input w-full px-2.5 py-1.5"
              required
            />
            <input
              value={newApiKey}
              onChange={(e) => setNewApiKey(e.target.value)}
              placeholder="API Key（可选）"
              className="kawaii-input w-full px-2.5 py-1.5"
            />
            <input
              value={newWebcam}
              onChange={(e) => setNewWebcam(e.target.value)}
              placeholder="摄像头流地址（可选）"
              className="kawaii-input w-full px-2.5 py-1.5"
            />
            <div className="flex justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-full px-3 py-1 text-[11px] font-bold text-[#8C6D7D] hover:bg-[#FFF0F5] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="kawaii-btn-primary px-3.5 py-1 text-[11px] font-bold cursor-pointer"
              >
                保存
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 space-y-2 overflow-y-auto">
          {devices.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#FFC2D9] bg-white/80 p-4 text-center text-xs text-[#8C6D7D]">
              还没有添加局域网打印机，点上方「添加设备」即可连接 Moonraker / OctoPrint / PrusaLink。
            </div>
          ) : (
            devices.map((dev) => {
              const active = dev.id === selectedId
              return (
                <div
                  key={dev.id}
                  onClick={() => setSelectedId(dev.id)}
                  className={`kawaii-card flex items-center justify-between p-3 cursor-pointer transition ${
                    active ? 'ring-2 ring-[#FF5C93] bg-[#FFF0F6]' : 'hover:bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-[#4A3540]">{dev.name}</div>
                    <div className="mt-0.5 truncate text-[10px] text-[#8C6D7D]">
                      {dev.protocol.toUpperCase()} · {dev.host}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleRemoveDevice(dev.id)
                    }}
                    className="rounded-lg p-1 text-[#A08090] hover:bg-[#FFE3ED] hover:text-[#E11D48] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )
            })
          )}
        </div>
      </aside>

      {/* Right: Live Monitor & Controls */}
      <main className="flex-1 overflow-y-auto p-6">
        {!activeDevice ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="text-5xl">📡</div>
            <div className="mt-3 text-base font-extrabold text-[#FF5C93]">
              {en ? 'Select or Add a LAN Printer' : '选择或添加一台局域网打印机'}
            </div>
            <p className="mt-1 max-w-md text-xs text-[#8C6D7D]">
              {en
                ? 'Supports Moonraker (Klipper), OctoPrint, and PrusaLink for live temperatures, progress, webcam stream, and one-click G-code upload.'
                : '支持 Moonraker (Klipper)、OctoPrint 与 PrusaLink 开放协议，可查看实时温度、进度、摄像头画面，并一键上传已切片的 G-code。'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-5">
            {/* Header Status Card */}
            <div className="kawaii-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-[#4A3540]">{activeDevice.name}</h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      status?.online
                        ? 'bg-[#EFFBF8] text-[#2F8F7B]'
                        : 'bg-[#FFF0F5] text-[#D9467A]'
                    }`}
                  >
                    {status?.online ? <Wifi size={12} /> : <WifiOff size={12} />}
                    <span>{status?.online ? `在线 · ${status.state}` : '离线'}</span>
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#8C6D7D]">
                  {activeDevice.host}
                  {status?.error && <span className="ml-2 text-[#D9467A]">（{status.error}）</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => refreshStatus(activeDevice)}
                  className="flex items-center gap-1 rounded-full border border-[#FFD1E2] bg-white px-3 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFF0F5] cursor-pointer"
                >
                  <RefreshCw size={13} className={polling ? 'animate-spin' : ''} />
                  <span>{en ? 'Refresh' : '刷新'}</span>
                </button>
                <button
                  disabled={!slicedGcodePath || sending}
                  onClick={() => handleUploadPrint(true)}
                  className="kawaii-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Send size={13} />
                  <span>
                    {sending
                      ? en
                        ? 'Uploading…'
                        : '上传中…'
                      : en
                        ? 'Upload & Print Plate'
                        : '发送当前盘并打印'}
                  </span>
                </button>
              </div>
            </div>

            {/* Camera + Progress Grid */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Camera Feed */}
              <div className="kawaii-card overflow-hidden p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-[#FF5C93]">
                  <Camera size={14} />
                  <span>实时监控画面</span>
                </div>
                {activeDevice.webcamUrl ? (
                  <img
                    src={activeDevice.webcamUrl}
                    alt="Printer webcam"
                    className="h-52 w-full rounded-xl bg-[#2A1D24] object-cover"
                  />
                ) : (
                  <div className="flex h-52 flex-col items-center justify-center rounded-xl bg-[#FFF5F8] text-xs text-[#9A7A8B]">
                    <span className="text-3xl">📷</span>
                    <span className="mt-2">未配置摄像头地址</span>
                  </div>
                )}
              </div>

              {/* Job & Speed Controls */}
              <div className="kawaii-card flex flex-col justify-between p-4">
                <div>
                  <div className="text-xs font-extrabold text-[#FF5C93]">📊 打印进度与控制</div>
                  <div className="mt-3 text-xs text-[#6D5260]">
                    当前文件：<span className="font-bold">{status?.currentFile || '空闲中'}</span>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#FFE3ED]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF7AA8] to-[#7DD3C0] transition-all"
                      style={{ width: `${status?.progress ?? 0}%` }}
                    />
                  </div>
                  <div className="mt-1 text-right text-xs font-extrabold text-[#FF5C93]">
                    {status?.progress ?? 0}%
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => runJobAction('pause')}
                      className="flex items-center gap-1 rounded-full bg-[#FFF2D6] px-3.5 py-1.5 text-xs font-bold text-[#8A5A00] hover:brightness-95 cursor-pointer"
                    >
                      <Pause size={13} />
                      <span>暂停</span>
                    </button>
                    <button
                      onClick={() => runJobAction('resume')}
                      className="flex items-center gap-1 rounded-full bg-[#EFFBF8] px-3.5 py-1.5 text-xs font-bold text-[#2F8F7B] hover:brightness-95 cursor-pointer"
                    >
                      <Play size={13} />
                      <span>继续</span>
                    </button>
                    <button
                      onClick={() => runJobAction('cancel')}
                      className="flex items-center gap-1 rounded-full bg-[#FFE3ED] px-3.5 py-1.5 text-xs font-bold text-[#D9467A] hover:brightness-95 cursor-pointer"
                    >
                      <Square size={12} />
                      <span>停止</span>
                    </button>
                    <button
                      onClick={() => runGcode('G28', '已发送归零指令 G28 🏠')}
                      className="flex items-center gap-1 rounded-full border border-[#FFD1E2] bg-white px-3.5 py-1.5 text-xs font-bold text-[#6D5260] hover:bg-[#FFF0F5] cursor-pointer"
                    >
                      <Home size={13} />
                      <span>归零</span>
                    </button>
                  </div>
                </div>

                {/* 4 Speed Modes */}
                <div className="mt-4 border-t border-[#FFE3ED] pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#8C6D7D]">
                    <Gauge size={13} />
                    <span>速度档位 (M220)</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SPEED_MODES.map((m) => (
                      <button
                        key={m.pct}
                        onClick={() =>
                          runGcode(`M220 S${m.pct}`, `Speed → ${en ? m.en : m.zh} ⚡`)
                        }
                        className="rounded-xl border border-[#FFD6E5] bg-[#FFF9FB] py-1.5 text-[11px] font-bold text-[#5C4150] hover:bg-[#FFE3ED] hover:text-[#FF4D8D] cursor-pointer"
                      >
                        {en ? m.en : m.zh}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Temperature Control Card */}
            <div className="kawaii-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-2xl bg-[#FFF5F8] p-4">
                <div>
                  <div className="flex items-center gap-1 text-xs font-bold text-[#FF5C93]">
                    <Thermometer size={14} />
                    <span>喷嘴温度</span>
                  </div>
                  <div className="mt-1 text-2xl font-black text-[#4A3540]">
                    {status?.nozzleTemp ?? 0}°C
                    <span className="ml-1 text-xs font-semibold text-[#8C6D7D]">
                      / {status?.nozzleTarget ?? 0}°C
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={nozzleInput}
                    onChange={(e) => setNozzleInput(Number(e.target.value))}
                    className="kawaii-input w-16 px-2 py-1 text-center text-xs font-bold"
                  />
                  <button
                    onClick={() =>
                      runGcode(`M104 S${nozzleInput}`, `喷嘴目标温度已设为 ${nozzleInput}°C 🔥`)
                    }
                    className="kawaii-btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    设置
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#EFFBF8] p-4">
                <div>
                  <div className="flex items-center gap-1 text-xs font-bold text-[#2F8F7B]">
                    <Thermometer size={14} />
                    <span>热床温度</span>
                  </div>
                  <div className="mt-1 text-2xl font-black text-[#4A3540]">
                    {status?.bedTemp ?? 0}°C
                    <span className="ml-1 text-xs font-semibold text-[#8C6D7D]">
                      / {status?.bedTarget ?? 0}°C
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={bedInput}
                    onChange={(e) => setBedInput(Number(e.target.value))}
                    className="kawaii-input w-16 px-2 py-1 text-center text-xs font-bold"
                  />
                  <button
                    onClick={() =>
                      runGcode(`M140 S${bedInput}`, `热床目标温度已设为 ${bedInput}°C 🌡️`)
                    }
                    className="kawaii-btn-mint px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    设置
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
