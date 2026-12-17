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
const REQUIRED_ALPHABET_HEADERS = ['recordsoort', 'debiteurnummer', 'factuurnummer', 'omschrijving']
const REQUIRED_ATHLON_HEADERS = ['klantnummer', 'factuurnummer', 'datum', 'omschrijving', 'jaar', 'maand']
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
// Engelse afkortingen die afwijken van de Nederlandse (Excel toont maanden soms in het Engels).
const ENGLISH_MONTHS = new Map([
  ['mar', 3], ['march', 3],
  ['may', 5],
  ['oct', 10], ['october', 10],
])

export function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // '%' telt mee, zodat bijv. Athlon 'BTW %' (btwpct) niet samenvalt met 'BTW' (btw).
    .replace(/%/g, 'pct')
    .replace(/[^a-z0-9]/g, '')
}

function findHeaderIndex(rows, requiredHeaders) {
  return rows.findIndex((row) => {
    const headers = new Set(row.map(normalizeHeader))
    return requiredHeaders.every((header) => headers.has(header))
  })
}

export function findArvalHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_ARVAL_HEADERS)
}

export function findAlphabetHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_ALPHABET_HEADERS)
}

export function findAthlonHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_ATHLON_HEADERS)
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

function recordsFromRows(rows, headerIndex) {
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

export function parseAlphabetWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findAlphabetHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen Alphabet-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal Record-soort, Debiteurnummer, Factuurnummer en Omschrijving.`,
    )
  }
  return recordsFromRows(rows, headerIndex)
}

export function parseArvalWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findArvalHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen Arval-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal factuurnr, debiteurnr en bedrag.`,
    )
  }

  return recordsFromRows(rows, headerIndex)
}

