import {
  createGeneriqueCsv,
  findArvalHeaderIndex,
  GENERIQUE_HEADERS,
  mapArvalRows,
  parseArvalWorksheetRows,
} from './processing.js'

const logoParams = new URLSearchParams(window.location.search)
const uploadModes = [
  {
    id: 'arval',
    name: 'Arval',
    logo: logoParams.get('arval'),
    implemented: true,
    variant: 1,
    fields: [{ id: 'factuurregels', label: 'Factuurregels', multiple: true }],
  },
  { id: 'alphabet', name: 'Alphabet', logo: logoParams.get('alphabet'), implemented: false, fields: [] },
  { id: 'athlon', name: 'Athlon', logo: logoParams.get('athlon'), implemented: false, fields: [] },
  { id: 'easyrent', name: 'Easyrent', logo: logoParams.get('easyrent'), implemented: false, fields: [] },
  { id: 'wagenplan', name: 'Wagenplan', logo: logoParams.get('wagenplan'), implemented: false, fields: [] },
]

const selectionScreen = document.getElementById('selection-screen')
const workflowScreen = document.getElementById('workflow-screen')
const workflowTitle = document.getElementById('workflow-title')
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

let selectedFiles = new Map()
let resultRows = []
let processing = false

function createSupplierOption(supplier) {
  const button = document.createElement('button')
  button.className = 'supplier-option'
  button.type = 'button'
  button.setAttribute('aria-label', `Selecteer ${supplier.name}`)

  const logoBox = document.createElement('span')
  logoBox.className = 'supplier-logo-box'
  const image = document.createElement('img')
  image.src = supplier.logo
  image.alt = supplier.name
  logoBox.append(image)
  button.append(logoBox)
  button.addEventListener('click', () => selectSupplier(supplier))
  return button
}

function renderSupplierOptions() {
  const options = document.getElementById('supplier-options')
  options.replaceChildren(...uploadModes.map(createSupplierOption))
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

function resetResults() {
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

function selectSupplier(supplier) {
  clearWorkflow()
  selectionScreen.hidden = true
  workflowScreen.hidden = false
  workflowTitle.textContent = supplier.name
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

function fileIsSupported(file) {
  return /\.(xlsx|xls|csv)$/i.test(file.name)
}

function updateUploadField(field, zone, fileList) {
  const files = Array.from(fileList)
  const supported = files.filter(fileIsSupported)
  const fileInfo = zone.querySelector('.upload-file-list')
  if (supported.length !== files.length) {
    setOperationStatus('Gebruik alleen Excel-bestanden (.xlsx, .xls) of CSV-bestanden.', true)
    return
  }

  selectedFiles.set(field.id, supported)
  zone.classList.toggle('has-files', supported.length > 0)
  fileInfo.textContent = supported.length
    ? supported.map((file) => file.name).join(', ')
    : 'Nog geen bestanden gekozen'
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
    input.accept = '.xlsx,.xls,.csv'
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
    hint.textContent = 'Sleep bestanden hierheen of klik om te kiezen (.xlsx, .xls, .csv)'

    const fileList = document.createElement('span')
    fileList.className = 'upload-file-list'
    fileList.textContent = 'Nog geen bestanden gekozen'

    zone.append(title, hint, fileList)
    wrapper.append(input, zone)
    return wrapper
  }))
}

function parseWorkbook(file) {
  if (!window.XLSX) {
    throw new Error('De spreadsheetbibliotheek is niet geladen. Controleer je internetverbinding en probeer opnieuw.')
  }

  return file.arrayBuffer().then((buffer) => {
    const workbook = window.XLSX.read(buffer, { type: 'array', cellDates: true })
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName]
      const rows = window.XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
        raw: false,
      })
      if (findArvalHeaderIndex(rows) >= 0) {
        return parseArvalWorksheetRows(rows, `${file.name} (${sheetName})`)
      }
    }
    throw new Error(
      `Geen werkblad met de Arval-kolommen factuurnr, debiteurnr en bedrag gevonden in ${file.name}.`,
    )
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
    if (result.missingPlate) row.classList.add('missing-plate')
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
  const messages = []
  if (missingPlates) {
    messages.push(`Kenteken ontbreekt bij ${missingPlates} regel(s); deze regels zijn gemarkeerd.`)
  }
  if (missingAmounts) messages.push(`Bedrag ontbreekt of is ongeldig bij ${missingAmounts} regel(s).`)
  if (missingVatRates) messages.push(`BTW-percentage ontbreekt of is ongeldig bij ${missingVatRates} regel(s).`)

  resultsWarning.textContent = messages.join(' ')
  resultsWarning.hidden = messages.length === 0
}

async function processInvoices() {
  const files = [...selectedFiles.values()].flat()
  if (!files.length || processing) return

  processing = true
  processButton.disabled = true
  setOperationStatus('Factuurregels worden verwerkt...')
  resetResults()
  try {
    const records = []
    for (const file of files) {
      try {
        records.push(...await parseWorkbook(file))
      } catch (error) {
        throw new Error(`${file.name}: ${error.message}`)
      }
    }
    if (!records.length) {
      throw new Error('De geselecteerde bestanden bevatten geen factuurregels.')
    }

    resultRows = mapArvalRows(records)
    renderResultRows()
    renderWarnings()
    resultsCount.textContent = `${resultRows.length} factuurregel(s)`
    exportButton.disabled = false
    setOperationStatus('Factuurregels verwerkt.')
  } catch (error) {
    console.error(error)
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
  const csv = createGeneriqueCsv(resultRows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)
  link.href = url
  link.download = `Arval_Generique_${timestamp}.csv`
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
