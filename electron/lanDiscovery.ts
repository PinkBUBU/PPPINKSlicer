import dgram from 'dgram'
import os from 'os'
import type { DiscoveredPrinter, PrinterProtocol } from './shared.ts'

const MDNS_ADDR = '224.0.0.251'
const MDNS_PORT = 5353

const DEFAULT_SERVICES = [
  '_moonraker._tcp.local',
  '_octoprint._tcp.local',
  '_http._tcp.local'
]

function encodeDnsName(name: string): Buffer {
  const parts = name
    .replace(/\.$/, '')
    .split('.')
    .filter(Boolean)
  const chunks: Buffer[] = []
  for (const part of parts) {
    const b = Buffer.from(part, 'utf-8')
    chunks.push(Buffer.from([b.length]), b)
  }
  chunks.push(Buffer.from([0]))
  return Buffer.concat(chunks)
}

/**
 * Builds a standard RFC 6762 / 6763 mDNS PTR query packet for the given DNS-SD service names.
 */
export function buildMdnsQuery(services: string[] = DEFAULT_SERVICES): Buffer {
  const header = Buffer.alloc(12)
  header.writeUInt16BE(0, 0) // ID = 0 for mDNS
  header.writeUInt16BE(0, 2) // Standard query flags
  header.writeUInt16BE(services.length, 4) // QDCOUNT
  header.writeUInt16BE(0, 6) // ANCOUNT
  header.writeUInt16BE(0, 8) // NSCOUNT
  header.writeUInt16BE(0, 10) // ARCOUNT

  const questions: Buffer[] = []
  for (const svc of services) {
    const qname = encodeDnsName(svc)
    const tail = Buffer.alloc(4)
    tail.writeUInt16BE(12, 0) // QTYPE = PTR (12)
    tail.writeUInt16BE(1, 2) // QCLASS = IN (1)
    questions.push(qname, tail)
  }
  return Buffer.concat([header, ...questions])
}

function readDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = []
  let pos = offset
  let jumped = false
  let nextOffset = offset
  let guard = 0

  while (pos < buf.length && guard < 64) {
    guard++
    const len = buf[pos]
    if (len === 0) {
      if (!jumped) nextOffset = pos + 1
      break
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) break
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1]
      if (!jumped) nextOffset = pos + 2
      jumped = true
      pos = ptr
      continue
    }
    pos += 1
    if (pos + len > buf.length) break
    labels.push(buf.subarray(pos, pos + len).toString('utf-8'))
    pos += len
    if (!jumped) nextOffset = pos
  }

  return { name: labels.join('.'), nextOffset }
}

export interface ParsedMdnsRecords {
  ptrs: Array<{ service: string; instance: string }>
  srvs: Array<{ instance: string; port: number; target: string }>
  txts: Array<{ instance: string; entries: string[] }>
  aRecords: Array<{ host: string; ip: string }>
}

/**
 * Parses an mDNS/DNS response buffer and extracts PTR, SRV, TXT, and A records.
 */
export function parseMdnsResponse(buf: Buffer): ParsedMdnsRecords {
  const result: ParsedMdnsRecords = { ptrs: [], srvs: [], txts: [], aRecords: [] }
  if (buf.length < 12) return result

  const qdCount = buf.readUInt16BE(4)
  const anCount = buf.readUInt16BE(6)
  const nsCount = buf.readUInt16BE(8)
  const arCount = buf.readUInt16BE(10)

  let pos = 12
  // Skip questions
  for (let i = 0; i < qdCount && pos < buf.length; i++) {
    const q = readDnsName(buf, pos)
    pos = q.nextOffset + 4 // QTYPE + QCLASS
  }

  const totalRr = anCount + nsCount + arCount
  for (let i = 0; i < totalRr && pos + 10 <= buf.length; i++) {
    const rrName = readDnsName(buf, pos)
    pos = rrName.nextOffset
    if (pos + 10 > buf.length) break

    const type = buf.readUInt16BE(pos)
    const rdLen = buf.readUInt16BE(pos + 8)
    pos += 10
    if (pos + rdLen > buf.length) break

    const rdataStart = pos
    if (type === 12) {
      // PTR
      const ptr = readDnsName(buf, rdataStart)
      result.ptrs.push({ service: rrName.name.toLowerCase(), instance: ptr.name })
    } else if (type === 33 && rdLen >= 6) {
      // SRV
      const port = buf.readUInt16BE(rdataStart + 4)
      const target = readDnsName(buf, rdataStart + 6).name
      result.srvs.push({ instance: rrName.name, port, target: target.toLowerCase() })
    } else if (type === 16) {
      // TXT
      const entries: string[] = []
      let p = rdataStart
      const end = rdataStart + rdLen
      while (p < end) {
        const l = buf[p++]
        if (p + l > end) break
        if (l > 0) entries.push(buf.subarray(p, p + l).toString('utf-8'))
        p += l
      }
      result.txts.push({ instance: rrName.name, entries })
    } else if (type === 1 && rdLen === 4) {
      // A (IPv4)
      const ip = `${buf[rdataStart]}.${buf[rdataStart + 1]}.${buf[rdataStart + 2]}.${buf[rdataStart + 3]}`
      result.aRecords.push({ host: rrName.name.toLowerCase(), ip })
    }

    pos = rdataStart + rdLen
  }

  return result
}

