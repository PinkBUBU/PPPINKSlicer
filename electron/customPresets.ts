import fs from 'fs'
import path from 'path'
import type { FilamentPreset, ProcessSettings } from './shared'

function readJsonList<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return []
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeJsonList<T>(filePath: string, list: T[]): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(list, null, 2), 'utf-8')
}

export function loadCustomFilaments(userDataDir: string): FilamentPreset[] {
  return readJsonList<FilamentPreset>(path.join(userDataDir, 'custom-filaments.json'))
}

export function saveCustomFilaments(userDataDir: string, list: FilamentPreset[]): void {
  writeJsonList(path.join(userDataDir, 'custom-filaments.json'), list)
}

export function loadCustomProcesses(userDataDir: string): ProcessSettings[] {
  return readJsonList<ProcessSettings>(path.join(userDataDir, 'custom-processes.json'))
}

export function saveCustomProcesses(userDataDir: string, list: ProcessSettings[]): void {
  writeJsonList(path.join(userDataDir, 'custom-processes.json'), list)
}
