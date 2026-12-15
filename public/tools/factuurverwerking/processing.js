export const GENERIQUE_HEADERS = [
  'Fournisseur',
  'N° Compte',
  'N° Facture',
  'Immat.',
  'Type coût',
  'Produit',
  'Date de facture',
  'début',
  'fin',
  "date d'evenement",
  'km evenement',
  'quantité',
  'HT',
  'TVA',
  'montant TVA',
  'TTC',
  'Commentaire',
]

const REQUIRED_ARVAL_HEADERS = ['factuurnr', 'debiteurnr', 'bedrag']
const EXCEL_EPOCH = Date.UTC(1899, 11, 30)
const DUTCH_MONTHS = new Map([
  ['jan', 1], ['januari', 1],
  ['feb', 2], ['februari', 2],
  ['mrt', 3], ['maart', 3],
  ['apr', 4], ['april', 4],
  ['mei', 5],
  ['jun', 6], ['juni', 6],
  ['jul', 7], ['juli', 7],
  ['aug', 8], ['augustus', 8],
  ['sep', 9], ['sept', 9], ['september', 9],
  ['okt', 10], ['oktober', 10],
  ['nov', 11], ['november', 11],
  ['dec', 12], ['december', 12],
])

export function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function findArvalHeaderIndex(rows) {
  return rows.findIndex((row) => {
    const headers = new Set(row.map(normalizeHeader))
    return REQUIRED_ARVAL_HEADERS.every((header) => headers.has(header))
  })
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

export function parseArvalWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findArvalHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen Arval-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal factuurnr, debiteurnr en bedrag.`,
    )
  }

  const headers = rows[headerIndex].map(normalizeHeader)
  return rows.slice(headerIndex + 1)
    .filter((cells) => cells.some(hasValue))
    .map((cells) => {
      const record = {}
      headers.forEach((header, index) => {
        if (header) record[header] = cells[index] ?? ''
      })
      return record
    })
}

export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (!hasValue(value)) return null

  let text = String(value)
    .trim()
    .replace(/[\s\u00a0']/g, '')
    .replace(/[€%]/g, '')
    .replace(/\u2212/g, '-')
  const parenthesized = text.startsWith('(') && text.endsWith(')')
  text = text.replace(/[()]/g, '').replace(/[^\d.,+-]/g, '')
  if (!/\d/.test(text)) return null

  const negative = parenthesized || text.startsWith('-') || text.endsWith('-')
  text = text.replace(/[+-]/g, '')

  const commaIndex = text.lastIndexOf(',')
  const dotIndex = text.lastIndexOf('.')
  if (commaIndex >= 0 && dotIndex >= 0) {
    if (commaIndex > dotIndex) {
      text = text.replace(/\./g, '').replace(',', '.')
    } else {
      text = text.replace(/,/g, '')
    }
  } else if (commaIndex >= 0) {
    const decimalDigits = text.length - commaIndex - 1
    if (decimalDigits === 3 && /^\d{1,3},\d{3}$/.test(text)) {
      text = text.replace(',', '')
    } else {
      text = text.replace(',', '.')
    }
  } else if (dotIndex >= 0 && /^\d{1,3}\.\d{3}$/.test(text)) {
    text = text.replace('.', '')
  }

  const parsed = Number(text)
  if (!Number.isFinite(parsed)) return null
  return negative ? -Math.abs(parsed) : parsed
}

function validDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null
  return { year, month, day }
}

function excelSerialDate(serial) {
  if (!Number.isFinite(serial) || serial < 1 || serial > 100000) return null
  const date = new Date(EXCEL_EPOCH + Math.round(serial) * 86400000)
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  }
}

function parseDateParts(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return validDateParts(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  if (typeof value === 'number') return excelSerialDate(value)
  if (!hasValue(value)) return null

  const text = String(value).trim()
  if (/^\d{4,6}(?:\.0+)?$/.test(text)) {
    const serial = Number(text)
    if (serial >= 20000 && serial <= 100000) return excelSerialDate(serial)
  }

  const yearFirst = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/)
  if (yearFirst) {
    return validDateParts(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3]))
  }

  const dayFirst = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/)
  if (dayFirst) {
    let year = Number(dayFirst[3])
    if (year < 100) year += year < 50 ? 2000 : 1900
    return validDateParts(year, Number(dayFirst[2]), Number(dayFirst[1]))
  }

  const localized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/^(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})$/)
  if (localized) {
    const month = DUTCH_MONTHS.get(localized[2])
    if (month) return validDateParts(Number(localized[3]), month, Number(localized[1]))
  }

  return null
}

export function formatShortDate(value) {
  const parts = parseDateParts(value)
  if (!parts) return ''
  const day = String(parts.day).padStart(2, '0')
  const month = String(parts.month).padStart(2, '0')
  return `${day}-${month}-${parts.year}`
}

function textValue(value) {
  return hasValue(value) ? String(value).trim() : ''
}

function combinedText(values, separator = ' - ') {
  return values.map(textValue).filter(Boolean).join(separator)
}

function isReferenceSpecification(value) {
  const text = textValue(value)
  return /^\d+$/.test(text) || /^[A-Za-z][A-Za-z0-9-]*\d[A-Za-z0-9-]*$/.test(text)
}

function roundMoney(value) {
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

export function mapArvalRows(records) {
  return records.map((record) => {
    const invoiceDateRaw = record.factuurdatum ?? ''
    const periodStartRaw = record.periodebegin ?? ''
    const contractEndRaw = record.contractueleeinddatum ?? ''
    const invoiceDate = formatShortDate(invoiceDateRaw)
    const periodStartDate = formatShortDate(periodStartRaw)
    const contractEndDate = formatShortDate(contractEndRaw)
    const startDate = periodStartDate || contractEndDate || invoiceDate
    const endDate = contractEndDate || periodStartDate || invoiceDate

    const costType = textValue(record.kostensoort)
    const description = textValue(record.omschrijving)
    const item = textValue(record.item)
    const specification = textValue(record.specificatie)
    const productParts = [description, item]
    if (specification && !isReferenceSpecification(specification)) {
      productParts.push(specification)
    }
    const costCombination = combinedText([costType, ...productParts], '/')
    const commentCombination = combinedText(
      [costType, description, item, specification],
      '/',
    )

    const amountRaw = record.bedrag ?? ''
    const vatRateRaw = record.percbtw ?? ''
    const amount = parseNumber(amountRaw)
    const vatRate = parseNumber(vatRateRaw)
    const vatAmount = amount === null || vatRate === null
      ? ''
      : roundMoney(amount * vatRate / 100)
    const total = amount === null || vatAmount === ''
      ? ''
      : roundMoney(amount + vatAmount)
    const plate = textValue(record.kenteken)
    const invalidDateCount = [
      [invoiceDateRaw, invoiceDate],
      [periodStartRaw, periodStartDate],
      [contractEndRaw, contractEndDate],
    ].filter(([raw, formatted]) => hasValue(raw) && !formatted).length

    return {
      values: [
        'Arval',
        textValue(record.debiteurnr),
        textValue(record.factuurnr),
        plate,
        costCombination,
        costCombination,
        invoiceDate,
        startDate,
        endDate,
        '',
        '',
        '',
        amount ?? '',
        vatRate ?? '',
        vatAmount,
        total,
        commentCombination,
      ],
      missingPlate: !plate,
      missingAmount: amount === null,
      missingVatRate: vatRate === null,
      invalidDateCount,
    }
  })
}

function csvCell(value, columnIndex) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if ([12, 14, 15].includes(columnIndex)) return value.toFixed(2).replace('.', ',')
    return String(value).replace('.', ',')
  }

  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function createGeneriqueCsv(rows) {
  const header = GENERIQUE_HEADERS.map((value) => `"${value.replace(/"/g, '""')}"`).join(';')
  const data = rows.map((row) => row.values.map(csvCell).join(';'))
  return `\uFEFF${[header, ...data].join('\r\n')}`
}
