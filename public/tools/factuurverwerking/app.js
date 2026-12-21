import {
  createGeneriqueCsvBytes,
  pdfItemsToLines,
  GENERIQUE_HEADERS,
  SUPPLIER_PROCESSORS,
} from './processing.js'

const logoParams = new URLSearchParams(window.location.search)
const currentYear = () => new Date().getFullYear()

// Voegt meerdere Generique-bestanden samen tot een upload voor TraX-it.
const mergerMode = {
  id: 'generique-merger',
  name: 'Generique-merger',
  logo: logoParams.get('traxit'),
  implemented: true,
  merger: true,
  fileName: () => `1.Generique-Upload-${currentYear()}-.csv`,
  fields: [{ id: 'generique', label: 'Generique-bestanden', multiple: true }],
}
const uploadModes = [
  {
    id: 'arval',
    name: 'Arval',
    logo: logoParams.get('arval'),
    implemented: true,
    variant: 1,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    id: 'alphabet',
    name: 'Alphabet',
    logo: logoParams.get('alphabet'),
    implemented: true,
    variant: 1,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    // Athlon en Wagenplan leveren hetzelfde soort factuurbestand; de schakelaar bepaalt
    // alleen welke naam in kolom A (Fournisseur) van de Generique komt.
    id: 'athlon-wagenplan',
    name: 'Athlon / Wagenplan',
    implemented: true,
    variants: [
      { id: 'athlon', name: 'Athlon', logo: logoParams.get('athlon') },
      { id: 'wagenplan', name: 'Wagenplan', logo: logoParams.get('wagenplan') },
    ],
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    id: 'easyrent',
    name: 'Easyrent',
    logo: logoParams.get('easyrent'),
    implemented: true,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    // Ayvens en ex-Leaseplan leveren dezelfde export; de schakelaar bepaalt kolom A.
    id: 'ayvens-leaseplan',
    name: 'Ayvens / Leaseplan',
    // Op de keuzetegel alleen het Ayvens-logo; de schakelaar toont beide.
    logo: logoParams.get('ayvens'),
    implemented: true,
    variants: [
      { id: 'ayvens', name: 'Ayvens', logo: logoParams.get('ayvens') },
      { id: 'leaseplan', name: 'Ayvens (ex-Leaseplan)', logo: logoParams.get('leaseplan') },
    ],
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    id: 'mhc',
    name: 'MHC',
    logo: logoParams.get('mhc'),
    implemented: true,
    // Twee velden naast elkaar, zodat factuurregels en PDF's los uit hun map gesleept kunnen worden.
    fields: [
      { id: 'factuurregels', label: 'Factuurregels', multiple: true },
      { id: 'pdfs', label: 'PDF-facturen', multiple: true, kind: 'pdf' },
    ],
  },
  {
    id: 'vwpfs',
    name: 'VWPFS',
    logo: logoParams.get('vwpfs'),
    implemented: true,
    variant: 1,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  {
    id: 'aa-lease',
    name: 'AA Lease',
    logo: logoParams.get('aalease'),
    // Compact logo (beeldmerk + kleine tekst): mag hoger worden dan de brede logo's.
    largeLogo: true,
    implemented: true,
    variant: 1,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
]

const selectionScreen = document.getElementById('selection-screen')
const workflowScreen = document.getElementById('workflow-screen')
const workflowTitle = document.getElementById('workflow-title')
const workflowLogo = document.getElementById('workflow-logo')
const uploadControls = document.getElementById('upload-controls')
const uploadFieldsElement = document.getElementById('upload-fields')
const notImplemented = document.getElementById('not-implemented')
const resultsPanel = document.getElementById('results-panel')
const resultsHeader = document.getElementById('results-header')
const resultsBody = document.getElementById('results-body')
const resultsCount = document.getElementById('results-count')
const resultsWarning = document.getElementById('results-warning')
const operationStatus = document.getElementById('operation-status')
const processButton = document.getElementById('process-button')
const exportButton = document.getElementById('exportButton')

const variantSwitch = document.getElementById('variant-switch')

let activeSupplier = null
let activeVariant = null
let selectedFiles = new Map()
let resultRecords = []
let resultRows = []
let processing = false

// Veel logobestanden hebben witruimte rondom het logo, waardoor ze kleiner lijken dan ze zijn.
// Die rand wordt eenmalig per logo weggesneden, zodat elk logo zijn vak even goed vult.
const trimmedLogos = new Map()
const trimmedLogoSources = new Map()

function isBackgroundPixel(data, index) {
  const alpha = data[index + 3]
  return alpha <= 20 || (data[index] > 240 && data[index + 1] > 240 && data[index + 2] > 240)
}

function trimLogo(src) {
  if (!trimmedLogos.has(src)) {
    trimmedLogos.set(src, new Promise((resolve) => {
      const source = new Image()
      source.onerror = () => resolve(src)
      source.onload = () => {
        try {
          const { naturalWidth: width, naturalHeight: height } = source
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d', { willReadFrequently: true })
          context.drawImage(source, 0, 0)
          const { data } = context.getImageData(0, 0, width, height)
          let left = width
          let right = -1
          let top = height
          let bottom = -1
          for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
              if (isBackgroundPixel(data, (y * width + x) * 4)) continue
              if (x < left) left = x
              if (x > right) right = x
              if (y < top) top = y
              if (y > bottom) bottom = y
            }
          }
          if (right < 0) return resolve(src)

          const cropWidth = right - left + 1
          const cropHeight = bottom - top + 1
          const scale = Math.min(1, 800 / cropWidth)
          const output = document.createElement('canvas')
          output.width = Math.round(cropWidth * scale)
          output.height = Math.round(cropHeight * scale)
          output.getContext('2d').drawImage(
            source, left, top, cropWidth, cropHeight, 0, 0, output.width, output.height,
          )
          resolve(output.toDataURL('image/png'))
        } catch {
          resolve(src)
        }
      }
      source.src = src
    }).then((trimmed) => {
      trimmedLogoSources.set(src, trimmed)
      return trimmed
    }))
  }
  return trimmedLogos.get(src)
}

