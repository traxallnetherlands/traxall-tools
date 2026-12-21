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

// Easyrent levert een bestand zonder kolomkoppen met recordtypes in kolom 1:
// T10 = factuurkop, T20 = voertuig/periode, T25 = schadedatum, T50 = kostenregel.
// Alleen T50-regels worden output; T10/T20 worden doorgevuld, net als in het Querybook.
const EASYRENT_COLUMNS = 9

function easyrentType(cells) {
  return textValue(cells?.[0]).toUpperCase()
}

export function findEasyrentHeaderIndex(rows) {
  const types = new Set(rows.map(easyrentType))
  return types.has('T10') && types.has('T50') ? 0 : -1
}

export function parseEasyrentWorksheetRows(rows, sourceName = 'bestand') {
  if (findEasyrentHeaderIndex(rows) < 0) {
    throw new Error(
      `Geen Easyrent-regels gevonden in ${sourceName}. Verwacht regels met recordtype T10 en T50 in de eerste kolom.`,
    )
  }
  // Lege regels (en een eventuele kopregel 'Kolom1') vallen weg vóór het bepalen van de
  // voorgaande regel, zoals in het Querybook.
  return rows
    .filter((cells) => easyrentType(cells) && easyrentType(cells) !== 'KOLOM1')
    .map((cells) => Array.from({ length: EASYRENT_COLUMNS }, (_, index) => cells[index] ?? ''))
}

// Verwerkt 1-6-2026, 01-06-2026, tekst als '30-05-2026  Bekeuringen  Niet CJIB' en Excel-datums.
function easyrentDateParts(value) {
  if (!hasValue(value)) return null
  if (typeof value === 'string') {
    const firstPart = value.trim().split(/\s+/)[0]
    const match = firstPart.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/)
    if (match) return validDateParts(Number(match[3]), Number(match[2]), Number(match[1]))
  }
  return parseDateParts(value)
}

function dateValue(parts) {
  return parts ? Date.UTC(parts.year, parts.month - 1, parts.day) : null
}

function datePartsFromUtc(time) {
  const date = new Date(time)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

function startOfPreviousMonth(parts) {
  return datePartsFromUtc(Date.UTC(parts.year, parts.month - 2, 1))
}

function endOfPreviousMonth(parts) {
  return datePartsFromUtc(Date.UTC(parts.year, parts.month - 1, 0))
}

function easyrentVatRate(code, product) {
  if (code === 'H') return 21
  if (code === '0') return 0
  if (product.startsWith('reeds eerder gefactureerd')) return 21
  return null
}

export function mapEasyrentRows(records) {
  const results = []
  let invoice = { number: '', date: null, account: '' }
  let vehicle = { plate: '', start: null, end: null }

  records.forEach((cells, index) => {
    const type = easyrentType(cells)
    if (type === 'T10') {
      invoice = { number: textValue(cells[1]), date: easyrentDateParts(cells[2]), account: textValue(cells[3]) }
      return
    }
    if (type === 'T20') {
      vehicle = { plate: textValue(cells[2]), start: easyrentDateParts(cells[4]), end: easyrentDateParts(cells[6]) }
      return
    }
    if (type !== 'T50') return

    const sourceProduct = textValue(cells[1])
    const product = sourceProduct.toLowerCase()
    const isFeeForFine = product.startsWith('administratiekosten bekeuring')
    const isFine = product.startsWith('bekeuring')
    const isOwnRisk = product === 'eigen risico schade' || product === 'eigen risico'

    // Uitzonderingen: bekeuring en administratiekosten bekeuring nemen de datum uit de
    // T50-regel zelf, eigen risico uit de direct voorafgaande T25-regel. Overige regels
    // krijgen de laatste dag van de maand vóór de factuurdatum.
    let lineDate = null
    if (isFeeForFine || isFine) {
      lineDate = easyrentDateParts(cells[2])
    } else if (isOwnRisk) {
      const previous = records[index - 1]
      lineDate = easyrentType(previous) === 'T25' ? easyrentDateParts(previous[2]) : null
    } else if (invoice.date) {
      lineDate = endOfPreviousMonth(invoice.date)
    }

    let startDate = lineDate
    let endDate = lineDate
    if (!isFeeForFine && !isFine && !isOwnRisk && invoice.date) {
      const invoiceTime = dateValue(invoice.date)
      if (vehicle.start) {
        startDate = dateValue(vehicle.start) < invoiceTime ? startOfPreviousMonth(invoice.date) : vehicle.start
      }
      if (vehicle.end) {
        endDate = dateValue(vehicle.end) > invoiceTime ? endOfPreviousMonth(invoice.date) : vehicle.end
      }
    }

    const vatCode = textValue(cells[4]).toUpperCase()
    const amount = parseNumber(cells[3])
    const vatRate = easyrentVatRate(vatCode, product)
    const vatAmount = amount === null || vatRate === null ? '' : roundMoney(amount * vatRate / 100)
    const total = vatAmount === '' ? '' : roundMoney(amount + vatAmount)
    const costType = isFine ? 'Bekeuring' : sourceProduct
    const plate = vehicle.plate.replace(/-/g, '')
    // Commentaire bevat altijd de volledige omschrijving uit het bronbestand, bij een
    // bekeuring dus inclusief referentie en kenteken.
    const commentParts = [sourceProduct]
    if (vatRate === null) commentParts.push(`BTW-code niet herkend: ${textValue(cells[4])}`)

    results.push({
      values: [
        'Easyrent',
        invoice.account,
        invoice.number,
        plate,
        costType,
        costType,
        formatDateParts(invoice.date),
        formatDateParts(startDate),
        formatDateParts(endDate),
        '',
        '',
        '',
        amount ?? '',
        vatRate ?? '',
        vatAmount,
        total,
        commentParts.join(' - '),
      ],
      missingPlate: !plate,
      missingAmount: amount === null,
      missingVatRate: vatRate === null,
      invalidDateCount: [invoice.date, startDate, endDate].filter((parts) => !parts).length,
    })
  })
  return results
}

// Ayvens (ook ex-Leaseplan) levert één Excel-export met kolomkoppen (A t/m AR).
const REQUIRED_AYVENS_HEADERS = ['klant', 'externfactuurnummer', 'datumfactuur', 'soortfactuuromschrijving']
const AYVENS_TEXT_COLUMNS = ['tekst1', 'tekst2', 'tekst3', 'tekst4', 'tekst5', 'tekst6', 'tekst7', 'tekst8', 'tekst9', 'tekst10']
const AYVENS_DAMAGE_COLUMNS = [
  ['schadeoorzaakid', 'Schade oorzaak id'],
  ['schadeaard', 'Schade aard'],
  ['datumschade', 'Datum schade'],
  ['plaatsongeval', 'Plaats Ongeval'],
  ['tijdstipongeval', 'Tijdstip Ongeval'],
  ['schadeformulier', 'Schadeformulier'],
  ['expertbedragcasco', 'Expert.bedrag casco'],
]
const AYVENS_TC_TEXT = 'aan ons berekende kosten door tc'
const DUTCH_MONTH_NAMES = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
]

