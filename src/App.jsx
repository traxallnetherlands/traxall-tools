import { useRef, useState } from 'react'
import logo from './assets/logo-traxall-tools.png'
import rdwIcon from './assets/icon-rdw-datacheck.png'
import fleetIcon from './assets/icon-vloot-analyse-intern.png'
import invoiceIcon from './assets/icon-factuurcontrole.png'
import costsIcon from './assets/icon-kostenrapportage.png'
import deductionsIcon from './assets/icon-inhoudingen.png'
import changesIcon from './assets/icon-mutatierapportage.png'
import countsIcon from './assets/icon-aantallen-voor-facturen.png'
import vatIcon from './assets/icon-btw-correctie.png'
import matrixIcon from './assets/icon-contractwijziging-matrixcontrole.png'
import mileageIcon from './assets/icon-update-kilometerstanden.png'
import guidesIcon from './assets/icon-handleidingen.png'
import './App.css'

const uploads = [
  { key: 'fullFleet', label: 'Full Fleetoverview', accept: '.xlsx,.xls' },
  { key: 'fleetOverview', label: 'Fleetoverview', accept: '.xlsx,.xls' },
  { key: 'costExport', label: 'Kostenexport', accept: '.xlsx,.xls' },
  { key: 'vehicleHistory', label: 'Voertuighistoriek', accept: '.xlsx,.xls' },
  { key: 'contractRecalculations', label: 'Contractherberekeningen', accept: '.xlsx,.xls' },
  { key: 'payroll', label: 'Payrollfile', accept: '.xlsx,.xls' },
  { key: 'invoiceTemplate', label: 'Template Klanten Facturatie', accept: '.xlsx,.xls,.csv' },
  { key: 'vehiclesFile', label: 'Véhicules Bestand', accept: '.xlsx,.xls,.csv' },
  { key: 'lastYearCosts', label: 'Kosten vorig jaar', accept: '.xlsx,.xls' },
  { key: 'currentYearCosts', label: 'Kosten huidig jaar', accept: '.xlsx,.xls' },
  { key: 'vehicleList', label: 'Lijst voertuigen', accept: '.xlsx,.xls' },
  { key: 'invoiceOverview', label: 'Facturenoverzicht', accept: '.xlsx,.xls,.xlsm' },
  { key: 'matrixPdf', label: 'Matrix PDF', accept: '.pdf' },
]