function createLogo(name, logo) {
  const image = document.createElement('img')
  image.alt = name
  if (!logo) return image
  if (trimmedLogoSources.has(logo)) {
    image.src = trimmedLogoSources.get(logo)
  } else {
    image.src = logo
    trimLogo(logo).then((trimmed) => {
      image.src = trimmed
    })
  }
  return image
}

function createSupplierOption(supplier) {
  const button = document.createElement('button')
  button.className = 'supplier-option'
  button.type = 'button'
  button.setAttribute('aria-label', `Selecteer ${supplier.name}`)

  const logoBox = document.createElement('span')
  logoBox.className = 'supplier-logo-box'
  logoBox.classList.toggle('large', Boolean(supplier.largeLogo))
  if (supplier.variants && !supplier.logo) {
    logoBox.classList.add('stacked')
    logoBox.append(...supplier.variants.map((variant) => createLogo(variant.name, variant.logo)))
  } else {
    logoBox.append(createLogo(supplier.name, supplier.logo))
  }
  button.append(logoBox)
  button.addEventListener('click', () => selectSupplier(supplier, logoBox))
  return button
}

function renderSupplierOptions() {
  const options = document.getElementById('supplier-options')
  options.replaceChildren(...uploadModes.map(createSupplierOption))
  document.getElementById('merger-option').replaceChildren(createSupplierOption(mergerMode))
}

function renderHeader() {
  resultsHeader.replaceChildren(...GENERIQUE_HEADERS.map((header) => {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = header
    return cell
  }))
}

function setOperationStatus(message, isError = false) {
  operationStatus.textContent = message
  operationStatus.classList.toggle('error', isError)
}

function renderVariantSwitch(supplier) {
  variantSwitch.hidden = !supplier.variants
  if (!supplier.variants) {
    variantSwitch.replaceChildren()
    return
  }

  variantSwitch.replaceChildren(...supplier.variants.map((variant) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'variant-option'
    button.setAttribute('role', 'radio')
    button.title = `Output als ${variant.name}`
    button.setAttribute('aria-label', variant.name)
    const active = variant.id === activeVariant?.id
    button.classList.toggle('active', active)
    button.setAttribute('aria-checked', String(active))
    button.append(createLogo('', variant.logo))
    button.addEventListener('click', () => selectVariant(variant))
    return button
  }))
}

function selectVariant(variant) {
  activeVariant = variant
  renderVariantSwitch(activeSupplier)
  // Bestaande resultaten direct omzetten naar de gekozen leverancier (kolom A).
  if (resultRecords.length) {
    resultRows = SUPPLIER_PROCESSORS[activeSupplier.id].mapRows(resultRecords, { supplierName: variant.name })
    renderResultRows()
  }
}