export function findAyvensHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_AYVENS_HEADERS)
}

export function parseAyvensWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findAyvensHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen Ayvens-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal Klant, Extern factuurnummer, Datum factuur en Soort factuuromschrijving.`,
    )
  }
  // Regels zonder Debiteurnummer (A) en Klant (B) zijn totaalregels met alleen bedragen.
  return recordsFromRows(rows, headerIndex)
    .filter((record) => hasValue(record.debiteurnummer) || hasValue(record.klant))
}

function collapseSpaces(value) {
  return textValue(value).replace(/\s+/g, ' ')
}

// Eerste datum als 15-11-2026, 31-10-26 of 'd.d.  02-08-2026 om 17:17 uur' in een tekst.
function firstDateInText(value) {
  const text = textValue(value)
  const pattern = /(?<!\d)(\d{1,2})-(\d{1,2})-(\d{4}|\d{2})(?!\d)/g
  for (const match of text.matchAll(pattern)) {
    let year = Number(match[3])
    if (match[3].length === 2) year += 2000
    const parts = validDateParts(year, Number(match[2]), Number(match[1]))
    if (parts) return parts
  }
  return null
}

// 'Blankenburgverbinding in de maand September.' wordt de laatste dag van die maand: in het
// jaar van de factuur, of het jaar ervoor als die maand na de factuurmaand ligt.
function monthEndInText(value, invoiceDate) {
  if (!invoiceDate) return null
  const match = textValue(value).toLowerCase().match(/maand\s+([a-z]+)/)
  const monthIndex = match ? DUTCH_MONTH_NAMES.indexOf(match[1]) : -1
  if (monthIndex < 0) return null
  const month = monthIndex + 1
  const year = month > invoiceDate.month ? invoiceDate.year - 1 : invoiceDate.year
  return datePartsFromUtc(Date.UTC(year, month, 0))
}

function ayvensProduct(record, mentionsFleetport) {
  if (mentionsFleetport) return 'Poolkosten'
  const description = collapseSpaces(record.faktuuromschrijving ?? record.factuuromschrijving)
  if (description) return description
  if (textValue(record.omsbtwvrijecomp).toUpperCase() === 'BEKEURINGEN HUUR') return 'BEKEURINGEN HUUR'
  if (textValue(record.tekst1).toLowerCase().startsWith(AYVENS_TC_TEXT)) {
    // De kostensoort staat op een vaste plek: 30 tekens van rechts, maximaal 18 tekens lang
    // ('Elektra thuisladen' is de langste).
    const text = String(record.tekst3 ?? '')
    const cost = text.length >= 30 ? text.slice(text.length - 30, text.length - 12).trim() : ''
    if (cost) return cost
  }
  return collapseSpaces(record.tekst1)
}

function ayvensPlate(record) {
  const plate = textValue(record.kenteken)
  if (plate) return { plate, multiple: false }
  // Zonder kenteken het kenteken van het vervangend vervoer; dat veld kan er meerdere
  // bevatten (bijv. T012XF-GXK92T-GBD65K), die moeten dan gecontroleerd worden.
  const replacement = textValue(record.kentekenvervangendvervoer)
  const parts = replacement.split(/[-,;/\s]+/).filter(Boolean)
  return { plate: replacement, multiple: parts.length > 1 && parts.every((part) => part.length >= 5) }
}

function ayvensPeriod(record, invoiceDate) {
  const start = parseDateParts(record.beginperiodedatum)
  const end = parseDateParts(record.eindperiodedatum)
  if (start || end) return { start: start ?? end, end: end ?? start }

  const eventDate = parseDateParts(record.datumschade)
    ?? firstDateInText(record.tekst3)
    ?? monthEndInText(record.tekst3, invoiceDate)
    ?? firstDateInText(record.tekst2)
    ?? firstDateInText(record.tekst5)
    ?? invoiceDate
  return { start: eventDate, end: eventDate }
}

function ayvensComment(record, product) {
  const description = collapseSpaces(record.faktuuromschrijving ?? record.factuuromschrijving) || product
  const head = combinedText([collapseSpaces(record.soortfactuuromschrijving), description])
  const texts = [...AYVENS_TEXT_COLUMNS, 'externbeschikkingsnr'].map((key) => collapseSpaces(record[key])).filter(Boolean).join(' ')
  let damage = ''
  if (hasValue(record.schadeoorzaakid)) {
    damage = AYVENS_DAMAGE_COLUMNS
      .map(([key, label]) => {
        const value = key === 'datumschade' ? formatShortDate(record[key]) || collapseSpaces(record[key]) : collapseSpaces(record[key])
        return value ? `${label}: ${value}` : ''
      })
      .filter(Boolean)
      .join(' - ')
  }
  return combinedText([head, texts, damage])
}

export function mapAyvensRows(records, { supplierName = 'Ayvens' } = {}) {
  return records.map((record) => {
    const invoiceDateRaw = record.datumfactuur ?? ''
    const invoiceDateParts = parseDateParts(invoiceDateRaw)
    const mentionsFleetport = AYVENS_TEXT_COLUMNS.some((key) => /fleetport/i.test(textValue(record[key])))
    const product = ayvensProduct(record, mentionsFleetport)
    const { plate, multiple } = ayvensPlate(record)
    const period = ayvensPeriod(record, invoiceDateParts)
    const amount = parseNumber(record.bedragexclusiefbtw)
    const vatAmount = parseNumber(record.bedragbtw)
    // Een leeg btw-percentage met een btw-bedrag van 0 betekent 0% btw.
    const vatRate = parseNumber(record.percentagebtw) ?? (vatAmount === 0 ? 0 : null)
    const total = parseNumber(record.bedraginclusiefbtw)

    return {
      values: [
        supplierName,
        textValue(record.klant),
        textValue(record.externfactuurnummer),
        plate,
        // Type coût is altijd alleen kolom J; BEKEURINGEN HUUR (kolom L) komt in Produit.
        collapseSpaces(record.soortfactuuromschrijving),
        product,
        formatDateParts(invoiceDateParts),
        formatDateParts(period.start),
        formatDateParts(period.end),
        '',
        '',
        '',
        amount ?? '',
        vatRate ?? '',
        vatAmount ?? '',
        total ?? '',
        ayvensComment(record, product),
      ],
      missingPlate: !plate,
      multiplePlates: multiple,
      missingAmount: amount === null,
      missingVatRate: vatRate === null,
      invalidDateCount: (hasValue(invoiceDateRaw) && !invoiceDateParts ? 1 : 0) + (period.start ? 0 : 1),
    }
  })
}

// MHC levert een pipe-bestand ('|') zonder kopregel. Vaste velden per regel:
// 0 factuurnummer, 1 factuurdatum, 2 regelsoort, 3 debiteurnummer, 7 kenteken,
// 8 kilometerstand; daarna verschilt de indeling per regelsoort.
const MHC_FINE_LABELS = [
  ['In de gemeente', 'Gemeente'],
  ['Plaatsaanduiding', 'Plaats'],
  ['Kenmerk administratie', 'Kenmerk'],
]
const MHC_UNKNOWN_VALUE = /^zie link voor details$/i

function isMhcRow(row) {
  return Array.isArray(row)
    && hasValue(row[0])
    && /^[A-Za-z]+$/.test(textValue(row[2]))
    && parseDateParts(row[1]) !== null
}

export function parseMhcText(text) {
  return text.split(/\r?\n/).filter((line) => line.trim()).map((line) => line.split('|'))
}

export function findMhcHeaderIndex(rows) {
  return rows.findIndex(isMhcRow)
}

export function parseMhcWorksheetRows(rows, sourceName) {
  return rows.filter(isMhcRow).map((cells) => ({ cells, source: sourceName }))
}

function mhcFineValue(lines, label) {
  for (const line of lines) {
    // MHC kapt lange waarden af, waardoor het tweede label (bijv. Feitcode) er direct achter staat.
    const match = line.match(new RegExp(
      `${label}\\s*:\\s*(.+?)(?:\\s{2,}|\\s+(?:Tijdstip|Feitcode|Gecorrig\\.|Fotofilm|Te betalen|Na 2e verh\\.)\\s*:|$)`,
    ))
    if (match) {
      const value = collapseSpaces(match[1])
      return MHC_UNKNOWN_VALUE.test(value) ? '' : value
    }
  }
  return ''
}

// Boeteregels: 13-15 tekstregels (de omschrijving kan over meer regels lopen), daarna
// bedrag excl., bedrag incl. en btw. De bedragen staan direct na de regel 'Beroepdat'.
function mhcFineParts(cells) {
  let amountIndex = cells.findLastIndex((value) => /Beroepdat/.test(textValue(value))) + 1
  if (amountIndex <= 0) {
    amountIndex = cells.findIndex((value, index) => index >= 12
      && [0, 1, 2].every((offset) => !/:/.test(textValue(cells[index + offset])) && parseNumber(cells[index + offset]) !== null))
  }
  const lines = cells.slice(12, amountIndex > 0 ? amountIndex : undefined).map(textValue)
  const descriptionLines = []
  for (const [index, line] of lines.entries()) {
    if (index > 0 && (!line || /:/.test(line))) break
    descriptionLines.push(index === 0 ? line.replace(/^Omschr\. overtreding\s*:\s*/, '') : line)
  }
  return {
    description: collapseSpaces(descriptionLines.join(' ')),
    date: parseDateParts(mhcFineValue(lines, 'Pleegdatum')),
    time: mhcFineValue(lines, 'Tijdstip'),
    details: MHC_FINE_LABELS
      .map(([label, name]) => [name, mhcFineValue(lines, label)])
      .filter(([, value]) => value),
    amounts: amountIndex > 0 ? cells.slice(amountIndex, amountIndex + 3).map(parseNumber) : [null, null, null],
  }
}

// --- MHC-PDF's: vaste Produit-waarden voor OverigeDoorbelastingen en DoorbelastingSchade ---
// Produit wordt samen met Type coût gebruikt voor mapping; daarom alleen vaste teksten,
// nooit nummers of datums uit de PDF.
const MHC_PDF_TYPES = ['OverigeDoorbelastingen', 'DoorbelastingSchade']
const MHC_PLATE_LINE = /^([A-Z0-9]{1,3}-[A-Z0-9]{1,3}-[A-Z0-9]{1,3})\s+\d{6,8}\b/
const MHC_AMOUNT_END = /\s(-?\d{1,3}(?:\.\d{3})*,\d{2})$/
const MHC_BODY_END = /^(Het totaalbedrag|Voor een uitgebreide|Totaal bedrag|Vervaldatum|Mocht u)/
// Toelichtende regels bij een kostenregel (bedrag 0,00 of subtotaal), geen eigen kosten.
const MHC_DETAIL_LABELS = /^(Transport|Incidentnummer|Omschrijving|Feitelijke bestuurder|Reden van inzet|Aantal dagen)\s*:/i

// Volgorde telt: de eerste regel die past bepaalt de Produit.
const MHC_PRODUCT_RULES = [
  [/fleetport|poolbeheer/, 'Poolkosten'],
  [/^tol\b/, 'Tolkosten'],
  [/\bband(en)?\b|schadeband/, 'Bandenschade'],
  [/omschrijving: glas\b/, 'Ruitschade'],
  [/innameschade|conform innamerapport/, 'Innameschade'],
  [/^claim\b|eigen risico/, 'Eigen risico schade'],
  [/schouwing/, 'Schouwingskosten'],
  [/extra (gereden )?kilometers/, 'Extra kilometers'],
  [/vervangend vervoer|vervangende/, 'Vervangend vervoer'],
  [/voortijdige be[eë]indiging/, 'Voortijdige beëindiging'],
  [/overzetten (van )?(het )?contract/, 'Contractoverzetting'],
]

export function mhcPdfProduct(text) {
  const normalized = collapseSpaces(text).toLowerCase()
  return MHC_PRODUCT_RULES.find(([pattern]) => pattern.test(normalized))?.[1] ?? null
}

// Zet pdf.js-tekstitems om naar regels: items op (bijna) dezelfde hoogte, van links naar rechts.
export function pdfItemsToLines(items) {
  const rows = []
  for (const item of items) {
    if (!textValue(item.str)) continue
    const y = item.transform[5]
    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2)
    if (!row) rows.push(row = { y, items: [] })
    row.items.push(item)
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => collapseSpaces(row.items.sort((a, b) => a.transform[4] - b.transform[4]).map((item) => item.str).join(' ')))
}

// Leest per kenteken de kostenregels uit een MHC-PDF en bepaalt de Produit.
export function parseMhcPdfLines(lines, sourceName) {
  const invoice = lines.join('\n').match(/Factuurnummer\s*:\s*([A-Z0-9]+)/)?.[1] ?? ''
  const sections = []
  let section = null
  let inBody = false
  for (const line of lines) {
    const plate = line.match(MHC_PLATE_LINE)
    if (plate) {
      // Op een vervolgpagina staat hetzelfde kenteken opnieuw: dan doorgaan in dezelfde sectie.
      const plateKey = plate[1].replace(/-/g, '')
      section = sections.find((candidate) => candidate.plate === plateKey)
      if (!section) sections.push(section = { plate: plateKey, lines: [], items: [] })
      inBody = true
      continue
    }
    if (!section || !inBody) continue
    if (MHC_BODY_END.test(line) || /^Specificatie/i.test(line)) {
      inBody = false
      continue
    }
    section.lines.push(line)
    const amount = line.match(MHC_AMOUNT_END)
    if (MHC_DETAIL_LABELS.test(line)) {
      const last = section.items.at(-1)
      if (last && /^Omschrijving\s*:/i.test(line)) last.text += ` ${line.replace(MHC_AMOUNT_END, '')}`
      continue
    }
    if (amount && line.replace(MHC_AMOUNT_END, '').trim()) {
      section.items.push({ text: line.replace(MHC_AMOUNT_END, ''), amount: Math.abs(parseNumber(amount[1]) ?? 0) })
    }
  }

  return [{
    source: sourceName,
    pdf: {
      invoice,
      sections: sections.map(({ plate, lines: sectionLines, items }) => {
        const classified = items.map((item) => ({ ...item, product: mhcPdfProduct(item.text) })).filter((item) => item.product)
        // Meerdere kostensoorten op één kenteken: de soort met het hoogste bedrag telt.
        const main = classified.sort((a, b) => b.amount - a.amount)[0]
        return { plate, product: main?.product ?? mhcPdfProduct(sectionLines.join(' ')) }
      }),
    },
  }]
}

function mhcPdfProductIndex(records) {
  const index = new Map()
  for (const { pdf } of records.filter((record) => record.pdf?.invoice)) {
    for (const { plate, product } of pdf.sections) index.set(`${pdf.invoice}|${plate}`, product)
    if (pdf.sections.length === 1) index.set(pdf.invoice, pdf.sections[0].product)
    if (!pdf.sections.length) index.set(pdf.invoice, null)
  }
  return index
}

// Btw-percentage uit bedrag en btw (bijv. 12,18 / 58,00 = 21); '|| 0' voorkomt -0.
function mhcVatRate(net, vat) {
  return net ? Math.round(((vat ?? 0) / net) * 100) || 0 : 0
}

function mhcRow(cells, supplierName, { product, start, end, net, vatRate, vatAmount, total, comment, needsCheck = false }) {
  const invoiceDate = parseDateParts(cells[1])
  const plate = textValue(cells[7])
  return {
    values: [
      supplierName, textValue(cells[3]), textValue(cells[0]), plate, textValue(cells[2]), product,
      formatDateParts(invoiceDate), formatDateParts(start ?? invoiceDate), formatDateParts(end ?? invoiceDate),
      '', '', '', net ?? '', vatRate ?? '', vatAmount ?? '', total ?? '',
      comment ?? combinedText([...new Set([textValue(cells[2]), product])]),
    ],
    missingPlate: !plate,
    needsCheck,
    missingAmount: net === null,
    missingVatRate: vatRate === null,
  }
}

export function mapMhcRows(records, { supplierName = 'MHC' } = {}) {
  const results = []
  let withoutAmounts = 0
  let withoutPdf = 0
  let unrecognized = 0
  const pdfProducts = mhcPdfProductIndex(records)
  for (const { cells } of records.filter((record) => record.cells)) {
    const type = textValue(cells[2])
    const amount = (index) => parseNumber(cells[index])

    if (type === 'LeaseTermijnen') {
      // N (excl.) = leasetarief P + brandstofvoorschot M; btw O = R (lease) + Q (voorschot).
      const period = { start: parseDateParts(cells[18]), end: parseDateParts(cells[19]) }
      const parts = [['Leasetarief', amount(15), amount(17)], ['Brandstofvoorschot', amount(12), amount(16)]]
      for (const [product, net, vat] of parts) {
        if (!net && product === 'Brandstofvoorschot') continue
        results.push(mhcRow(cells, supplierName, {
          product, ...period, net, vatRate: 21, vatAmount: vat, total: net === null ? null : roundMoney(net + (vat ?? 0)),
        }))
      }
      continue
    }

    if (type === 'BrandstofAfrekening') {
      // Geen btw in de bron: N is excl. btw, R is het btw-vrije (0%) deel van het verbruik.
      const period = { start: parseDateParts(cells[18]), end: parseDateParts(cells[19]) }
      const net = amount(13)
      const zeroRated = amount(17) ?? 0
      if (net === null) {
        withoutAmounts += 1
        continue
      }
      const taxable = roundMoney(net - zeroRated)
      if (taxable || !zeroRated) {
        const vat = roundMoney(taxable * 0.21)
        results.push(mhcRow(cells, supplierName, {
          product: 'Brandstof', ...period, net: taxable, vatRate: 21, vatAmount: vat, total: roundMoney(taxable + vat),
        }))
      }
      if (zeroRated) {
        results.push(mhcRow(cells, supplierName, {
          product: 'Brandstof 0% btw', ...period, net: zeroRated, vatRate: 0, vatAmount: 0, total: zeroRated,
        }))
      }
      continue
    }

    if (type === 'Boete') {
      const fine = mhcFineParts(cells)
      const [net, total, vat] = fine.amounts
      if (net === null) {
        withoutAmounts += 1
        continue
      }
      const dateText = [formatDateParts(fine.date), fine.time].filter(Boolean).join(' ')
      results.push(mhcRow(cells, supplierName, {
        product: type,
        start: fine.date,
        end: fine.date,
        net,
        vatRate: mhcVatRate(net, vat),
        vatAmount: vat ?? 0,
        total: total ?? roundMoney(net + (vat ?? 0)),
        comment: combinedText([
          type,
          fine.description,
          dateText && `Pleegdatum: ${dateText}`,
          ...fine.details.map(([name, value]) => `${name}: ${value}`),
        ]),
      }))
      continue
    }

    // Overige soorten (OverigeDoorbelastingen, ContractWijziging, KilometerAfrekening,
    // DoorbelastingSchade, ...): M excl., N incl., O btw.
    const net = amount(12)
    if (net === null) {
      withoutAmounts += 1
      continue
    }
    const vat = amount(14) ?? 0
    let product = type
    let needsCheck = false
    if (MHC_PDF_TYPES.includes(type)) {
      const invoice = textValue(cells[0])
      const pdf = pdfProducts.get(`${invoice}|${textValue(cells[7]).toUpperCase()}`) ?? pdfProducts.get(invoice)
      if (pdf === undefined) withoutPdf += 1
      else if (pdf === null) unrecognized += 1
      if (pdf) product = pdf
      else needsCheck = true
    }
    results.push(mhcRow(cells, supplierName, {
      product,
      needsCheck,
      net,
      vatRate: mhcVatRate(net, vat),
      vatAmount: vat,
      total: amount(13) ?? roundMoney(net + vat),
    }))
  }
  const notices = []
  if (withoutAmounts) notices.push(`${withoutAmounts} MHC-regel(s) zonder bedragen overgeslagen.`)
  if (withoutPdf) notices.push(`Geen PDF gevonden voor ${withoutPdf} regel(s) OverigeDoorbelastingen/DoorbelastingSchade; Produit is daar gelijk aan Type coût (gemarkeerd).`)
  if (unrecognized) notices.push(`Kostensoort in de PDF niet herkend bij ${unrecognized} regel(s); Produit is daar gelijk aan Type coût (gemarkeerd).`)
  if (notices.length) results.notices = notices
  return results
}

// --- VWPFS (Volkswagen Pon Financial Services): Excel-export met één regel per factuurregel ---
const REQUIRED_VWPFS_HEADERS = [
  'factuurnummer',
  'factuurregelbeschrijving',
  'factuurregelbeschrijvingaanvulling',
  'kenteken',
]

export function findVwpfsHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_VWPFS_HEADERS)
}

export function parseVwpfsWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findVwpfsHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen VWPFS-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal Factuurnummer, Factuurregel Beschrijving, Factuurregel Beschrijving Aanvulling en Kenteken.`,
    )
  }
  return recordsFromRows(rows, headerIndex).filter((record) => hasValue(record.factuurnummer))
}

