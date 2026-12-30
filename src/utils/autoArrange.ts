import type { PlateModel } from '../../electron/shared'
import { getRotatedModelBounds } from './geometryBounds.ts'

export interface ArrangeResult {
  plates: PlateModel[][]
}

/**
 * 2D shelf bin-packing for 3D print build plates using exact asymmetric rotated footprints.
 * Compensates for asymmetric center shift after X/Y rotation so parts never overlap or drift.
 */
export function arrangeModelsAcrossPlates(
  models: PlateModel[],
  bedWidth: number,
  bedDepth: number,
  gap = 8,
  edgeMargin = 10
): ArrangeResult {
  const usableW = Math.max(40, bedWidth - edgeMargin * 2)
  const usableD = Math.max(40, bedDepth - edgeMargin * 2)

  const withFootprint = models.map((model) => {
    const b = getRotatedModelBounds(model)
    return {
      model,
      w: Math.max(5, b.width),
      d: Math.max(5, b.depth),
      minX: b.minX,
      minYBed: b.minYBed
    }
  })

  // Sort largest rotated footprint first for tighter packing
  withFootprint.sort((a, b) => b.w * b.d - a.w * a.d)

  const plates: PlateModel[][] = []
  let currentPlate: Array<{
    model: PlateModel
    x: number
    y: number
    w: number
    d: number
    minX: number
    minYBed: number
  }> = []
  let cursorX = 0
  let cursorY = 0
  let rowHeight = 0

  const flushPlate = () => {
    if (currentPlate.length === 0) return
    let maxX = 0
    let maxY = 0
    for (const item of currentPlate) {
      maxX = Math.max(maxX, item.x + item.w)
      maxY = Math.max(maxY, item.y + item.d)
    }
    const offsetX = maxX / 2
    const offsetY = maxY / 2

    plates.push(
      currentPlate.map((item) => ({
        ...item.model,
        // Place model so its actual rotated left/bottom edge lands at (item.x - offsetX, item.y - offsetY)
        position: [
          +(item.x - offsetX - item.minX).toFixed(1),
          +(item.y - offsetY - item.minYBed).toFixed(1),
          0
        ]
      }))
    )
    currentPlate = []
    cursorX = 0
    cursorY = 0
    rowHeight = 0
  }

  for (const item of withFootprint) {
    if (cursorX > 0 && cursorX + item.w > usableW) {
      cursorX = 0
      cursorY += rowHeight + gap
      rowHeight = 0
    }

    if (cursorY > 0 && cursorY + item.d > usableD) {
      flushPlate()
    }

    currentPlate.push({ ...item, x: cursorX, y: cursorY })
    cursorX += item.w + gap
    rowHeight = Math.max(rowHeight, item.d)
  }

  flushPlate()
  return { plates }
}
