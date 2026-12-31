import { useState } from 'react'
import logo from './assets/logo-traxall-tools.png'
import rdwIcon from './assets/icon-rdw-datacheck.png'
import fleetIcon from './assets/icon-vloot-analyse-intern.png'
import invoiceIcon from './assets/icon-factuurcontrole.png'
import invoiceProcessingIcon from './assets/icon-factuurverwerking.svg'
import costsIcon from './assets/icon-kostenrapportage.png'
import deductionsIcon from './assets/icon-inhoudingen.png'
import changesIcon from './assets/icon-mutatierapportage.png'
import countsIcon from './assets/icon-aantallen-voor-facturen.png'
import vatIcon from './assets/icon-btw-correctie.png'
import matrixIcon from './assets/icon-contractwijziging-matrixcontrole.png'
import mileageIcon from './assets/icon-update-kilometerstanden.png'
import guidesIcon from './assets/icon-handleidingen.png'
import drivenKmIcon from './assets/icon-gereden-kilometers.svg'
import excelLogo from './assets/logo-excel.png'
import alphabetLogo from './assets/Logo-Alphabet.png'
import arvalLogo from './assets/Logo-Arval.webp'
import athlonLogo from './assets/Logo-Athlon.png'
import ayvensLogo from './assets/Logo-Ayvens.png'
import leaseplanLogo from './assets/Logo-Leaseplan.png'
import mhcLogo from './assets/Logo-MHC.png'
import vwpfsLogo from './assets/Logo-VWPFS.png'
import aaLeaseLogo from './assets/Logo-AA-Lease.png'
import traxitLogo from './assets/logo-trax-it.png'
import easyrentLogo from './assets/Logo-Easyrent.png'
import wagenplanLogo from './assets/Logo-Wagenplan.png'
import './App.css'

const tools = [
  { id: 'rdw-datacheck', label: 'RDW Datacheck', icon: rdwIcon },
  { id: 'vloot-analyse-intern', label: 'Vloot Analyse Intern', icon: fleetIcon },
  { id: 'factuurcontrole', label: 'Factuurcontrole', icon: invoiceIcon },
  { id: 'kostenrapportagev0.1', label: 'Kostenrapportage', icon: costsIcon },
  { id: 'inhoudingen', label: 'Inhoudingen', icon: deductionsIcon },
  { id: 'mutatierapportage', label: 'Mutatierapportage', icon: changesIcon },
  { id: 'aantallenvoorfacturen', label: 'Aantallen voor facturen', icon: countsIcon },
  { id: 'btw-correctie', label: 'BTW-correctie', icon: vatIcon },
  { id: 'contractwijziging-matrixcontrole', label: 'Contractwijziging Matrixcontrole', icon: matrixIcon },
  { id: 'factuurverwerking', label: 'Factuurverwerking', icon: invoiceProcessingIcon },
  { id: 'update-kilometerstanden', label: 'Update kilometerstanden', icon: mileageIcon },
  { id: 'gereden-kilometers', label: 'Gereden kilometers', icon: drivenKmIcon },
]
const guidesTool = { id: 'handleidingen', label: 'Handleidingen', icon: guidesIcon }
const excelExportSelectors = {
  'rdw-datacheck': ['#exportButton'],
  factuurcontrole: ['#downloadBtn'],
  factuurverwerking: ['#exportButton'],
  inhoudingen: ['#exportBtn'],
  mutatierapportage: ['#exportBtn'],
  'aantallenvoorfacturen': ['#btn-process'],
  'btw-correctie': ['#export'],
  'update-kilometerstanden': ['#process'],
  'gereden-kilometers': ['#exportButton'],
}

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
  const fields = new URL(url, window.location.href).searchParams.get('$select')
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