const tools = [
  {
    id: 'rdw-datacheck',
    label: 'RDW Datacheck',
    icon: rdwIcon,
    required: [{ label: 'Full Fleetoverview of Fleetoverview', anyOf: ['fullFleet', 'fleetOverview'] }],
    fileInputs: { fullFleet: '#fleetFile' },
    fileFallbacks: { fullFleet: ['fleetOverview'] },
    hideUploads: ['#fleetDrop'],
  },
  {
    id: 'vloot-analyse-intern',
    label: 'Vloot Analyse Intern',
    icon: fleetIcon,
    required: [
      { label: 'Full Fleetoverview (checks)', anyOf: ['fullFleet'] },
      { label: 'Fleetoverview (Vloot Audit/Payroll)', anyOf: ['fleetOverview'] },
      { label: 'Payrollfile (Payroll)', anyOf: ['payroll'] },
    ],
    fileInputs: { fullFleet: '#file', fleetOverview: '#fleetFile', payroll: '#payrollFile' },
    hideUploads: ['#fullDropZone', '#fleetDropZone', '#payrollDropZone'],
  },
  {
    id: 'factuurcontrole',
    label: 'Factuurcontrole',
    icon: invoiceIcon,
    required: [
      { label: 'Kostenexport', anyOf: ['costExport'] },
      { label: 'Full Fleetoverview', anyOf: ['fullFleet'] },
    ],
    fileInputs: { costExport: '#accFile', fullFleet: '#fleetFile' },
    hideUploads: ['.files-card'],
  },
  {
    id: 'kostenrapportagev0.1',
    label: 'Kostenrapportage',
    icon: costsIcon,
    required: [
      { label: 'Kosten vorig jaar', anyOf: ['lastYearCosts'] },
      { label: 'Kosten huidig jaar', anyOf: ['currentYearCosts'] },
    ],
    fileInputs: { lastYearCosts: '#prev', currentYearCosts: '#cur' },
    hideUploads: ['label.upload'],
  },
  {
    id: 'inhoudingen',
    label: 'Inhoudingen',
    icon: deductionsIcon,
    required: [{ label: 'Facturenoverzicht', anyOf: ['invoiceOverview'] }],
    fileInputs: { invoiceOverview: '#fileInput' },
    hideUploads: ['#uploadZone', '#fileInfo'],
  },
  {
    id: 'mutatierapportage',
    label: 'Mutatierapportage',
    icon: changesIcon,
    required: [
      { label: 'Voertuighistoriek', anyOf: ['vehicleHistory'] },
      { label: 'Contractherberekeningen', anyOf: ['contractRecalculations'] },
      { label: 'Full Fleetoverview', anyOf: ['fullFleet'] },
    ],
    fileInputs: {
      vehicleHistory: '#movementFile',
      contractRecalculations: '#recalcFile',
      fullFleet: '#fleetFile',
    },
    hideUploads: ['.uploads'],
  },
  {
    id: 'aantallenvoorfacturen',
    label: 'Aantallen voor facturen',
    icon: countsIcon,
    required: [
      { label: 'Template Klanten Facturatie', anyOf: ['invoiceTemplate'] },
      { label: 'Véhicules Bestand', anyOf: ['vehiclesFile'] },
    ],
    fileInputs: { invoiceTemplate: '#file-template', vehiclesFile: '#file-vehicules' },
    hideUploads: ['.upload-section'],
  },
  {
    id: 'btw-correctie',
    label: 'BTW-correctie',
    icon: vatIcon,
    required: [{ label: 'Full Fleetoverview', anyOf: ['fullFleet'] }],
    fileInputs: { fullFleet: '#file' },
    hideUploads: ['#drop'],
  },
  {
    id: 'contractwijziging-matrixcontrole',
    label: 'Contractwijziging Matrixcontrole',
    icon: matrixIcon,
    required: [
      { label: 'Matrix PDF (of gebruik handmatige invoer)', anyOf: ['matrixPdf'], optional: true },
    ],
    fileInputs: { matrixPdf: '#pdfInput' },
    hideUploads: ['#pdfSourcePanel .dropzone'],
  },
  {
    id: 'update-kilometerstanden',
    label: 'Update kilometerstanden',
    icon: mileageIcon,
    required: [{ label: 'Lijst voertuigen', anyOf: ['vehicleList'] }],
    fileInputs: { vehicleList: '#vehicleFile' },
    hideUploads: ['#dropzone'],
  },
  {
    id: 'handleidingen',
    label: 'Handleidingen',
    icon: guidesIcon,
    required: [],
    fileInputs: {},
    hideUploads: [],
  },
]

const uploadByKey = new Map(uploads.map((upload) => [upload.key, upload]))
const rdwResponses = new Map()
const pendingRdwResponses = new Map()
const rdwDatasetRows = new Map()
const rdwCacheLifetime = 30 * 60 * 1000

function rdwCacheKey(parsed) {
  const params = [...parsed.searchParams.entries()]
    .sort(([keyA, valueA], [keyB, valueB]) => keyA.localeCompare(keyB) || valueA.localeCompare(valueB))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')
  return `rdw:${parsed.origin}${parsed.pathname}?${params}`
}