// VWPFS vult lege velden met '-'.
function vwpfsText(value) {
  const text = collapseSpaces(textValue(value))
  return text === '-' ? '' : text
}

// Nederlandse kentekens bestaan uit 6 tekens in een van de vaste sidecodes.
const VWPFS_PLATE_SHAPES = new Set([
  'AA9999', '9999AA', '99AA99', 'AA99AA', 'AAAA99', '99AAAA', '99AAA9',
  '9AAA99', 'AA999A', 'A999AA', 'AAA99A', 'A99AAA', '9AA999', '999AA9',
])

function vwpfsPlateToken(token) {
  const text = textValue(token)
  if (!/^[A-Z0-9]{6}$/.test(text) && !/^[A-Z0-9]{1,3}-[A-Z0-9]{1,4}-[A-Z0-9]{1,3}$/.test(text)) return ''
  const plate = text.replace(/-/g, '')
  const shape = plate.replace(/[A-Z]/g, 'A').replace(/\d/g, '9')
  return plate.length === 6 && VWPFS_PLATE_SHAPES.has(shape) ? plate : ''
}

// Haalt het kenteken uit de omschrijving als de kolom Kenteken '-' bevat. Eerst op vaste
// plekken ('Kenteken V-12-ABC', 'ER700001,X123AB'), daarna het eerste los kenteken in de tekst.
export function vwpfsPlateFromText(value) {
  const text = vwpfsText(value)
  const labeled = text.match(/\bKenteken:?\s+([A-Z0-9-]+)/i)?.[1]
  const fineReference = text.match(/\bER\d+\s*,\s*([A-Z0-9-]+)/)?.[1]
  for (const candidate of [labeled, fineReference]) {
    if (candidate && vwpfsPlateToken(candidate)) return vwpfsPlateToken(candidate)
  }
  for (const token of text.split(/[\s,;:()]+/)) {
    const plate = vwpfsPlateToken(token)
    if (plate) return plate
  }
  return ''
}