export function parseAthlonWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findAthlonHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen Athlon/Wagenplan-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal KLANT- NUMMER, FACTUUR- NUMMER, DATUM, OMSCHRIJVING, JAAR en MAAND.`,
    )
  }
  // Net als in het Querybook: lege regels en herhaalde kopregels overslaan.
  return recordsFromRows(rows, headerIndex)
    .filter((record) => hasValue(record.klantnummer) && normalizeHeader(record.klantnummer) !== 'klantnummer')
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
    .match(/^(\d{1,2})[\s./-]+([a-z]+)\.?[\s./-]+(\d{2}|\d{4})$/)
  if (localized) {
    const month = DUTCH_MONTHS.get(localized[2]) ?? ENGLISH_MONTHS.get(localized[2])
    let year = Number(localized[3])
    if (year < 100) year += year < 50 ? 2000 : 1900
    if (month) return validDateParts(year, month, Number(localized[1]))
  }

  return null
}

export function formatShortDate(value) {
  return formatDateParts(parseDateParts(value))
}

function formatDateParts(parts) {
  if (!parts) return ''
  // Nederlandse korte datumnotatie zonder voorloopnullen (d-m-jjjj), bijv. 8-11-2026.
  return `${parts.day}-${parts.month}-${parts.year}`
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
    // Zonder specificatie eindigt de combinatie op '/', zoals de oude Excel-formule
    // deed; die slash wordt gebruikt voor de mapping in het eigen systeem.
    const joinedCost = combinedText([costType, ...productParts], '/')
    const costCombination = joinedCost && !specification ? `${joinedCost}/` : joinedCost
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

function alphabetAmount(value) {
  const parsed = parseNumber(value)
  return parsed === null ? 0 : roundMoney(parsed)
}

function alphabetSingleDescription(context, penaltyLabel) {
  const { description, lease, fuel } = context
  if (description.includes('CONTINUATIE LEASE')) {
    if (lease !== 0) return 'Leasetarief'
    if (fuel !== 0) return 'Brandstofvoorschot'
    return ''
  }
  if (description.includes('BEKEURINGEN') || description.includes('BOETE')) return penaltyLabel
  if (description.includes('INNAME') && fuel !== 0) return 'Brandstofafrekening'
  if (description.includes('INNAME LEASE') && lease !== 0) return 'Leasetarief'
  if (description.includes('INNAME VERHUUR') && lease !== 0) return 'Huurtarief'
  if (description.includes('KOSTEN VOORTIJDIGE INLEVERING')) return 'Eindafrekening'
  return description
}

function alphabetFuelSettlement(context) {
  const { description, fuel } = context
  return description.includes('INNAME LEASE') && fuel !== 0 ? 'Brandstofafrekening' : description
}

function alphabetLeaseOrRent(context) {
  const { description } = context
  if (description.includes('HUUR')) return 'Huurtarief'
  if (description.includes('INNAME LEASE')) return 'Leasetarief'
  return description
}

// Een Alphabet-factuurregel kan meerdere bedragen bevatten (lease, brandstof, diversen,
// BTW 0%/21%). Elke split hieronder levert een eigen Generique-regel op; de voorwaarden,
// omschrijvingen en bedragen komen uit de Alphabet-queries van het Querybook.
const ALPHABET_SPLITS = [
  {
    include: (c) => c.single && c.high !== 0,
    type: (c) => alphabetSingleDescription(c, 'Administratiekosten boete'),
    net: (c) => c.high,
    vatRate: 21,
    vatAmount: (c) => c.vat,
  },
  {
    include: (c) => c.single && c.zero !== 0,
    type: (c) => alphabetSingleDescription(c, 'Boete'),
    net: (c) => c.zero,
    vatRate: 0,
  },
  {
    include: (c) => !c.single && c.zero !== 0,
    type: alphabetFuelSettlement,
    net: (c) => c.zero,
    vatRate: 0,
  },
  {
    include: (c) => !c.single && c.zero !== 0,
    type: (c) => (c.description.includes('INNAME LEASE') && c.lease !== 0 ? 'Leasetarief' : c.description),
    net: (c) => c.lease,
    vatRate: 21,
  },
  {
    include: (c) => !c.single && c.zero !== 0,
    type: alphabetFuelSettlement,
    net: (c) => c.fuel - c.zero,
    vatRate: 21,
  },
  {
    include: (c) => !c.single && c.fuel === 0,
    type: alphabetLeaseOrRent,
    net: (c) => c.lease,
    vatRate: 21,
  },
  {
    include: (c) => !c.single && c.fuel === 0,
    type: (c) => (c.description.includes('HUUR') ? 'Huurtarief' : c.description),
    net: (c) => c.misc,
    vatRate: 21,
  },
  {
    include: (c) => !c.single && c.zero === 0 && c.misc === 0,
    type: alphabetLeaseOrRent,
    net: (c) => c.lease,
    vatRate: 21,
  },
  {
    include: (c) => !c.single && c.zero === 0 && c.misc === 0,
    type: (c) => {
      const { description } = c
      if (description.includes('INNAME LEASE') && c.fuel !== 0) return 'Brandstofafrekening'
      if (description.includes('INNAME HUUR')) return 'Brandstofafrekening'
      if (description.includes('CONTINUATIE LEASE') || description.includes('EERSTE FACTUUR LEASE')) {
        return 'Brandstofvoorschot'
      }
      if (description.includes('WIJZIGING')) return 'Contractaanpassing'
      return description
    },
    net: (c) => c.fuel - c.zero,
    vatRate: 21,
  },
]

export function mapAlphabetRows(records) {
  const results = []
  records
    .filter((record) => parseNumber(record.recordsoort) === 1)
    .forEach((record) => {
      const invoiceDateRaw = record.factuurdatum ?? ''
      const periodStartRaw = record.datumaanvangperiode ?? ''
      const periodEndRaw = record.datumeindeperiode ?? ''
      const violationDateRaw = record.datumovertreding ?? ''
      const damageDateRaw = record.schadedatum ?? ''
      const invoiceDate = formatShortDate(invoiceDateRaw)
      const periodStartDate = formatShortDate(periodStartRaw)
      const periodEndDate = formatShortDate(periodEndRaw)
      const violationDate = formatShortDate(violationDateRaw)
      const damageDate = formatShortDate(damageDateRaw)
      // Een overtreding- of schadedatum vervangt de periode: début en fin krijgen dan dezelfde datum.
      const eventDate = violationDate || damageDate
      const startDate = eventDate || periodStartDate || invoiceDate
      const endDate = eventDate || periodEndDate || invoiceDate

      const context = {
        description: textValue(record.omschrijving),
        high: alphabetAmount(record.bedragbasisbtwhoog),
        zero: alphabetAmount(record.bedragbasisbtwnul),
        vat: alphabetAmount(record.bedragbtw),
        lease: alphabetAmount(record.bedraglease),
        fuel: alphabetAmount(record.bedragbrandstof),
        misc: alphabetAmount(record.bedragdiversen),
      }
      context.single = [context.lease, context.fuel, context.misc]
        .filter((amount) => amount !== 0).length === 1

      const invoiceText = textValue(record.factuurtekst)
      const plate = textValue(record.kenteken)
      const invalidDateCount = [
        [invoiceDateRaw, invoiceDate],
        [periodStartRaw, periodStartDate],
        [periodEndRaw, periodEndDate],
        [violationDateRaw, violationDate],
        [damageDateRaw, damageDate],
      ].filter(([raw, formatted]) => hasValue(raw) && !formatted).length

      ALPHABET_SPLITS.filter((split) => split.include(context)).forEach((split) => {
        const costType = split.type(context)
        const net = roundMoney(split.net(context))
        const vatAmount = split.vatAmount
          ? split.vatAmount(context)
          : roundMoney(net * split.vatRate / 100)
        const commentParts = [costType, invoiceText]
        if (violationDate) {
          commentParts.push(record.soortbekeuring, record.aanslagnummerovertreding)
        }
        if (damageDate) commentParts.push(record.schadenummer)

        results.push({
          values: [
            'Alphabet',
            textValue(record.debiteurnummer),
            textValue(record.factuurnummer),
            plate,
            costType,
            invoiceText,
            invoiceDate,
            startDate,
            endDate,
            '',
            '',
            '',
            net,
            split.vatRate,
            vatAmount,
            roundMoney(net + vatAmount),
            combinedText(commentParts, '/'),
          ],
          missingPlate: !plate,
          missingAmount: false,
          missingVatRate: false,
          invalidDateCount,
        })
      })
    })
  return results
}

// Athlon-DATUM staat als DDMMJJJJ (bijv. 08112026 = 8 november 2026), net als in het
// Querybook: eerste 2 tekens dag, volgende 2 maand, laatste 4 jaar.
function parseAthlonInvoiceDate(value) {
  if (!hasValue(value)) return null
  let digits = String(value).trim().replace(/\.0+$/, '')
  if (!/^\d{7,8}$/.test(digits)) return parseDateParts(value)
  digits = digits.padStart(8, '0')
  return validDateParts(Number(digits.slice(4)), Number(digits.slice(2, 4)), Number(digits.slice(0, 2)))
}

function athlonPeriod(yearValue, monthValue) {
  const year = parseNumber(yearValue)
  const month = parseNumber(monthValue)
  if (!Number.isInteger(year) || !Number.isInteger(month)) return null
  const start = validDateParts(year, month, 1)
  if (!start) return null
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { start, end: { year, month, day: lastDay } }
}

export function mapAthlonRows(records, { supplierName = 'Athlon' } = {}) {
  return records.map((record) => {
    const invoiceDateRaw = record.datum ?? ''
    const invoiceDate = formatDateParts(parseAthlonInvoiceDate(invoiceDateRaw))
    const period = athlonPeriod(record.jaar, record.maand)
    const startDate = period ? formatDateParts(period.start) : invoiceDate
    const endDate = period ? formatDateParts(period.end) : invoiceDate

    const description = textValue(record.omschrijving)
    const amount = parseNumber(record.exclbtw)
    const vatRate = parseNumber(record.btwpct)
    const vatAmount = parseNumber(record.btw)
    const total = parseNumber(record.inclbtw)
    const costType = description === 'Bekeuring' && vatRate === 21
      ? 'Administratiekosten boete'
      : description
    const plate = textValue(record.kenteken)
    const comment = `${description}, Jaar: ${textValue(record.jaar)}, Maand: ${textValue(record.maand)}`
    const invalidDateCount = (hasValue(invoiceDateRaw) && !invoiceDate ? 1 : 0)
      + ((hasValue(record.jaar) || hasValue(record.maand)) && !period ? 1 : 0)

    return {
      values: [
        supplierName,
        textValue(record.klantnummer),
        textValue(record.factuurnummer),
        plate,
        costType,
        textValue(record.berijder),
        invoiceDate,
        startDate,
        endDate,
        '',
        '',
        '',
        amount ?? '',
        vatRate ?? '',
        vatAmount ?? '',
        total ?? '',
        comment,
      ],
      missingPlate: !plate,
      missingAmount: amount === null,
      missingVatRate: vatRate === null,
      invalidDateCount,
    }
  })
}

export const SUPPLIER_PROCESSORS = {
  'athlon-wagenplan': {
    name: 'Athlon / Wagenplan',
    rawValues: true,
    findHeaderIndex: findAthlonHeaderIndex,
    parseRows: parseAthlonWorksheetRows,
    mapRows: mapAthlonRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de Athlon/Wagenplan-kolommen KLANT- NUMMER, FACTUUR- NUMMER, DATUM, OMSCHRIJVING, JAAR en MAAND gevonden in ${fileName}.`,
  },
  arval: {
    name: 'Arval',
    // Ruwe celwaarden: Excel-datums komen als serienummer binnen, ongeacht de celopmaak.
    // Opgemaakte tekst is onbetrouwbaar, bijv. Nederlandse opmaak 'd mmm jjjj' wordt '15 Dec jjjj'.
    rawValues: true,
    findHeaderIndex: findArvalHeaderIndex,
    parseRows: parseArvalWorksheetRows,
    mapRows: mapArvalRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de Arval-kolommen factuurnr, debiteurnr en bedrag gevonden in ${fileName}.`,
  },
  alphabet: {
    name: 'Alphabet',
    // Ruwe celwaarden: datums blijven Excel-serienummers, zodat dd-mm/mm-dd nooit verwisseld wordt.
    rawValues: true,
    findHeaderIndex: findAlphabetHeaderIndex,
    parseRows: parseAlphabetWorksheetRows,
    mapRows: mapAlphabetRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de Alphabet-kolommen Record-soort, Debiteurnummer, Factuurnummer en Omschrijving gevonden in ${fileName}.`,
  },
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