function parsePlateFilter(url) {
  const directPlate = url.searchParams.get('kenteken')
  if (directPlate) {
    const plate = directPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase()
    return plate ? { type: 'direct', plates: [plate] } : null
  }

  const where = url.searchParams.get('$where') || ''
  const inMatch = where.match(/^\s*kenteken\s+in\s*\(([^)]*)\)\s*$/i)
  if (inMatch) {
    const plates = [...inMatch[1].matchAll(/['"]([^'"]+)['"]/g)]
      .map((match) => match[1].replace(/[^A-Z0-9]/gi, '').toUpperCase())
      .filter(Boolean)
    if (plates.length) return { type: 'where', plates: [...new Set(plates)] }
  }

  const equalsMatch = where.match(/^\s*kenteken\s*=\s*['"]?([A-Z0-9-]+)['"]?\s*$/i)
  if (equalsMatch) {
    return {
      type: 'where',
      plates: [equalsMatch[1].replace(/[^A-Z0-9]/gi, '').toUpperCase()],
    }
  }

  return null
}

function cachedPlateRows(dataset, plate) {
  const row = rdwDatasetRows.get(dataset)?.get(plate)
  return row && Date.now() - row.createdAt < rdwCacheLifetime ? row.rows : null
}

async function sharedPlateQuery(url, options, dataset, query) {
  let datasetCache = rdwDatasetRows.get(dataset)
  if (!datasetCache) {
    datasetCache = new Map()
    rdwDatasetRows.set(dataset, datasetCache)
  }

  const missing = query.plates.filter((plate) => !cachedPlateRows(dataset, plate))
  if (missing.length) {
    const upstreamUrl = new URL(url)
    const selectedFields = upstreamUrl.searchParams.get('$select')
    upstreamUrl.searchParams.delete('$select')
    upstreamUrl.searchParams.set('$limit', '50000')

    if (query.type === 'direct') {
      upstreamUrl.searchParams.set('kenteken', missing[0])
    } else {
      upstreamUrl.searchParams.delete('kenteken')
      const filter = missing.length === 1
        ? `kenteken='${missing[0]}'`
        : `kenteken in (${missing.map((plate) => `'${plate}'`).join(',')})`
      upstreamUrl.searchParams.set('$where', filter)
    }

    const response = await window.fetch(upstreamUrl.toString(), options)
    if (!response.ok) return response
    const rows = await response.json()
    if (!Array.isArray(rows)) {
      throw new Error(`Ongeldig RDW-antwoord voor dataset ${dataset}.`)
    }

    const recordsByPlate = new Map(missing.map((plate) => [plate, []]))
    for (const row of rows) {
      const plate = String(row.kenteken || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()
      if (recordsByPlate.has(plate)) recordsByPlate.get(plate).push(row)
    }
    if (missing.length === 1 && rows.length && !recordsByPlate.get(missing[0]).length) {
      recordsByPlate.set(missing[0], rows)
    }

    for (const [plate, plateRows] of recordsByPlate) {
      datasetCache.set(plate, { rows: plateRows, createdAt: Date.now() })
    }

    if (selectedFields) {
      const fields = selectedFields.split(',').map((field) => field.trim())
      const projected = query.plates.flatMap((plate) => cachedPlateRows(dataset, plate) || [])
        .map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])))
      return Response.json(projected)
    }
  }

  const rows = query.plates.flatMap((plate) => cachedPlateRows(dataset, plate) || [])
  const fields = url.searchParams.get('$select')
  const output = fields
    ? rows.map((row) => Object.fromEntries(fields.split(',').map((field) => {
      const name = field.trim()
      return [name, row[name]]
    })))
    : rows
  return Response.json(output)
}

async function sharedRdwFetch(url, options) {
  const parsed = new URL(url, window.location.href)
  const dataset = parsed.pathname.match(/\/resource\/([^/.]+)\.json/i)?.[1]
  const plateQuery = dataset && parsePlateFilter(parsed)
  if (plateQuery) {
    return sharedPlateQuery(parsed.toString(), options, dataset, plateQuery)
  }

  const key = rdwCacheKey(parsed)
  const cached = rdwResponses.get(key)
  if (cached && Date.now() - cached.createdAt < rdwCacheLifetime) {
    return new Response(cached.body.slice(0), {
      status: cached.status,
      statusText: cached.statusText,
      headers: cached.headers,
    })
  }

  let request = pendingRdwResponses.get(key)
  if (!request) {
    request = (async () => {
      const response = await window.fetch(parsed.toString(), options)
      const result = {
        body: await response.clone().text(),
        status: response.status,
        statusText: response.statusText,
        headers: [...response.headers.entries()],
      }

      if (response.ok) {
        rdwResponses.set(key, { ...result, createdAt: Date.now() })
      }
      return result
    })()
    pendingRdwResponses.set(key, request)
    request.then(
      () => pendingRdwResponses.delete(key),
      () => pendingRdwResponses.delete(key),
    )
  }

  const result = await request
  return new Response(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers: result.headers,
  })
}