function installExcelExportButtons(frameWindow, toolId) {
  const document = frameWindow.document
  for (const selector of excelExportSelectors[toolId] || []) {
    const button = document.querySelector(selector)
    if (!(button instanceof frameWindow.HTMLButtonElement)) continue

    button.classList.add('traxall-excel-export')
    const setButtonContent = () => {
      const currentIcon = button.querySelector('.traxall-excel-icon')
      const currentLabel = button.querySelector('.traxall-excel-label')
      if (currentIcon && currentLabel && currentLabel.textContent === 'Excel export') return

      const icon = document.createElement('img')
      icon.className = 'traxall-excel-icon'
      icon.src = excelLogo
      icon.alt = ''

      const label = document.createElement('span')
      label.className = 'traxall-excel-label'
      label.textContent = 'Excel export'
      button.replaceChildren(icon, label)
      button.setAttribute('aria-label', 'Excel export')
    }

    setButtonContent()
    new frameWindow.MutationObserver(setButtonContent).observe(button, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  }
}

function installManualIcons(frameWindow) {
  const document = frameWindow.document
  const iconByLabel = new Map(tools.map((tool) => [
    tool.label.toLowerCase().replace(/[^a-z0-9]/g, ''),
    tool.icon,
  ]))

  document.querySelectorAll('.manual summary').forEach((summary) => {
    if (summary.querySelector('.tool-guide-icon')) return

    const label = summary.textContent.trim()
    const icon = iconByLabel.get(label.toLowerCase().replace(/[^a-z0-9]/g, ''))
    if (!icon) return

    const image = document.createElement('img')
    image.className = 'tool-guide-icon'
    image.src = icon
    image.alt = ''

    const text = document.createElement('span')
    text.className = 'tool-guide-label'
    text.textContent = label
    summary.replaceChildren(image, text)
  })
}

function installUploadCompletionLabel(frameWindow, toolId) {
  if (toolId !== 'btw-correctie') return

  const document = frameWindow.document
  const drop = document.querySelector('#drop')
  const button = document.querySelector('#pick')
  if (!drop || !button) return

  const updateLabel = () => {
    if (drop.classList.contains('done')) {
      button.textContent = document.querySelector('#en.active') ? 'Upload complete' : 'Upload voltooid'
    }
  }

  new frameWindow.MutationObserver(updateLabel).observe(drop, {
    attributes: true,
    attributeFilter: ['class'],
  })
  document.querySelectorAll('#nl, #en').forEach((toggle) => {
    toggle.addEventListener('click', updateLabel)
  })
}

function installFrameBridge(frameWindow, toolId) {
  const document = frameWindow.document
  const toolWidthOverrides = {
    'kostenrapportagev0.1': `
      .top {
        position: static !important;
        width: 100% !important;
        max-width: 1500px !important;
        margin: 0 auto 16px !important;
        padding: 16px !important;
        color: #213153 !important;
        background: #fff !important;
        border: 1px solid #cfd6e4;
        border-radius: 10px;
        box-shadow: 0 2px 8px #0002;
      }
      .top .tools {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto auto;
        gap: 12px;
        align-items: stretch;
      }
      .top .upload {
        display: flex;
        min-height: 76px;
        padding: 12px;
        flex-direction: column;
        justify-content: center;
        border: 2px dashed #cfd6e4;
        border-radius: 10px;
        color: #213153;
        background: #f8faff;
        cursor: pointer;
      }
      .top .upload:hover {
        border-color: #f59e0b;
        background: #fff8e8;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, .16);
      }
      .top .upload small { color: #667085; }
      .top .btn {
        min-height: 46px;
        padding: 10px 16px;
        border: 0;
        border-radius: 8px;
        color: #fff;
        background: #213153;
        font-weight: 700;
      }
      .top .btn.primary { color: #fff; background: #213153; }
      .top .btn:disabled { background: #c7cbd3; }
      .top .status { grid-column: 1 / -1; margin: 0; color: #667085; }
      @media (max-width: 850px) {
        .top .tools { grid-template-columns: 1fr 1fr; }
        .top .btn { width: 100%; }
      }
      @media (max-width: 500px) { .top .tools { grid-template-columns: 1fr; } }
      .wrap { padding: 0 !important; }
      #report, .section, .head, .cover { max-width: 1500px !important; }
    `,
    'update-kilometerstanden': `
      .content-wrap, .supplier-guide, .manual { max-width: 1500px !important; }
      .dropzone:not(.uploaded):hover {
        border-color: #f59e0b !important;
        background: #fff8e8 !important;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, .2), 0 0 16px rgba(245, 158, 11, .3) !important;
      }
      .dropzone.uploaded {
        border-color: #70ad47 !important;
        background: #edf8e9 !important;
        box-shadow: 0 0 0 3px rgba(112, 173, 71, .18), 0 0 14px rgba(112, 173, 71, .2) !important;
      }
    `,
    'btw-correctie': `
      #drop.upload:not(.done):hover, #drop.upload.drag:not(.done) {
        border-color: #f59e0b !important;
        background: #fff8e8 !important;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, .2), 0 0 16px rgba(245, 158, 11, .3) !important;
      }
      #drop.upload.done {
        border-color: #70ad47 !important;
        background: #edf8e9 !important;
        box-shadow: 0 0 0 3px rgba(112, 173, 71, .18), 0 0 14px rgba(112, 173, 71, .2) !important;
      }
      #drop.upload.done .pick {
        border-color: #cfd6e4 !important;
        background: #fff !important;
        color: #213153 !important;
      }
    `,
    'vloot-analyse-intern': `
      .drop-zone:not(.has-file):hover, .drop-zone.dragover:not(.has-file) {
        border-color: #f59e0b !important;
        background: #fff8e8 !important;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, .2), 0 0 16px rgba(245, 158, 11, .3) !important;
      }
      .drop-zone.has-file {
        border-color: #70ad47 !important;
        background: #edf8e9 !important;
        box-shadow: 0 0 0 3px rgba(112, 173, 71, .18), 0 0 14px rgba(112, 173, 71, .2) !important;
      }
      .filePickButton:hover {
        border-color: #f59e0b !important;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, .2) !important;
      }
      .drop-zone.has-file .filePickButton {
        border-color: #cfd6e4 !important;
        background: #fff !important;
        color: #213153 !important;
        box-shadow: none !important;
      }
    `,
  }
  let overrides = document.getElementById('traxall-app-overrides')
  if (!overrides) {
    overrides = document.createElement('style')
    overrides.id = 'traxall-app-overrides'
    document.head.append(overrides)
  }

  overrides.textContent = `
    :root {
      --blue: #213153 !important;
      --dark: #18243d !important;
      --orange: #f59e0b !important;
      --green: #16875d !important;
      --soft: #f8faff !important;
      --line: #cfd6e4 !important;
      --ink: #202633 !important;
      --tx-blue: #213153 !important;
      --tx-blue-dark: #18243d !important;
      --tx-orange: #f59e0b !important;
      --tx-green: #16875d !important;
      --tx-soft: #f8faff !important;
      --tx-line: #cfd6e4 !important;
      --tx-muted: #667085 !important;
    }
    html, body { min-height: 100%; }
    body {
      margin: 0 !important;
      padding: 14px !important;
      background: #f5f7fa !important;
      color: #202633 !important;
      font-family: Arial, sans-serif !important;
    }
    .tools-back-link, .back, #brandHeader, .header-space, header.header,
    section.box.brand, body > .header, .wrapper > header.header,
    .top-title-row, .header-bar, .brandHeader, .topbar,
    .wrapper > header.box.header, .container > h1 {
      display: none !important;
    }
    h1, h2, h3 { color: #213153; }
    input, select, textarea {
      border-color: #cfd6e4;
      border-radius: 7px;
      color: #202633;
    }
    button { border-radius: 8px; }
    button:focus-visible, input:focus-visible, select:focus-visible,
    textarea:focus-visible {
      outline: 3px solid rgba(245, 158, 11, .38);
      outline-offset: 2px;
    }
    .panel, .box, .panel-card, .card {
      border-color: #cfd6e4;
      border-radius: 10px;
    }
    body > .wrapper, body > main, body > .main, body > .container {
      box-sizing: border-box !important;
      width: 100% !important;
      max-width: 1500px !important;
      margin: 0 auto !important;
    }
    .wrapper > .manuals { margin-top: 0 !important; }
    .tool-guide-icon { width: 28px; height: 28px; flex: 0 0 28px; object-fit: contain; }
    .tool-guide-label { flex: 1; text-align: left; }
    ${toolWidthOverrides[toolId] || ''}
    th { background-color: #213153; }
    .traxall-excel-export {
      background: #16875d !important;
      border-color: #16875d !important;
      color: #fff !important;
    }
    .traxall-excel-export:not(:disabled):hover {
      background: #116b4a !important;
      border-color: #116b4a !important;
    }
    .traxall-excel-export::before {
      content: none !important;
      display: none !important;
    }
    .traxall-excel-export:disabled {
      background: #16875d !important;
      border-color: #16875d !important;
      color: #fff !important;
      cursor: not-allowed !important;
      opacity: .55 !important;
      box-shadow: none !important;
    }
    .traxall-excel-icon {
      width: 20px;
      height: 20px;
      margin-right: 8px;
      object-fit: contain;
      vertical-align: middle;
    }
    #contractExport img, #expiryExport img, #statusPanel #export img,
    #payrollExport img, #auditExport img {
      order: -1;
    }
  `

  installExcelExportButtons(frameWindow, toolId)
  installUploadCompletionLabel(frameWindow, toolId)
  if (toolId === guidesTool.id) installManualIcons(frameWindow)

  const originalFetch = frameWindow.fetch.bind(frameWindow)
  frameWindow.fetch = (input, options) => {
    const url = typeof input === 'string' ? input : input.url
    if (new URL(url, frameWindow.location.href).hostname === 'opendata.rdw.nl') {
      return sharedRdwFetch(url, options)
    }
    return originalFetch(input, options)
  }
}

function App() {
  const [activeTool, setActiveTool] = useState(tools[0])
  const [frameStatus, setFrameStatus] = useState('')
  const [frameReady, setFrameReady] = useState(false)

  function handleFrameLoad(event) {
    const frameWindow = event.currentTarget.contentWindow
    if (!frameWindow) return

    try {
      installFrameBridge(frameWindow, activeTool.id)
      setFrameStatus('')
    } catch (error) {
      setFrameStatus(error.message)
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setFrameReady(true))
    })
  }

  function selectTool(tool) {
    if (tool.id === activeTool.id) return
    setFrameReady(false)
    setFrameStatus('')
    setActiveTool(tool)
  }

  const invoiceProcessingLogos = new URLSearchParams({
    aalease: aaLeaseLogo,
    arval: arvalLogo,
    alphabet: alphabetLogo,
    athlon: athlonLogo,
    ayvens: ayvensLogo,
    easyrent: easyrentLogo,
    leaseplan: leaseplanLogo,
    mhc: mhcLogo,
    traxit: traxitLogo,
    vwpfs: vwpfsLogo,
    wagenplan: wagenplanLogo,
  })
  const frameSrc = activeTool.id === 'factuurverwerking'
    ? `${import.meta.env.BASE_URL}tools/${activeTool.id}/index.html?${invoiceProcessingLogos}`
    : `${import.meta.env.BASE_URL}tools/${activeTool.id}/index.html`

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
        <button
          className={`guides-button${activeTool.id === guidesTool.id ? ' active' : ''}`}
          type="button"
          title={guidesTool.label}
          aria-current={activeTool.id === guidesTool.id ? 'page' : undefined}
          onClick={() => selectTool(guidesTool)}
        >
          <img src={guidesTool.icon} alt="" />
          <span>{guidesTool.label}</span>
        </button>
      </aside>

      <main className="workspace-main">
        <header className="tool-banner">
          <div className="active-tool-title">
            <img src={activeTool.icon} alt="" />
            <h1>{activeTool.label}</h1>
          </div>
          {frameStatus && <p className="frame-status" role="status">{frameStatus}</p>}
        </header>

        <section
          className="tool-view"
          aria-label={`${activeTool.label} werkruimte`}
          aria-busy={!frameReady}
        >
          <iframe
            id="tool-frame"
            key={activeTool.id}
            className={frameReady ? 'is-ready' : ''}
            src={frameSrc}
            title={activeTool.label}
            aria-hidden={!frameReady}
            tabIndex={frameReady ? 0 : -1}
            onLoad={handleFrameLoad}
          />
        </section>
      </main>
    </div>
  )
}

export default App
