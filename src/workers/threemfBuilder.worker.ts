import JSZip from 'jszip'

export interface WorkerMeshInput {
  id: string
  name: string
  positions: Float32Array // non-indexed triangle vertices, already in Z-up resting at Z=0
  tx: number
  ty: number
  tz: number
  rawStlBytes?: Uint8Array // optional embedded STL for lossless PPPINKSlicer project restore
  overrides?: {
    perimeters?: number
    fillDensity?: number
    fillPattern?: string
    supportMaterial?: boolean
  }
}

export interface ThreeMfWorkerRequest {
  meshes: WorkerMeshInput[]
  projectMetadataJson?: string
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="stl" ContentType="application/sla" />
</Types>`

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`

function buildSingleObjectXml(objectId: number, mesh: WorkerMeshInput): { objectXml: string; itemXml: string } {
  const { positions, name, tx, ty, tz } = mesh
  // Fast integer-quantized spatial hash (0.001mm precision) instead of slow float toFixed() keys
  const vertMap = new Map<string, number>()
  const vertices: string[] = []
  const triangles: string[] = []

  const getIdx = (x: number, y: number, z: number): number => {
    const qx = Math.round(x * 1000)
    const qy = Math.round(y * 1000)
    const qz = Math.round(z * 1000)
    const key = `${qx}_${qy}_${qz}`
    const found = vertMap.get(key)
    if (found !== undefined) return found
    const idx = vertices.length
    vertMap.set(key, idx)
    vertices.push(`<vertex x="${(qx / 1000).toFixed(3)}" y="${(qy / 1000).toFixed(3)}" z="${(qz / 1000).toFixed(3)}" />`)
    return idx
  }

  const triCount = Math.floor(positions.length / 9)
  for (let i = 0; i < triCount; i++) {
    const b = i * 9
    const v1 = getIdx(positions[b], positions[b + 1], positions[b + 2])
    const v2 = getIdx(positions[b + 3], positions[b + 4], positions[b + 5])
    const v3 = getIdx(positions[b + 6], positions[b + 7], positions[b + 8])
    if (v1 !== v2 && v2 !== v3 && v1 !== v3) {
      triangles.push(`<triangle v1="${v1}" v2="${v2}" v3="${v3}" />`)
    }
  }

  const objectXml =
    `    <object id="${objectId}" name="${escapeXml(name)}" type="model">\n` +
    `      <mesh>\n` +
    `        <vertices>\n          ${vertices.join('\n          ')}\n        </vertices>\n` +
    `        <triangles>\n          ${triangles.join('\n          ')}\n        </triangles>\n` +
    `      </mesh>\n` +
    `    </object>`

  const itemXml = `    <item objectid="${objectId}" transform="1 0 0 0 1 0 0 0 1 ${tx.toFixed(3)} ${ty.toFixed(3)} ${tz.toFixed(3)}" />`
  return { objectXml, itemXml }
}

self.onmessage = async (ev: MessageEvent<ThreeMfWorkerRequest>) => {
  const { meshes, projectMetadataJson } = ev.data
  const objectsXml: string[] = []
  const itemsXml: string[] = []

  const zip = new JSZip()
  zip.file('[Content_Types].xml', CONTENT_TYPES_XML)
  zip.file('_rels/.rels', ROOT_RELS_XML)

  if (projectMetadataJson) {
    zip.file('Metadata/pppink_project.json', projectMetadataJson)
  }

  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i]
    const { objectXml, itemXml } = buildSingleObjectXml(i + 1, m)
    objectsXml.push(objectXml)
    itemsXml.push(itemXml)
    if (m.rawStlBytes) {
      zip.file(`Models/${m.id}.stl`, m.rawStlBytes)
    }
  }

  // Embed PrusaSlicer native per-object override config (Metadata/Slic3r_PE_model.config) when any object has overrides
  const hasAnyOverrides = meshes.some((m) => m.overrides && Object.keys(m.overrides).length > 0)
  if (hasAnyOverrides) {
    const objConfigs = meshes.map((m, idx) => {
      const metaLines: string[] = [
        `    <metadata type="object" key="name" value="${escapeXml(m.name)}" />`
      ]
      if (m.overrides?.perimeters !== undefined) {
        metaLines.push(
          `    <metadata type="object" key="perimeters" value="${Math.max(1, Math.round(m.overrides.perimeters))}" />`
        )
      }
      if (m.overrides?.fillDensity !== undefined) {
        metaLines.push(
          `    <metadata type="object" key="fill_density" value="${Math.min(100, Math.max(0, m.overrides.fillDensity))}%" />`
        )
      }
      if (m.overrides?.fillPattern !== undefined) {
        metaLines.push(
          `    <metadata type="object" key="fill_pattern" value="${escapeXml(m.overrides.fillPattern)}" />`
        )
      }
      if (m.overrides?.supportMaterial !== undefined) {
        metaLines.push(
          `    <metadata type="object" key="support_material" value="${m.overrides.supportMaterial ? 1 : 0}" />`
        )
      }
      return `  <object id="${idx + 1}" instances_count="1">\n${metaLines.join('\n')}\n  </object>`
    })
    const modelConfigXml =
      `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${objConfigs.join('\n')}\n</config>`
    zip.file('Metadata/Slic3r_PE_model.config', modelConfigXml)
  }

  const modelDoc =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n` +
    `  <metadata name="Application">PPPINKSlicer</metadata>\n` +
    `  <resources>\n${objectsXml.join('\n')}\n  </resources>\n` +
    `  <build>\n${itemsXml.join('\n')}\n  </build>\n` +
    `</model>`

  zip.file('3D/3dmodel.model', modelDoc)
  const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' })
  ;(self as unknown as Worker).postMessage({ base64 })
}