function fileTargetsForUpload(tool, slotKey, files) {
  if (tool.fileInputs[slotKey]) {
    return tool.fileInputs[slotKey]
  }

  for (const [targetKey, alternatives] of Object.entries(tool.fileFallbacks || {})) {
    if (alternatives.includes(slotKey) && !files[targetKey]) {
      return tool.fileInputs[targetKey]
    }
  }

  return null
}

function assignFileToFrame(tool, slotKey, file, files) {
  const frameWindow = document.querySelector('#tool-frame')?.contentWindow
  const selector = fileTargetsForUpload(tool, slotKey, files)
  if (!frameWindow || !selector) return

  const input = frameWindow.document.querySelector(selector)
  if (!(input instanceof frameWindow.HTMLInputElement)) {
    throw new Error(`${tool.label}: uploadveld ${selector} is niet beschikbaar.`)
  }

  const transfer = new frameWindow.DataTransfer()
  transfer.items.add(file)
  input.files = transfer.files
  input.dispatchEvent(new frameWindow.Event('change', { bubbles: true }))
}

function installFrameBridge(frameWindow, tool) {
  const document = frameWindow.document
  let overrides = document.getElementById('traxall-app-overrides')
  if (!overrides) {
    overrides = document.createElement('style')
    overrides.id = 'traxall-app-overrides'
    document.head.append(overrides)
  }

  const hideUploadRules = tool.hideUploads.length
    ? `${tool.hideUploads.join(', ')} { display: none !important; }`
    : ''
  overrides.textContent = `
    html, body { min-height: 100%; }
    body { margin: 0 !important; padding: 14px !important; background: #f3f6fa !important; }
    .tools-back-link, .back, #brandHeader, .header-space, header.header,
    section.box.brand, body > .header, .wrapper > header.header, .top-title-row {
      display: none !important;
    }
    ${hideUploadRules}
  `

  const originalFetch = frameWindow.fetch.bind(frameWindow)
  frameWindow.fetch = (input, options) => {
    const url = typeof input === 'string' ? input : input.url
    if (new URL(url, frameWindow.location.href).hostname === 'opendata.rdw.nl') {
      return sharedRdwFetch(url, options)
    }
    return originalFetch(input, options)
  }
}

function requiredUploadStatus(requirement, files) {
  return requirement.anyOf.some((key) => files[key])
}