function resetResults() {
  resultRecords = []
  resultRows = []
  resultsCount.textContent = 'Nog geen resultaten'
  resultsWarning.textContent = ''
  resultsWarning.hidden = true
  exportButton.disabled = true
  renderResultRows()
}

function clearWorkflow() {
  selectedFiles = new Map()
  processing = false
  uploadFieldsElement.replaceChildren()
  setOperationStatus('')
  resetResults()
  processButton.disabled = true
}

// Toont de logo's van de gekozen tegel linksboven, 25% kleiner dan ze op de tegel staan.
function renderWorkflowLogo(supplier, tileImages, sizes) {
  workflowLogo.replaceChildren(...tileImages.map((image, index) => {
    const logo = document.createElement('img')
    logo.src = image.src
    logo.alt = image.alt
    if (sizes[index].width) {
      logo.style.width = `${sizes[index].width * 0.75}px`
      logo.style.height = `${sizes[index].height * 0.75}px`
    } else {
      logo.style.maxHeight = '55px'
    }
    return logo
  }))
  workflowLogo.hidden = tileImages.length === 0
  // Bij leveranciers vervangt het logo de naam; de naam blijft voor schermlezers bestaan.
  workflowTitle.classList.toggle('visually-hidden', !supplier.merger && tileImages.length > 0)
}

function selectSupplier(supplier, tileLogoBox) {
  // Eerst meten, zolang het overzicht nog zichtbaar is.
  const tileImages = [...(tileLogoBox?.querySelectorAll('img') ?? [])].filter((image) => image.getAttribute('src'))
  const sizes = tileImages.map((image) => image.getBoundingClientRect())
  clearWorkflow()
  activeSupplier = supplier
  activeVariant = supplier.variants?.[0] ?? null
  renderVariantSwitch(supplier)
  selectionScreen.hidden = true
  workflowScreen.hidden = false
  workflowTitle.textContent = supplier.name
  renderWorkflowLogo(supplier, tileImages, sizes)
  uploadControls.hidden = !supplier.implemented
  notImplemented.hidden = supplier.implemented
  resultsPanel.hidden = !supplier.implemented

  if (supplier.implemented) {
    renderUploadFields(supplier)
  }
}

function showSelection() {
  clearWorkflow()
  workflowScreen.hidden = true
  selectionScreen.hidden = false
}

const FIELD_FILE_TYPES = {
  pdf: { pattern: /\.pdf$/i, accept: '.pdf', hint: 'Sleep PDF-facturen hierheen of klik om te kiezen (.pdf)', error: 'Gebruik in dit veld alleen PDF-bestanden.' },
  sheet: { pattern: /\.(xlsx|xls|csv)$/i, accept: '.xlsx,.xls,.csv', hint: 'Sleep bestanden hierheen of klik om te kiezen (.xlsx, .xls, .csv)', error: 'Gebruik alleen Excel-bestanden (.xlsx, .xls) of CSV-bestanden.' },
}

function fieldFileType(field) {
  return FIELD_FILE_TYPES[field.kind] ?? FIELD_FILE_TYPES.sheet
}

function isPdf(file) {
  return /\.pdf$/i.test(file.name)
}

// pdf.js wordt pas geladen als er PDF's verwerkt moeten worden.
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build'
let pdfjsPromise = null

function loadPdfjs() {
  pdfjsPromise ??= import(`${PDFJS_URL}/pdf.min.mjs`).then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_URL}/pdf.worker.min.mjs`
    return pdfjs
  }).catch((error) => {
    pdfjsPromise = null
    throw new Error(`De PDF-bibliotheek kon niet worden geladen (${error.message}). Controleer je internetverbinding.`)
  })
  return pdfjsPromise
}

async function readPdfLines(file) {
  const pdfjs = await loadPdfjs()
  const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const lines = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    lines.push(...pdfItemsToLines((await page.getTextContent()).items))
  }
  await document.destroy()
  return lines
}

// Bij veel bestanden (bijv. alle PDF-facturen) een samenvatting in plaats van alle namen.
function describeFiles(files) {
  if (!files.length) return 'Nog geen bestanden gekozen'
  if (files.length <= 6) return files.map((file) => file.name).join(', ')
  const pdfs = files.filter(isPdf).length
  const others = files.filter((file) => !isPdf(file))
  const parts = []
  if (others.length) parts.push(others.length <= 3 ? others.map((file) => file.name).join(', ') : `${others.length} bestanden`)
  if (pdfs) parts.push(`${pdfs} PDF's`)
  return parts.join(' + ')
}