// Datums in de omschrijving: 'periode 01/09/2025 t/m 30/09/2025', of één datum na 'd.d.',
// 'aanvraagdatum' of 'DatumTijd:'. Eén datum wordt zowel début als fin.
export function vwpfsTextPeriod(value) {
  const text = vwpfsText(value)
  const period = text.match(/periode\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s+t\/m\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i)
  if (period) {
    const start = parseDateParts(period[1])
    const end = parseDateParts(period[2])
    if (start && end) return { start, end }
  }
  const single = text.match(/(?:\bd\.\s?d\.?|\baanvraagdatum|\bdatumtijd:)\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i)
  const date = single ? parseDateParts(single[1]) : null
  return date ? { start: date, end: date } : null
}

// Kostensoort uit de omschrijving van 'Doorbelasting overige' en verwante regels. Nummers,
// datums en namen doen niet mee; de volgorde telt: de eerste regel die past bepaalt de Produit.
const VWPFS_PRODUCT_RULES = [
  [/reeds eerder gefactureerd/, 'Doorbelasting overige'],
  [/eigen risico/, 'Eigen risico'],
  [/bekeuring|beschikking|parkeerboete|buitenlandboete|harder rijden|km per uur|parkeerbelasting|naheffing/, 'Boete'],
  [/\badm\.?\s*kstn\b/, 'Administratiekosten boete'],
  [/administratiekosten|adminkosten/, 'Administratiekosten tol'],
  // 'Tol' alleen gevolgd door een datum, '(' of niets, zodat een achternaam als Tol niet meetelt.
  [/tolkosten|tolpassage|tolbetaling|\btol a24\b|blankenburg|\btol\s*(\d|\(|$)/, 'Tolkosten'],
  [/kentekenbewijs|buitenlandverklaring/, 'Documentkosten'],
  [/ozon|rooklucht|dierenlucht|reiniging/, 'Reinigingskosten'],
  [/faaltransport/, 'Transportkosten'],
  [/niet reparabele ban(d|\b)/, 'Bandenschade'],
  [/vsb\/win|vierseizoenen|winterband|zomerband/, 'Banden contractueel'],
  [/laadpaal|laadkabel|\blader\b|awesems|\bes sim\b|backoffice|display/, 'Laadpaalkosten'],
  [/brandstof|diesel|benzine|loodvrij|\bkwh\b|laden\b|aftanken|laadkosten/, 'Brandstofafrekening'],
  [/\bvva\b|vervangend vervoer|onderhoud\s*(\/|en\s+)?\s*repar/, 'Vervangend vervoer'],
  [/extra (kilomete?rs|km)|bedrag extra kilom/, 'Kilometerafrekening huur'],
  [/trekhaak|\bhuur\b/, 'Huurkosten'],
  [/bezorgkosten/, 'Bezorgkosten'],
  [/ophaalkosten/, 'Ophaalkosten'],
  [/sleutel/, 'Sleutels'],
  [/poolbeheer|stalling/, 'Poolkosten'],
  [/voorrijkosten/, 'Voorrijkosten reparatie'],
]

export function vwpfsOtherProduct(value) {
  let text = vwpfsText(value)
  // Bij orderregels staat de kostensoort tussen 'Bestuurder <naam>' en '- VOORLOOP'.
  const order = text.match(/\bBestuurder\s+(.*?)\s+-\s+VOORLOOP/i)
  if (order) text = order[1]
  const normalized = text.toLowerCase()
  return VWPFS_PRODUCT_RULES.find(([pattern]) => pattern.test(normalized))?.[1] ?? null
}

const VWPFS_DAMAGE_RULES = [
  [/laadpaal/, 'Laadpaalkosten'],
  [/\bband(en)?\b|reparabele band/, 'Bandenschade'],
  [/\bruit|\bglas\b/, 'Ruitschade'],
  [/onderhoud/, 'Onderhoud doorbelast'],
]

function vwpfsProduct(type, supplement, record) {
  const text = supplement.toLowerCase()
  switch (type.toLowerCase()) {
    case 'doorbelasting aanvullende diensten':
    case 'doorbelasting overige': {
      const product = vwpfsOtherProduct(supplement)
      if (product) return { product }
      // Regels zonder herkenbare omschrijving (leeg, of alleen naam en datum) met de vaste
      // tolbedragen: € 0,50 of € 1,25 met BTW is administratiekosten tol, tot € 2 zonder BTW de tolpassage.
      const net = parseNumber(record.factuurregelbedragexclbtw)
      const vatRate = parseNumber(record.factuurregelbtwpercentage)
      if (vatRate && (net === 0.5 || net === 1.25)) return { product: 'Administratiekosten tol' }
      if (vatRate === 0 && net > 0 && net <= 2) return { product: 'Tolkosten' }
      return { product: type, needsCheck: true }
    }
    case 'doorbelasting brandstof':
      return /laadkosten voor het laden bij een tesla supercharger/.test(text)
        ? { product: 'Brandstofafrekening' }
        : { product: supplement || type }
    case 'doorbelasting pv':
      // BTW 0% is de boete zelf; de administratiekosten worden met BTW gefactureerd.
      return { product: parseNumber(record.factuurregelbtwpercentage) ? 'Administratiekosten boete' : 'Boete' }
    case 'doorbelasting rob':
    case 'doorbelasting schade':
      return { product: VWPFS_DAMAGE_RULES.find(([pattern]) => pattern.test(text))?.[1] ?? 'Schade' }
    case 'doorbelasting vervangend vervoer':
      return { product: /brandstof/.test(text) ? 'Brandstofafrekening' : 'Vervangend vervoer' }
    default:
      return { product: supplement || type }
  }
}

export function mapVwpfsRows(records) {
  let unrecognized = 0
  let platesFromText = 0
  const results = records.map((record) => {
    const type = vwpfsText(record.factuurregelbeschrijving)
    const supplement = vwpfsText(record.factuurregelbeschrijvingaanvulling)
    const { product, needsCheck = false } = vwpfsProduct(type, supplement, record)
    if (needsCheck) unrecognized += 1

    let plate = vwpfsText(record.kenteken).replace(/-/g, '').toUpperCase()
    if (!plate) {
      plate = vwpfsPlateFromText(supplement)
      if (plate) platesFromText += 1
    }

    const invoiceDate = formatShortDate(record.factuurdatum)
    const lineStart = parseDateParts(record.factuurregelbegindatum)
    const lineEnd = parseDateParts(record.factuurregeleinddatum)
    // PV: de begindatum is de datum van de overtreding. Anders gaan datums in de tekst voor.
    const textPeriod = type.toLowerCase() === 'doorbelasting pv' ? null : vwpfsTextPeriod(supplement)
    const isFine = type.toLowerCase() === 'doorbelasting pv'
    const start = formatDateParts(textPeriod?.start ?? lineStart) || invoiceDate
    const end = formatDateParts(textPeriod?.end ?? (isFine ? lineStart : lineEnd)) || start

    const net = parseNumber(record.factuurregelbedragexclbtw)
    const vatRate = parseNumber(record.factuurregelbtwpercentage)
    const vatRaw = parseNumber(record.factuurregelbtwbedrag)
    const vatAmount = vatRaw !== null
      ? roundMoney(vatRaw)
      : (net === null || vatRate === null ? '' : roundMoney(net * vatRate / 100))
    const totalRaw = parseNumber(record.factuurregelbedraginclbtw)
    const total = totalRaw !== null
      ? roundMoney(totalRaw)
      : (net === null || vatAmount === '' ? '' : roundMoney(net + vatAmount))

    return {
      values: [
        'VWPFS',
        textValue(record.klantnummer),
        textValue(record.factuurnummer),
        plate,
        type,
        product,
        invoiceDate,
        start,
        end,
        '',
        '',
        '',
        net === null ? '' : roundMoney(net),
        vatRate ?? '',
        vatAmount,
        total,
        // Met een aanvulling: 'Type coût - Produit - aanvulling'; zonder ('-') alleen de beschrijving.
        supplement ? combinedText([type, product, supplement]) : type,
      ],
      missingPlate: !plate,
      missingAmount: net === null,
      missingVatRate: vatRate === null,
      needsCheck,
    }
  })

  const notices = []
  if (platesFromText) notices.push(`Kenteken uit de omschrijving gehaald bij ${platesFromText} regel(s).`)
  if (unrecognized) notices.push(`Kostensoort niet herkend bij ${unrecognized} regel(s); Produit is daar gelijk aan Type coût (gemarkeerd).`)
  if (notices.length) results.notices = notices
  return results
}

// --- AA Lease: maandelijkse Excel-export (werkblad 'Elektr.fact.') met één regel per factuurregel ---
const REQUIRED_AA_LEASE_HEADERS = ['soortfactuur', 'debiteur', 'kenteken', 'factuurnummer', 'factuuromschrijving1']

export function findAaLeaseHeaderIndex(rows) {
  return findHeaderIndex(rows, REQUIRED_AA_LEASE_HEADERS)
}

export function parseAaLeaseWorksheetRows(rows, sourceName = 'bestand') {
  const headerIndex = findAaLeaseHeaderIndex(rows)
  if (headerIndex < 0) {
    throw new Error(
      `Geen AA Lease-kolomkoppen gevonden in ${sourceName}. Verwacht minimaal Soort factuur, Debiteur, Kenteken, Factuurnummer en Factuur- omschrijving-1.`,
    )
  }
  return recordsFromRows(rows, headerIndex).filter((record) => hasValue(record.factuurnummer))
}

// Vanaf/T/m datum staan als DMMJJ of DDMMJJ zonder voorloopnul (11226 = 1-12-2026).
export function parseAaLeasePeriodDate(value) {
  const digits = textValue(value).replace(/\.0+$/, '')
  if (!/^\d{5,6}$/.test(digits)) return parseDateParts(value)
  const padded = digits.padStart(6, '0')
  return validDateParts(2000 + Number(padded.slice(4)), Number(padded.slice(2, 4)), Number(padded.slice(0, 2)))
}

function aaLeaseMonthPeriod(monthValue, yearValue) {
  const month = parseNumber(monthValue)
  let year = parseNumber(yearValue)
  if (!month || year === null) return null
  if (year < 100) year += 2000
  const start = validDateParts(year, month, 1)
  return start ? { start, end: datePartsFromUtc(Date.UTC(year, month, 0)) } : null
}

// Datum uit de omschrijving: 'd.d. 06-11-2026', de tolpassage 'A24/Blankenburgverbinding 4/10/2026 14:22'
// of 'Brandstofafrekening t/m 20260630' (dan de maand tot en met die datum).
function aaLeaseTextPeriod(text) {
  const single = text.match(/\b(\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/)
  const date = single ? parseDateParts(single[1]) : null
  if (date) return { start: date, end: date }
  const until = text.match(/t\/m\s+(\d{4})(\d{2})(\d{2})\b/)
  const end = until ? validDateParts(Number(until[1]), Number(until[2]), Number(until[3])) : null
  return end ? { start: validDateParts(end.year, end.month, 1), end } : null
}

// Produit per soort kosten (Factuur- omschrijving-1), met waar nodig omschrijving-2.
const AA_LEASE_PRODUCT_RULES = [
  [/^tol\b/, 'Tolkosten'],
  [/^brandstofafrekening/, 'Brandstofafrekening'],
  [/^eigen risico/, 'Eigen risico'],
  [/^vervangend vervoer/, 'Vervangend vervoer'],
  [/^transport/, 'Transportkosten'],
  [/^herrekening contract/, 'Herrekening contract'],
  [/^manco bij inname.*sleutel/, 'Sleutels'],
  [/^manco bij inname/, 'Manco bij inname'],
  [/^rob\b.*(poolbeheer|fleetport)/, 'Poolkosten'],
  [/^rob\b.*\bband(en)?\b/, 'Bandenschade'],
  [/^rob\b.*(\bruit|\bglas\b)/, 'Ruitschade'],
  [/^rob\b/, 'Schade'],
]

function aaLeaseRow(record, { type, product, start, end, net, vatRate, vatAmount, detail, needsCheck = false }) {
  return {
    values: [
      'AA Lease',
      textValue(record.debiteur),
      textValue(record.factuurnummer),
      textValue(record.kenteken).replace(/-/g, '').toUpperCase(),
      type,
      product,
      formatShortDate(record.factuurdatum),
      formatDateParts(start),
      formatDateParts(end),
      '',
      '',
      '',
      net,
      vatRate,
      vatAmount,
      roundMoney(net + vatAmount),
      combinedText([...new Set([type, product, detail].filter(Boolean))]),
    ],
    missingPlate: !textValue(record.kenteken),
    missingAmount: false,
    missingVatRate: false,
    needsCheck,
  }
}

export function mapAaLeaseRows(records) {
  let unrecognized = 0
  const results = []
  records.forEach((record) => {
    const kind = textValue(record.soortfactuur).toUpperCase()
    const description = collapseSpaces(textValue(record.factuuromschrijving1))
    const detail = collapseSpaces(textValue(record.factuuromschrijving2).replace(/^0$/, ''))
    const vatRate = parseNumber(record.btwpctvanderegel) ?? 0
    const lineAmount = roundMoney(parseNumber(record.regelbedrag) ?? 0)
    const vatTotal = parseNumber(record.btwbedrag)
    const lineVat = vatTotal === null ? roundMoney(lineAmount * vatRate / 100) : roundMoney(vatTotal)
    const invoiceDate = parseDateParts(record.factuurdatum)
    const monthPeriod = aaLeaseMonthPeriod(record.factuurmaand, record.factuurjaar)
    const periodStart = parseAaLeasePeriodDate(record.vanafdatum)
    const periodEnd = parseAaLeasePeriodDate(record.tmdatum)

    if (kind === 'MAAND' || kind === 'VOORSCHOT') {
      // Een maandregel bevat het leasetarief (Factuurbedrag) en het brandstofvoorschot
      // (Regelbedrag - Factuurbedrag): elk een eigen Generique-regel. De BTW van het
      // voorschot is het restant, zodat beide samen het BTW-bedrag van de regel geven.
      const start = periodStart ?? monthPeriod?.start ?? invoiceDate
      const end = periodEnd ?? monthPeriod?.end ?? start
      const lease = roundMoney(parseNumber(record.factuurbedrag) ?? 0)
      const advance = roundMoney(lineAmount - lease)
      const leaseVat = roundMoney(lease * vatRate / 100)
      const parts = []
      if (lease !== 0 || advance === 0) parts.push({ type: 'Leasetarief', net: lease, vatAmount: advance === 0 ? lineVat : leaseVat })
      if (advance !== 0) parts.push({ type: 'Brandstofvoorschot', net: advance, vatAmount: lease === 0 ? lineVat : roundMoney(lineVat - leaseVat) })
      parts.forEach((part) => results.push(aaLeaseRow(record, {
        ...part, product: part.type, start, end, vatRate, detail: description,
      })))
      return
    }

    // Losse regels: Type coût is omschrijving-1 zonder wisselende datum ('Brandstofafrekening t/m 20260630').
    const type = description.replace(/\s+t\/m\s+\d{8}$/i, '') || 'Losse factuur'
    const ruleText = `${description} ${detail}`.toLowerCase()
    const product = AA_LEASE_PRODUCT_RULES.find(([pattern]) => pattern.test(ruleText))?.[1]
    if (!product) unrecognized += 1
    const period = aaLeaseTextPeriod(`${detail} ${description}`) ?? monthPeriod
    results.push(aaLeaseRow(record, {
      type,
      product: product ?? type,
      start: period?.start ?? invoiceDate,
      end: period?.end ?? invoiceDate,
      net: lineAmount,
      vatRate,
      vatAmount: lineVat,
      detail: detail || (description !== type ? description : ''),
      needsCheck: !product,
    }))
  })
  if (unrecognized) {
    results.notices = [`Kostensoort niet herkend bij ${unrecognized} regel(s); Produit is daar gelijk aan Type coût (gemarkeerd).`]
  }
  return results
}

export const SUPPLIER_PROCESSORS = {
  'aa-lease': {
    name: 'AA Lease',
    // Ruwe celwaarden: datums blijven Excel-serienummers en Vanaf/T/m blijven tekst (DMMJJ).
    rawValues: true,
    findHeaderIndex: findAaLeaseHeaderIndex,
    parseRows: parseAaLeaseWorksheetRows,
    mapRows: mapAaLeaseRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de AA Lease-kolommen Soort factuur, Debiteur, Kenteken, Factuurnummer en Factuur- omschrijving-1 gevonden in ${fileName}.`,
  },
  vwpfs: {
    name: 'VWPFS',
    // Ruwe celwaarden: datums blijven Excel-serienummers, zodat dd-mm/mm-dd nooit verwisseld wordt.
    rawValues: true,
    findHeaderIndex: findVwpfsHeaderIndex,
    parseRows: parseVwpfsWorksheetRows,
    mapRows: mapVwpfsRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de VWPFS-kolommen Factuurnummer, Factuurregel Beschrijving, Factuurregel Beschrijving Aanvulling en Kenteken gevonden in ${fileName}.`,
  },
  mhc: {
    name: 'MHC',
    rawValues: true,
    parseCsv: (buffer) => parseMhcText(decodeCsvBytes(buffer)),
    // PDF's leveren de kostensoort (Produit) voor OverigeDoorbelastingen en DoorbelastingSchade.
    acceptsPdf: true,
    parsePdfLines: parseMhcPdfLines,
    // Alleen PDF's lezen die nodig zijn: een PDF met het factuurnummer van een andere
    // regelsoort (bijv. lease) als bestandsnaam wordt overgeslagen.
    wantsPdf: (fileName, records) => {
      const name = fileName.replace(/\.pdf$/i, '').trim().toUpperCase()
      const types = records.filter((record) => record.cells && textValue(record.cells[0]).toUpperCase() === name).map((record) => textValue(record.cells[2]))
      return !types.length || types.some((type) => MHC_PDF_TYPES.includes(type))
    },
    findHeaderIndex: findMhcHeaderIndex,
    parseRows: parseMhcWorksheetRows,
    mapRows: mapMhcRows,
    missingSheetMessage: (fileName) => `Geen MHC-factuurregels (factuurnummer|datum|soort|...) gevonden in ${fileName}.`,
  },
  'generique-merger': {
    name: 'Generique-merger',
    rawValues: true,
    // CSV's zelf decoderen: Excel-CSV's zijn ANSI, onze eigen exports ook; oudere UTF-8 kan ook.
    parseCsv: (buffer) => parseCsvText(decodeCsvBytes(buffer)),
    findHeaderIndex: findGeneriqueHeaderIndex,
    parseRows: parseGeneriqueWorksheetRows,
    mapRows: mapGeneriqueRows,
    missingSheetMessage: (fileName) => `Geen Generique-kolommen (Fournisseur, N° Compte, N° Facture, ...) gevonden in ${fileName}.`,
  },
  'ayvens-leaseplan': {
    name: 'Ayvens / Leaseplan',
    rawValues: true,
    findHeaderIndex: findAyvensHeaderIndex,
    parseRows: parseAyvensWorksheetRows,
    mapRows: mapAyvensRows,
    missingSheetMessage: (fileName) => `Geen werkblad met de Ayvens-kolommen Klant, Extern factuurnummer, Datum factuur en Soort factuuromschrijving gevonden in ${fileName}.`,
  },
  easyrent: {
    name: 'Easyrent',
    rawValues: true,
    findHeaderIndex: findEasyrentHeaderIndex,
    parseRows: parseEasyrentWorksheetRows,
    mapRows: mapEasyrentRows,
    missingSheetMessage: (fileName) => `Geen werkblad met Easyrent-regels (recordtypes T10 en T50) gevonden in ${fileName}.`,
  },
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

// Alle exports volgen Excel's "CSV (gescheiden door lijstscheidingsteken) (*.csv)":
// puntkomma als scheidingsteken, Windows-1252 (ANSI) zonder BOM, CRLF-regeleinden en
// aanhalingstekens alleen rond waarden die dat nodig hebben.
const CSV_SEPARATOR = ';'

function csvQuote(text) {
  return /[;"\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function csvCell(value, columnIndex) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if ([12, 14, 15].includes(columnIndex)) return value.toFixed(2).replace('.', ',')
    return String(value).replace('.', ',')
  }

  let text = String(value ?? '')
  // Voorkomt dat Excel tekst als formule uitvoert; getallen zoals -12,50 blijven ongemoeid.
  if (/^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+([.,]\d+)?$/.test(text)) text = `'${text}`
  return csvQuote(text)
}

// Kolommen J, K en L (date d'evenement, km evenement, quantité) blijven altijd leeg.
const GENERIQUE_EMPTY_COLUMNS = [9, 10, 11]

function withEmptyColumns(values) {
  return values.map((value, index) => (GENERIQUE_EMPTY_COLUMNS.includes(index) ? '' : value))
}

export function createGeneriqueCsv(rows) {
  const header = GENERIQUE_HEADERS.map(csvQuote).join(CSV_SEPARATOR)
  const data = rows.map((row) => withEmptyColumns(row.values).map(csvCell).join(CSV_SEPARATOR))
  return `${[header, ...data].join('\r\n')}\r\n`
}

// Windows-1252 wijkt alleen in 0x80-0x9F af van Latin-1.
const WINDOWS_1252_EXTRA = new Map([
  ['€', 0x80], ['‚', 0x82], ['ƒ', 0x83], ['„', 0x84], ['…', 0x85], ['†', 0x86], ['‡', 0x87],
  ['ˆ', 0x88], ['‰', 0x89], ['Š', 0x8a], ['‹', 0x8b], ['Œ', 0x8c], ['Ž', 0x8e], ['‘', 0x91],
  ['’', 0x92], ['“', 0x93], ['”', 0x94], ['•', 0x95], ['–', 0x96], ['—', 0x97], ['˜', 0x98],
  ['™', 0x99], ['š', 0x9a], ['›', 0x9b], ['œ', 0x9c], ['ž', 0x9e], ['Ÿ', 0x9f],
])

export function encodeWindows1252(text) {
  const bytes = []
  for (const character of String(text).normalize('NFC')) {
    const code = character.codePointAt(0)
    if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) bytes.push(code)
    else bytes.push(WINDOWS_1252_EXTRA.get(character) ?? 0x3f) // '?', net als Excel
  }
  return Uint8Array.from(bytes)
}

export function createGeneriqueCsvBytes(rows) {
  return encodeWindows1252(createGeneriqueCsv(rows))
}

// Leest CSV-bytes als UTF-8 (met of zonder BOM) en valt terug op Windows-1252 (ANSI).
export function decodeCsvBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function parseCsvText(text) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) ?? ''
  const separator = [';', '\t', ','].reduce((best, candidate) => (
    firstLine.split(candidate).length > firstLine.split(best).length ? candidate : best
  ), ';')
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoted) {
      if (character !== '"') cell += character
      else if (text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else quoted = false
    } else if (character === '"' && cell === '') quoted = true
    else if (character === separator) {
      row.push(cell)
      cell = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += character
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const GENERIQUE_KEYS = GENERIQUE_HEADERS.map(normalizeHeader)
const GENERIQUE_DATE_COLUMNS = [6, 7, 8, 9]

export function findGeneriqueHeaderIndex(rows) {
  return rows.slice(0, 20).findIndex((row) => {
    const keys = row.map(normalizeHeader)
    return keys.includes('fournisseur') && GENERIQUE_KEYS.filter((key) => keys.includes(key)).length >= 10
  })
}

export function parseGeneriqueWorksheetRows(rows, sourceName) {
  const headerIndex = findGeneriqueHeaderIndex(rows)
  if (headerIndex < 0) return []
  const keys = rows[headerIndex].map(normalizeHeader)
  const used = new Set()
  const columns = GENERIQUE_KEYS.map((key) => {
    const index = keys.indexOf(key)
    if (index >= 0) used.add(index)
    return index
  })
  // Een kop die niet herkend wordt (bijv. 'Type co�t' door een verkeerde codering)
  // valt terug op dezelfde kolompositie als in de Generique, als die nog vrij is.
  columns.forEach((index, position) => {
    if (index < 0 && position < keys.length && !used.has(position)) columns[position] = position
  })

  return rows.slice(headerIndex + 1)
    .filter((row) => row.some(hasValue))
    .map((row) => ({
      source: sourceName,
      values: columns.map((index) => (index >= 0 ? row[index] ?? '' : '')),
    }))
}

function generiqueValue(value, columnIndex) {
  // Echte Excel-datums (serienummers of Date) worden d-m-jjjj; tekst blijft ongewijzigd.
  if (GENERIQUE_DATE_COLUMNS.includes(columnIndex) && (typeof value === 'number' || value instanceof Date)) {
    return formatShortDate(value)
  }
  if (typeof value === 'number') return value
  return String(value ?? '').trim()
}

export function mapGeneriqueRows(records) {
  return records.map((record) => {
    const values = withEmptyColumns(record.values.map(generiqueValue))
    return { values, source: record.source, missingPlate: !values[3] }
  })
}