function inferProtocol(
  instance: string,
  service: string,
  port: number,
  txt: string[]
): PrinterProtocol | null {
  const hay = `${instance} ${service} ${txt.join(' ')}`.toLowerCase()
  if (
    service.includes('_moonraker.') ||
    port === 7125 ||
    hay.includes('moonraker') ||
    hay.includes('klipper') ||
    hay.includes('mainsail') ||
    hay.includes('fluidd')
  ) {
    return 'moonraker'
  }
  if (service.includes('_octoprint.') || hay.includes('octoprint') || hay.includes('octopi')) {
    return 'octoprint'
  }
  if (hay.includes('prusalink') || hay.includes('prusa')) {
    return 'prusalink'
  }
  return null
}

/**
 * Discovers Moonraker (Klipper), OctoPrint, and PrusaLink printers on the local network via mDNS.
 */
export async function discoverLanPrinters(timeoutMs = 2500): Promise<DiscoveredPrinter[]> {
  return new Promise((resolve) => {
    const ptrMap = new Map<string, string>() // instance -> service
    const srvMap = new Map<string, { port: number; target: string }>()
    const txtMap = new Map<string, string[]>()
    const aMap = new Map<string, string>() // hostname -> ipv4
    const fallbackIpMap = new Map<string, string>() // instance -> sender IP

    let socket: dgram.Socket | null = null
    let finished = false

    const finish = () => {
      if (finished) return
      finished = true
      try {
        socket?.close()
      } catch {
        // ignore
      }

      const found = new Map<string, DiscoveredPrinter>()
      for (const [instance, srv] of srvMap.entries()) {
        const service = ptrMap.get(instance) ?? ''
        const txt = txtMap.get(instance) ?? []
        const protocol = inferProtocol(instance, service, srv.port, txt)
        if (!protocol) continue

        const ip = aMap.get(srv.target) ?? fallbackIpMap.get(instance)
        if (!ip) continue

        const port = srv.port || (protocol === 'moonraker' ? 7125 : 80)
        const host = port === 80 ? `http://${ip}` : `http://${ip}:${port}`
        const cleanName = instance.split('.')[0] || `${protocol.toUpperCase()} (${ip})`

        found.set(host, {
          name: cleanName,
          protocol,
          host,
          ip,
          port,
          source: 'mdns'
        })
      }

      resolve(Array.from(found.values()))
    }

    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })

      socket.on('error', () => {
        finish()
      })

      socket.on('message', (msg, rinfo) => {
        try {
          const parsed = parseMdnsResponse(msg)
          for (const p of parsed.ptrs) {
            ptrMap.set(p.instance, p.service)
            fallbackIpMap.set(p.instance, rinfo.address)
          }
          for (const s of parsed.srvs) {
            srvMap.set(s.instance, { port: s.port, target: s.target })
            fallbackIpMap.set(s.instance, rinfo.address)
          }
          for (const t of parsed.txts) {
            txtMap.set(t.instance, t.entries)
          }
          for (const a of parsed.aRecords) {
            aMap.set(a.host, a.ip)
          }
        } catch {
          // ignore malformed packets
        }
      })

      socket.bind(0, () => {
        const query = buildMdnsQuery(DEFAULT_SERVICES)
        // Collect all non-internal IPv4 interfaces so multi-NIC Windows machines (WSL/Hyper-V/VPN) still broadcast on physical LANs
        const ipv4Ifaces: string[] = []
        const nets = os.networkInterfaces()
        for (const list of Object.values(nets)) {
          for (const info of list ?? []) {
            if (info.family === 'IPv4' && !info.internal && info.address) {
              ipv4Ifaces.push(info.address)
            }
          }
        }

        const sendAll = () => {
          if (finished || !socket) return
          try {
            socket.setMulticastTTL(255)
          } catch {
            // ignore
          }
          if (ipv4Ifaces.length > 0) {
            for (const addr of ipv4Ifaces) {
              try {
                socket.setMulticastInterface(addr)
                socket.send(query, 0, query.length, MDNS_PORT, MDNS_ADDR)
              } catch {
                // ignore restricted/virtual interface errors
              }
            }
          } else {
            try {
              socket.send(query, 0, query.length, MDNS_PORT, MDNS_ADDR)
            } catch {
              // ignore
            }
          }
        }

        sendAll()
        setTimeout(sendAll, 600)
      })

      setTimeout(finish, timeoutMs)
    } catch {
      finish()
    }
  })
}