function updateUploadField(field, zone, fileList) {
  const files = Array.from(fileList)
  const supported = files.filter((file) => fieldFileType(field).pattern.test(file.name))
  const fileInfo = zone.querySelector('.upload-file-list')
  if (supported.length !== files.length) {
    setOperationStatus(fieldFileType(field).error, true)
    return
  }

  selectedFiles.set(field.id, supported)
  zone.classList.toggle('has-files', supported.length > 0)
  fileInfo.textContent = describeFiles(supported)
  resultRows = []
  resultsCount.textContent = 'Nog geen resultaten'
  resultsWarning.textContent = ''
  resultsWarning.hidden = true
  renderResultRows()
  exportButton.disabled = true
  processButton.disabled = ![...selectedFiles.values()].some((files) => files.length > 0) || processing
  setOperationStatus('')
}

function renderUploadFields(supplier) {
  uploadFieldsElement.replaceChildren(...supplier.fields.map((field) => {
    const wrapper = document.createElement('div')
    wrapper.className = 'upload-field'

    const input = document.createElement('input')
    input.id = `upload-${field.id}`
    input.className = 'file-input'
    input.type = 'file'
    input.accept = fieldFileType(field).accept
    input.multiple = field.multiple
    input.addEventListener('change', () => {
      updateUploadField(field, zone, input.files)
      input.value = ''
    })

    const zone = document.createElement('label')
    zone.className = 'upload-zone'
    zone.htmlFor = input.id
    zone.addEventListener('dragover', (event) => {
      event.preventDefault()
      zone.classList.add('dragging')
    })
    zone.addEventListener('dragleave', () => zone.classList.remove('dragging'))
    zone.addEventListener('drop', (event) => {
      event.preventDefault()
      zone.classList.remove('dragging')
      if (event.dataTransfer?.files.length) {
        updateUploadField(field, zone, event.dataTransfer.files)
      }
    })

    const title = document.createElement('span')
    title.className = 'upload-label'
    title.textContent = field.label

    const hint = document.createElement('span')
    hint.className = 'upload-hint'
    hint.textContent = fieldFileType(field).hint

    const fileList = document.createElement('span')
    fileList.className = 'upload-file-list'
    fileList.textContent = 'Nog geen bestanden gekozen'

    zone.append(title, hint, fileList)
    wrapper.append(input, zone)
    return wrapper
  }))
}

function parseWorkbook(file, processor) {
  if (!window.XLSX) {
    throw new Error('De spreadsheetbibliotheek is niet geladen. Controleer je internetverbinding en probeer opnieuw.')
  }

  return file.arrayBuffer().then((buffer) => {
    const isCsv = /\.csv$/i.test(file.name)
    if (isCsv && processor.parseCsv) {
      const rows = processor.parseCsv(buffer)
      if (processor.findHeaderIndex(rows) >= 0) return processor.parseRows(rows, file.name)
      throw new Error(processor.missingSheetMessage(file.name))
    }
    const workbook = processor.rawValues
      // Ruwe waarden: Excel-datums blijven serienummers en CSV-tekst blijft ongewijzigd,
      // zodat datums nooit als maand/dag verwisseld worden.
      ? window.XLSX.read(buffer, { type: 'array', cellDates: false, raw: isCsv })
      : window.XLSX.read(buffer, { type: 'array', cellDates: true })
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName]
      const rows = window.XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
        raw: processor.rawValues,
      })
      if (processor.findHeaderIndex(rows) >= 0) {
        return processor.parseRows(rows, `${file.name} (${sheetName})`)
      }
    }
    throw new Error(processor.missingSheetMessage(file.name))
  })
}