function App() {
  const [activeTool, setActiveTool] = useState(tools[0])
  const [files, setFiles] = useState({})
  const [frameStatus, setFrameStatus] = useState('')
  const loadedTool = useRef(null)

  function chooseFile(slotKey, file) {
    const upload = uploadByKey.get(slotKey)
    if (!upload || !file) return

    const allowedExtensions = upload.accept.split(',').map((extension) => extension.trim().toLowerCase())
    const fileName = file.name.toLowerCase()
    if (!allowedExtensions.some((extension) => fileName.endsWith(extension))) {
      setFrameStatus(`${upload.label}: bestandstype niet toegestaan (${upload.accept}).`)
      return
    }

    const nextFiles = { ...files, [slotKey]: file }
    setFiles(nextFiles)
    setFrameStatus('')

    if (loadedTool.current === activeTool.id) {
      try {
        assignFileToFrame(activeTool, slotKey, file, nextFiles)
      } catch (error) {
        setFrameStatus(error.message)
      }
    }
  }

  function handleFrameLoad() {
    const frameWindow = document.querySelector('#tool-frame')?.contentWindow
    if (!frameWindow) return

    try {
      installFrameBridge(frameWindow, activeTool)
      loadedTool.current = activeTool.id

      for (const slotKey of Object.keys(activeTool.fileInputs)) {
        const file = files[slotKey]
          || (activeTool.fileFallbacks?.[slotKey] || []).map((key) => files[key]).find(Boolean)
        if (file) assignFileToFrame(activeTool, slotKey, file, files)
      }
      setFrameStatus('')
    } catch (error) {
      setFrameStatus(error.message)
    }
  }

  function selectTool(tool) {
    if (tool.id === activeTool.id) return
    loadedTool.current = null
    setFrameStatus('')
    setActiveTool(tool)
  }

  function handleUploadChange(slotKey, event) {
    const file = event.target.files?.[0]
    chooseFile(slotKey, file)
    event.target.value = ''
  }

  function handleDrop(slotKey, event) {
    event.preventDefault()
    chooseFile(slotKey, event.dataTransfer.files?.[0])
  }

  const frameSrc = `${import.meta.env.BASE_URL}tools/${activeTool.id}/index.html`

  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <a className="sidebar-brand" href="./" aria-label="TraXall Tools App">
          <img src={logo} alt="TraXall Tools" />
        </a>
        <nav className="tool-nav" aria-label="Tools">
          {tools.map((tool) => (
            <button
              className={`tool-nav-item${activeTool.id === tool.id ? ' active' : ''}`}
              key={tool.id}
              type="button"
              title={tool.label}
              aria-current={activeTool.id === tool.id ? 'page' : undefined}
              onClick={() => selectTool(tool)}
            >
              <img src={tool.icon} alt="" />
              <span>{tool.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">TraXall Tools App</div>
      </aside>

      <main className="workspace-main">
        <header className="shared-files">
          <div className="shared-files-heading">
            <div>
              <h1>Bestanden</h1>
              <p>Upload een bestand één keer; de relevante tools gebruiken dezelfde selectie.</p>
            </div>
            <span className="local-files-note">Bestanden blijven lokaal in deze browser</span>
          </div>
          <div className="upload-grid">
            {uploads.map((upload) => (
              <label
                className={`upload-slot${files[upload.key] ? ' has-file' : ''}`}
                key={upload.key}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => handleDrop(upload.key, event)}
              >
                <span className="upload-symbol" aria-hidden="true">+</span>
                <span className="upload-copy">
                  <strong>{upload.label}</strong>
                  <small>{files[upload.key]?.name || 'Bestand kiezen'}</small>
                </span>
                <input
                  type="file"
                  accept={upload.accept}
                  aria-label={`Upload ${upload.label}`}
                  onChange={(event) => handleUploadChange(upload.key, event)}
                />
              </label>
            ))}
          </div>
        </header>

        <section className="active-tool-bar" aria-label={`Benodigde bestanden voor ${activeTool.label}`}>
          <div className="active-tool-title">
            <img src={activeTool.icon} alt="" />
            <h2>{activeTool.label}</h2>
          </div>
          <div className="required-files">
            <strong>Benodigde bestanden:</strong>
            {activeTool.required.length ? activeTool.required.map((requirement) => (
              <span
                className={`required-file${requiredUploadStatus(requirement, files) ? ' ready' : ''}`}
                key={requirement.label}
              >
                <span aria-hidden="true">{requiredUploadStatus(requirement, files) ? '✓' : '○'}</span>
                {requirement.label}
              </span>
            )) : <span className="required-file ready">Geen bestanden nodig</span>}
          </div>
          {frameStatus && <p className="frame-status" role="status">{frameStatus}</p>}
        </section>

        <section className="tool-view" aria-label={`${activeTool.label} werkruimte`}>
          <iframe
            id="tool-frame"
            key={activeTool.id}
            src={frameSrc}
            title={activeTool.label}
            onLoad={handleFrameLoad}
          />
        </section>
      </main>
    </div>
  )
}

export default App