function formatNumber(value, decimals = 2) {
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

function formatCell(value, columnIndex) {
  if (typeof value !== 'number') return String(value ?? '')
  if ([12, 14, 15].includes(columnIndex)) return formatNumber(value, 2)
  return formatNumber(value, 0)
}

function renderResultRows() {
  if (!resultRows.length) {
    const emptyRow = document.createElement('tr')
    const emptyCell = document.createElement('td')
    emptyCell.className = 'empty-results'
    emptyCell.colSpan = GENERIQUE_HEADERS.length
    emptyCell.textContent = 'Verwerk factuurregels om resultaten te tonen.'
    emptyRow.append(emptyCell)
    resultsBody.replaceChildren(emptyRow)
    return
  }

  const rows = resultRows.map((result) => {
    const row = document.createElement('tr')
    if (result.missingPlate || result.multiplePlates || result.needsCheck) row.classList.add('missing-plate')
    result.values.forEach((value, index) => {
      const cell = document.createElement('td')
      cell.textContent = formatCell(value, index)
      row.append(cell)
    })
    return row
  })
  resultsBody.replaceChildren(...rows)
}

function renderWarnings() {
  const missingPlates = resultRows.filter((row) => row.missingPlate).length
  const missingAmounts = resultRows.filter((row) => row.missingAmount).length
  const missingVatRates = resultRows.filter((row) => row.missingVatRate).length
  const multiplePlates = resultRows.filter((row) => row.multiplePlates).length
  const messages = []
  if (missingPlates) {
    messages.push(`Kenteken ontbreekt bij ${missingPlates} regel(s); deze regels zijn gemarkeerd.`)
  }
  if (multiplePlates) {
    messages.push(`Meerdere kentekens (vervangend vervoer) bij ${multiplePlates} regel(s); controleer deze gemarkeerde kentekens.`)
  }
  if (missingAmounts) messages.push(`Bedrag ontbreekt of is ongeldig bij ${missingAmounts} regel(s).`)
  if (missingVatRates) messages.push(`BTW-percentage ontbreekt of is ongeldig bij ${missingVatRates} regel(s).`)
  messages.push(...(resultRows.notices ?? []))

  resultsWarning.textContent = messages.join(' ')
  resultsWarning.hidden = messages.length === 0
}

async function processInvoices() {
  const files = [...selectedFiles.values()].flat()
  const processor = SUPPLIER_PROCESSORS[activeSupplier?.id]
  if (!files.length || processing || !processor) return

  processing = true
  processButton.disabled = true
  setOperationStatus('Factuurregels worden verwerkt...')
  resetResults()
  try {
    const records = []
    // Eerst de factuurregels, daarna alleen de PDF's die daarvoor nodig zijn.
    for (const file of files.filter((item) => !isPdf(item))) {
      try {
        records.push(...await parseWorkbook(file, processor))
      } catch (error) {
        throw new Error(`${file.name}: ${error.message}`)
      }
    }
    const pdfs = files.filter((item) => isPdf(item) && processor.acceptsPdf && processor.wantsPdf(item.name, records))
    for (const [index, file] of pdfs.entries()) {
      setOperationStatus(`PDF's worden gelezen (${index + 1}/${pdfs.length})...`)
      try {
        records.push(...processor.parsePdfLines(await readPdfLines(file), file.name))
      } catch (error) {
        throw new Error(`${file.name}: ${error.message}`)
      }
    }
    if (!records.length) {
      throw new Error('De geselecteerde bestanden bevatten geen factuurregels.')
    }

    resultRecords = records
    resultRows = processor.mapRows(records, { supplierName: activeVariant?.name })
    if (!resultRows.length) {
      throw new Error('Er zijn geen factuurregels gevonden om te verwerken.')
    }
    renderResultRows()
    renderWarnings()
    resultsCount.textContent = activeSupplier.merger
      ? `${resultRows.length} regel(s) uit ${files.length} bestand(en)`
      : `${resultRows.length} factuurregel(s)`
    exportButton.disabled = false
    setOperationStatus('Factuurregels verwerkt.')
  } catch (error) {
    console.error(error)
    resultRecords = []
    resultRows = []
    renderResultRows()
    setOperationStatus(`Verwerken mislukt: ${error.message}`, true)
  } finally {
    processing = false
    processButton.disabled = ![...selectedFiles.values()].some((items) => items.length > 0)
  }
}

function exportCsv() {
  if (!resultRows.length) return
  const blob = new Blob([createGeneriqueCsvBytes(resultRows)], { type: 'text/csv;charset=windows-1252' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  // Bestandsnaam: Leveranciersnaam-Facturen-JJJJ- (bijv. Ayvens-Facturen-2026-.csv).
  const supplierName = activeVariant?.name ?? activeSupplier?.name ?? 'Factuurverwerking'
  link.href = url
  link.download = activeSupplier?.fileName?.() ?? `${supplierName}-Facturen-${currentYear()}-.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

document.getElementById('back-button').addEventListener('click', showSelection)
processButton.addEventListener('click', processInvoices)
exportButton.addEventListener('click', exportCsv)
renderSupplierOptions()
renderHeader()
renderResultRows()
