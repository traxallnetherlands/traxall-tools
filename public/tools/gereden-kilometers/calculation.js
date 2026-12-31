// Rekenlogica voor de rapportage gereden kilometers.
// Vergelijkt twee Full Fleetoverviews (begin en einde van een periode) en schat per
// voertuig de gereden kilometers binnen de periode.

const DAY = 86400000

// Twee km-standen worden pas gebruikt als ze minimaal een kwart van de actieve dagen van het voertuig
// in de periode uit elkaar liggen
// (tussen 30 en 90 dagen). Liggen ze minder dan de helft daarvan uit elkaar (tussen 45 en
// 180 dagen), dan controleren we of het tempo niet sterk afwijkt van het gemiddelde sinds 1e
// toelating. Bij een heel jaar actief is dat 90 en 180 dagen, bij een kwartaal 30 en 46 dagen. Een auto
// die in februari is ingeleverd, wordt zo beoordeeld op zijn eigen korte periode.
export const MIN_READING_DAYS = 90
export const STABLE_READING_DAYS = 180
export const MIN_READING_DAYS_FLOOR = 30
export const STABLE_READING_DAYS_FLOOR = 45
export const MIN_LIFETIME_DAYS = 30

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

export function readingThresholds(periodDays) {
  const days = Number.isFinite(periodDays) && periodDays > 0 ? periodDays : 365
  return {
    minDays: clamp(Math.round(days / 4), MIN_READING_DAYS_FLOOR, MIN_READING_DAYS),
    stableDays: clamp(Math.round(days / 2), STABLE_READING_DAYS_FLOOR, STABLE_READING_DAYS),
  }
}
export const MIN_VALID_MILEAGE = 100
export const MAX_PLAUSIBLE_KM_PER_DAY = 250
export const MIN_ACTIVE_KM_PER_DAY = 3
// Een hoger 'jaarkilometrage' is in de praktijk het totaal over de looptijd.
export const MAX_ANNUAL_CONTRACT_MILEAGE = 100000

export const METHODS = {
  readings: 'Twee km-standen',
  lifetime: 'Km-stand sinds 1e toelating',
  contract: 'Contractueel jaarkilometrage',
  none: 'Geen gegevens',
}

export const CATEGORIES = [
  { key: 'electric', label: 'Elektrisch', template: 'Lease electric vehicles ' },
  { key: 'hybrid', label: 'Hybride (benzine)', template: 'Lease petrol hybrid vehicles' },
  { key: 'phev', label: 'Plug-in hybride', template: 'Lease plug-in-hybrid vehicles' },
  { key: 'combustion', label: 'Verbranding', template: 'Lease combustion vehicles' },
  { key: 'unknown', label: 'Onbekend', template: 'Lease unknown vehicules' },
]

export const DEFAULT_FINANCING = ['OL', 'OL LEG']

// Alleen deze statussen tellen mee; overige statussen zijn bestellingen of annuleringen.
export const ALLOWED_STATUSES = ['Actief', 'Inactief', 'Inleverproces bezig']

export function isAllowedStatus(status) {
  const value = String(status ?? '').trim().toLowerCase()
  return ALLOWED_STATUSES.some((allowed) => allowed.toLowerCase() === value)
}

// Opmerkingen worden als code opgeslagen en in de gekozen taal getoond.
export const NOTES = {
  decreased: 'decreased',
  unchanged: 'unchanged',
  shortInterval: 'shortInterval',
  unstable: 'unstable',
  noData: 'noData',
  missingInEnd: 'missingInEnd',
  newInEnd: 'newInEnd',
  implausible: 'implausible',
  low: 'low',
  contractTotal: 'contractTotal',
  inconsistent: 'inconsistent',
  lifetimeImplausible: 'lifetimeImplausible',
}
export const WARNING_NOTES = [NOTES.unstable, NOTES.decreased, NOTES.implausible, NOTES.low, NOTES.noData, NOTES.contractTotal, NOTES.inconsistent, NOTES.lifetimeImplausible]

// Tempo tussen twee km-standen dat meer dan deze factor hoger ligt dan zowel het gemiddelde sinds
// 1e toelating als het contract, wijst op een foutieve km-stand (bijvoorbeeld 1.000.000 of een
// begin-stand van 1.331 km bij een auto van 3 jaar oud).
export const INCONSISTENT_FACTOR = 2

const COLUMNS = {
  plate: ['License Plate', 'Kenteken'],
  client: ['client', 'Client'],
  entityCode: ['Code Entiteit'],
  entity: ['Entiteit', 'Entity'],
  costCenterCode: ['Code Kostenplaats'],
  costCenter: ['Kostenplaats', 'Cost Center'],
  driverFirstName: ['Driver First Name'],
  driverName: ['Driver Name'],
  brand: ['Brand'],
  model: ['Model'],
  powertrain: ['Powertrain'],
  fuelType: ['Fuel Type'],
  co2: ['CO2 Emission'],
  financing: ['Financing Method'],
  supplier: ['Supplier'],
  contractNumber: ['Contract Number'],
  contractType: ['Contract Type'],
  startDate: ['Start Date'],
  endDate: ['End Date'],
  entryDate: ['Entry Date'],
  contractMileage: ['Contract Mileage'],
  contractDuration: ['Contract Duration'],
  status: ['Status'],
  statusSince: ['Status since'],
  mileageDate: ['Date of Last Mileage'],
  mileage: ['Vehicle Mileage'],
  exitDate: ['Vehicle Exit Date'],
  registrationDate: ['Registration Date'],
}

function pick(row, keys) {
  for (const key of keys) {
    const value = row?.[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') return value
  }
  return ''
}

export function normalizePlate(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const text = String(value ?? '').trim()
  if (!text) return null
  const normalized = /,\d{1,2}$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  const number = Number(normalized)
  return Number.isFinite(number) ? number : null
}

// Zet een datumwaarde om naar een dagnummer (dagen sinds 1-1-1970, zonder tijdzone).
export function toDay(value) {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return Math.round(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / DAY)
  }
  if (typeof value === 'number') {
    if (value < 1) return null
    return Math.floor(value) - 25569
  }
  const text = String(value).trim()
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (match) return Math.round(Date.UTC(+match[1], +match[2] - 1, +match[3]) / DAY)
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (match) return Math.round(Date.UTC(+match[3], +match[2] - 1, +match[1]) / DAY)
  return null
}

// Datum voor Excel: middernacht UTC, zodat Excel een hele dag zonder tijd opslaat.
export function dayToDate(day) {
  if (day === null || day === undefined) return null
  return new Date(day * DAY)
}

export function dayToIso(day) {
  if (day === null || day === undefined) return ''
  return new Date(day * DAY).toISOString().slice(0, 10)
}

export function formatDay(day) {
  if (day === null || day === undefined) return ''
  const date = new Date(day * DAY)
  return `${date.getUTCDate()}-${date.getUTCMonth() + 1}-${date.getUTCFullYear()}`
}

// Haalt de exportdatum uit een bestandsnaam zoals "Full Fleetoverview (intern)_20251231_130902.xlsx".
// Datum uit de bestandsnaam: JJJJMMDD (Full Fleetoverview_20261231_...) of DDMMJJJJ (31122026-full-fleetoverview-...).
export function dayFromFileName(name) {
  const text = String(name ?? '')
  const valid = (year, month, day) => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
    const date = new Date(Date.UTC(year, month - 1, day))
    return date.getUTCMonth() === month - 1 ? Math.round(date.getTime() / DAY) : null
  }
  for (const match of text.matchAll(/(?:^|[^0-9])(\d{8})(?=[^0-9]|$)/g)) {
    const digits = match[1]
    const ymd = /^20\d{2}/.test(digits) ? valid(+digits.slice(0, 4), +digits.slice(4, 6), +digits.slice(6, 8)) : null
    if (ymd !== null) return ymd
    const dmy = /20\d{2}$/.test(digits) ? valid(+digits.slice(4, 8), +digits.slice(2, 4), +digits.slice(0, 2)) : null
    if (dmy !== null) return dmy
  }
  return null
}

export function categorize(powertrain, fuelType) {
  const train = String(powertrain ?? '').trim().toUpperCase()
  const fuel = String(fuelType ?? '').trim().toUpperCase()
  if (train === 'BEV' || train === 'FCEV' || (!train && fuel === 'ELECTRIC')) return 'electric'
  if (train === 'PHEV' || (!train && fuel === 'ELECTRIC PETROL')) return 'phev'
  if (train === 'HEV' || train === 'MHEV') return 'hybrid'
  if (train === 'ICE' || (!train && (fuel === 'PETROL' || fuel === 'DIESEL'))) return 'combustion'
  return 'unknown'
}

function vehicleFromRow(row) {
  const get = (key) => pick(row, COLUMNS[key])
  const mileage = toNumber(get('mileage'))
  const statusSince = toDay(get('statusSince'))
  return {
    plate: normalizePlate(get('plate')),
    displayPlate: String(get('plate')).trim(),
    client: String(get('client')).trim(),
    entity: String(get('entity')).trim(),
    entityCode: String(get('entityCode')).trim(),
    costCenter: String(get('costCenter')).trim(),
    costCenterCode: String(get('costCenterCode')).trim(),
    driver: [get('driverFirstName'), get('driverName')].map((v) => String(v).trim()).filter(Boolean).join(' '),
    brand: String(get('brand')).trim(),
    model: String(get('model')).trim(),
    powertrain: String(get('powertrain')).trim(),
    fuelType: String(get('fuelType')).trim(),
    co2: toNumber(get('co2')) ?? 0,
    financing: String(get('financing')).trim(),
    supplier: String(get('supplier')).trim(),
    contractNumber: String(get('contractNumber')).trim(),
    contractType: String(get('contractType')).trim(),
    startDate: toDay(get('startDate')),
    endDate: toDay(get('endDate')),
    entryDate: toDay(get('entryDate')),
    contractMileage: toNumber(get('contractMileage')) ?? 0,
    contractDuration: toNumber(get('contractDuration')) ?? 0,
    status: String(get('status')).trim(),
    statusSince,
    exitDate: toDay(get('exitDate')),
    registrationDate: toDay(get('registrationDate')),
    reading: mileage !== null && mileage > MIN_VALID_MILEAGE && toDay(get('mileageDate')) !== null
      ? { day: toDay(get('mileageDate')), km: mileage }
      : null,
  }
}

function statusRank(status) {
  if (/^actief$/i.test(status)) return 3
  if (/inlever/i.test(status)) return 2
  if (/inactief/i.test(status)) return 1
  return 0
}

// Voegt dubbele regels van hetzelfde kenteken samen tot een voertuig.
function indexFleet(rows) {
  const vehicles = new Map()
  for (const row of rows || []) {
    const vehicle = vehicleFromRow(row)
    if (!vehicle.plate) continue
    const current = vehicles.get(vehicle.plate)
    if (!current) {
      vehicles.set(vehicle.plate, vehicle)
      continue
    }
    const preferNew = statusRank(vehicle.status) > statusRank(current.status)
      || (statusRank(vehicle.status) === statusRank(current.status) && (vehicle.startDate ?? -Infinity) > (current.startDate ?? -Infinity))
    const base = preferNew ? vehicle : current
    const other = preferNew ? current : vehicle
    const readings = [base.reading, other.reading].filter(Boolean)
    base.reading = readings.sort((a, b) => b.day - a.day || b.km - a.km)[0] || null
    vehicles.set(vehicle.plate, base)
  }
  return vehicles
}

export function financingMethods(...fleets) {
  const methods = new Set()
  for (const rows of fleets) {
    for (const row of rows || []) {
      if (!normalizePlate(pick(row, COLUMNS.plate))) continue
      if (!isAllowedStatus(pick(row, COLUMNS.status))) continue
      methods.add(String(pick(row, COLUMNS.financing)).trim() || '(leeg)')
    }
  }
  return [...methods].sort((a, b) => a.localeCompare(b, 'nl'))
}

// Bepaalt welk overzicht het begin- en welk het eindbestand is op basis van de nieuwste km-standdatum.
export function latestMileageDay(rows) {
  let latest = null
  for (const row of rows || []) {
    const day = toDay(pick(row, COLUMNS.mileageDate))
    if (day !== null && (latest === null || day > latest)) latest = day
  }
  return latest
}

function activeWindow(vehicle, periodStart, periodEnd, missingInEnd) {
  const start = vehicle.startDate ?? vehicle.entryDate ?? vehicle.registrationDate
  let end = null
  if (/inactief/i.test(vehicle.status)) end = vehicle.exitDate ?? vehicle.statusSince
  else if (vehicle.exitDate !== null && vehicle.exitDate <= periodEnd) end = vehicle.exitDate
  const from = Math.max(periodStart, start ?? periodStart)
  const to = Math.min(periodEnd, end ?? periodEnd)
  const notStarted = start === null && !vehicle.reading
  if (notStarted || to < from) return { from, to, days: 0, start, end, missingInEnd }
  return { from, to, days: to - from + 1, start, end, missingInEnd }
}

function determineRate(vehicle, readings, thresholds = readingThresholds(365)) {
  // Dezelfde stand in beide overzichten (geen nieuwe km-stand doorgegeven) telt als één stand.
  const sorted = readings
    .filter(Boolean)
    .sort((a, b) => a.day - b.day)
    .filter((reading, index, list) => index === 0 || reading.day !== list[index - 1].day || reading.km !== list[index - 1].km)
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  const notes = []

  const origin = vehicle.registrationDate ?? vehicle.startDate
  let rejected = null
  if (first && last && last.day - first.day >= thresholds.minDays) {
    if (last.km > first.km) {
      const rate = (last.km - first.km) / (last.day - first.day)
      const lifetimeOf = (reading) => (origin !== null && reading.day - origin >= MIN_LIFETIME_DAYS ? reading.km / (reading.day - origin) : null)
      const lifetime2 = lifetimeOf(last)
      const lifetime1 = lifetimeOf(first)
      const contractRate = contractAnnual(vehicle).annual / 365
      const inconsistent = lifetime2 !== null && lifetime2 > 0 && rate > INCONSISTENT_FACTOR * lifetime2
        && (contractRate <= 0 || rate > INCONSISTENT_FACTOR * contractRate)
      if (inconsistent) {
        // Eén van de standen klopt niet. Gebruik de stand die op zichzelf een geloofwaardig gemiddelde geeft.
        const info = { between: rate, lifetime: lifetime2 }
        if (lifetime2 <= MAX_PLAUSIBLE_KM_PER_DAY) {
          return { method: 'lifetime', rate: lifetime2, reading1: first, reading2: last, lifetimeFrom: origin, lifetimeReading: 2, notes: [NOTES.inconsistent], inconsistent: info }
        }
        if (lifetime1 !== null && lifetime1 > 0 && lifetime1 <= MAX_PLAUSIBLE_KM_PER_DAY) {
          return { method: 'lifetime', rate: lifetime1, reading1: first, reading2: last, lifetimeFrom: origin, lifetimeReading: 1, notes: [NOTES.inconsistent], inconsistent: { ...info, lifetime: lifetime1 } }
        }
        if (contractRate > 0) {
          return { method: 'contract', rate: contractRate, reading1: first, reading2: last, notes: [NOTES.inconsistent], inconsistent: info }
        }
      }
      if (last.day - first.day < thresholds.stableDays && lifetime2 !== null) {
        if (lifetime2 > 0 && (rate / lifetime2 > 2 || rate / lifetime2 < 0.5)) notes.push(NOTES.unstable)
      }
      return { method: 'readings', rate, reading1: first, reading2: last, notes }
    }
    notes.push(last.km < first.km ? NOTES.decreased : NOTES.unchanged)
  } else if (first && last && first !== last) {
    notes.push(NOTES.shortInterval)
    // Bewaar de afgekeurde standen, zodat de opmerking kan tonen om welke standen het gaat.
    rejected = { first, last, days: last.day - first.day, minDays: thresholds.minDays }
  }

  const latest = last
  if (latest && origin !== null && latest.day - origin >= MIN_LIFETIME_DAYS) {
    const lifetimeRate = latest.km / (latest.day - origin)
    const contractRate = contractAnnual(vehicle).annual / 365
    if (lifetimeRate > MAX_PLAUSIBLE_KM_PER_DAY && contractRate > 0) {
      // Te hoog gemiddelde sinds 1e toelating: de km-teller begon waarschijnlijk niet bij die datum
      // (bijvoorbeeld een geïmporteerde of gebruikte auto). Gebruik het contract.
      return { method: 'contract', rate: contractRate, reading1: first !== latest ? first : null, reading2: latest, notes: [...notes, NOTES.lifetimeImplausible], rejected, lifetimeRate }
    }
    return {
      method: 'lifetime',
      rate: latest.km / (latest.day - origin),
      // Toon de echte km-standen; de berekening loopt vanaf de datum 1e toelating (lifetimeFrom).
      reading1: first !== latest ? first : null,
      reading2: latest,
      lifetimeFrom: origin,
      lifetimeReading: 2,
      notes,
      rejected,
    }
  }

  const contract = contractAnnual(vehicle)
  if (contract.annual > 0) {
    return { method: 'contract', rate: contract.annual / 365, reading1: first || null, reading2: last && last !== first ? last : null, notes, rejected }
  }

  notes.push(NOTES.noData)
  return { method: 'none', rate: 0, reading1: first || null, reading2: null, notes, rejected }
}

// Contractueel jaarkilometrage; een waarde boven de grens is het totaal over de looptijd.
export function contractAnnual(vehicle) {
  const mileage = vehicle.contractMileage || 0
  if (mileage > MAX_ANNUAL_CONTRACT_MILEAGE && vehicle.contractDuration > 0) {
    return { annual: (mileage * 12) / vehicle.contractDuration, converted: true }
  }
  return { annual: mileage, converted: false }
}

export const DEFAULT_TOLERANCE = 0.15

// Beoordeelt de afwijking ten opzichte van het contract: over, within, under of none.
export function deviationClass(row, tolerance = DEFAULT_TOLERANCE) {
  if (row.deviationPct === null || row.deviationPct === undefined) return 'none'
  if (row.deviationPct > tolerance) return 'over'
  if (row.deviationPct < -tolerance) return 'under'
  return 'within'
}

/**
 * Berekent de gereden kilometers per voertuig.
 * @param {object} options
 * @param {object[]} options.startRows  regels uit het Full Fleetoverview aan het begin van de periode
 * @param {object[]} options.endRows    regels uit het Full Fleetoverview aan het einde van de periode
 * @param {number} options.periodStart  dagnummer (zie toDay) van de eerste dag van de periode
 * @param {number} options.periodEnd    dagnummer van de laatste dag van de periode (inclusief)
 * @param {string[]} [options.financing] financieringsvormen die meetellen
 */
export function calculateMileage({ startRows, endRows, periodStart, periodEnd, financing = DEFAULT_FINANCING }) {
  if (periodStart === null || periodEnd === null || periodEnd < periodStart) {
    throw new Error('Kies een geldige periode.')
  }
  const startFleet = indexFleet(startRows)
  const endFleet = indexFleet(endRows)
  const included = new Set(financing)
  const plates = new Set([...startFleet.keys(), ...endFleet.keys()])
  const results = []

  for (const plate of plates) {
    const before = startFleet.get(plate) || null
    const after = endFleet.get(plate) || null
    const vehicle = [after, before].find((candidate) => candidate && isAllowedStatus(candidate.status))
    if (!vehicle) continue
    const financingKey = vehicle.financing || '(leeg)'
    if (!included.has(financingKey)) continue

    const window = activeWindow(vehicle, periodStart, periodEnd, !after)
    if (window.days <= 0) continue

    const rate = determineRate(vehicle, [before?.reading, after?.reading], readingThresholds(window.days))
    const notes = [...rate.notes]
    const contract = contractAnnual(vehicle)
    if (contract.converted) notes.push(NOTES.contractTotal)
    if (!after) notes.push(NOTES.missingInEnd)
    if (!before) notes.push(NOTES.newInEnd)
    if (rate.rate > MAX_PLAUSIBLE_KM_PER_DAY) notes.push(NOTES.implausible)
    if (rate.method !== 'none' && rate.rate < MIN_ACTIVE_KM_PER_DAY && /^actief$/i.test(vehicle.status) && window.days >= 90) notes.push(NOTES.low)

    const km = rate.rate * window.days
    const category = categorize(vehicle.powertrain, vehicle.fuelType)
    const co2Tonnes = category === 'electric' ? 0 : (vehicle.co2 * km) / 1e6
    // Vergelijking met het contract; niet zinvol als de km zelf op het contract zijn geschat.
    const comparable = contract.annual > 0 && rate.method !== 'contract' && rate.method !== 'none'
    const expectedKm = contract.annual > 0 ? (contract.annual / 365) * window.days : null

    results.push({
      ...vehicle,
      category,
      statusStart: before?.status || '',
      statusEnd: after?.status || '',
      activeFrom: window.from,
      activeTo: window.to,
      activeDays: window.days,
      reading1: rate.reading1,
      reading2: rate.reading2,
      readingDays: rate.reading1 && rate.reading2 ? rate.reading2.day - rate.reading1.day : null,
      rejectedReadings: rate.rejected ?? null,
      lifetimeFrom: rate.lifetimeFrom ?? null,
      lifetimeReading: rate.lifetimeReading ?? null,
      inconsistentReadings: rate.inconsistent ?? null,
      lifetimeRate: rate.lifetimeRate ?? null,
      method: rate.method,
      kmPerDay: rate.rate,
      km,
      co2Tonnes,
      contractAnnual: contract.annual,
      expectedKm,
      deviationKm: comparable ? km - expectedKm : null,
      deviationPct: comparable && expectedKm > 0 ? km / expectedKm - 1 : null,
      notes,
    })
  }

  results.sort((a, b) => b.km - a.km || a.plate.localeCompare(b.plate))
  return results
}

// Dagen van een voertuig per kalenderjaar binnen zijn actieve periode.
export function daysPerYear(from, to) {
  const years = {}
  if (from === null || to === null || to < from) return years
  const firstYear = new Date(from * DAY).getUTCFullYear()
  const lastYear = new Date(to * DAY).getUTCFullYear()
  for (let year = firstYear; year <= lastYear; year += 1) {
    const start = Math.max(from, Math.round(Date.UTC(year, 0, 1) / DAY))
    const end = Math.min(to, Math.round(Date.UTC(year, 11, 31) / DAY))
    if (end >= start) years[year] = end - start + 1
  }
  return years
}

export function periodYears(periodStart, periodEnd) {
  return Object.keys(daysPerYear(periodStart, periodEnd)).map(Number)
}

export function summarize(results, periodStart, periodEnd, tolerance = DEFAULT_TOLERANCE) {
  const byCategory = CATEGORIES.map((category) => {
    const rows = results.filter((row) => row.category === category.key)
    return {
      ...category,
      vehicles: rows.length,
      km: rows.reduce((sum, row) => sum + row.km, 0),
      co2Tonnes: rows.reduce((sum, row) => sum + row.co2Tonnes, 0),
    }
  })
  const group = (key) => {
    const map = new Map()
    for (const row of results) {
      const name = row[key] || '(leeg)'
      const entry = map.get(name) || { name, vehicles: 0, km: 0, co2Tonnes: 0 }
      entry.vehicles += 1
      entry.km += row.km
      entry.co2Tonnes += row.co2Tonnes
      map.set(name, entry)
    }
    return [...map.values()].sort((a, b) => b.km - a.km)
  }
  const totalKm = results.reduce((sum, row) => sum + row.km, 0)
  const deviation = ['over', 'within', 'under', 'none'].map((key) => {
    const rows = results.filter((row) => deviationClass(row, tolerance) === key)
    const sum = (field) => rows.reduce((total, row) => total + (row[field] || 0), 0)
    return { key, vehicles: rows.length, km: sum('km'), expectedKm: sum('expectedKm'), deviationKm: sum('deviationKm') }
  })
  const compared = deviation.filter((row) => row.key !== 'none')
  const comparedKm = compared.reduce((total, row) => total + row.km, 0)
  const comparedExpected = compared.reduce((total, row) => total + row.expectedKm, 0)
  return {
    tolerance,
    deviation,
    deviationTotal: {
      vehicles: compared.reduce((total, row) => total + row.vehicles, 0),
      km: comparedKm,
      expectedKm: comparedExpected,
      deviationKm: comparedKm - comparedExpected,
      deviationPct: comparedExpected ? comparedKm / comparedExpected - 1 : 0,
    },
    periodStart,
    periodEnd,
    periodDays: periodEnd - periodStart + 1,
    vehicles: results.length,
    totalKm,
    averageKm: results.length ? totalKm / results.length : 0,
    co2Tonnes: results.reduce((sum, row) => sum + row.co2Tonnes, 0),
    byCategory,
    byYear: periodYears(periodStart, periodEnd).map((year) => {
      let vehicles = 0
      let km = 0
      let co2Tonnes = 0
      for (const row of results) {
        const days = daysPerYear(row.activeFrom, row.activeTo)[year] || 0
        if (!days) continue
        vehicles += 1
        km += row.kmPerDay * days
        co2Tonnes += row.km ? (row.co2Tonnes * days) / row.activeDays : 0
      }
      return { year, vehicles, km, co2Tonnes }
    }),
    byMethod: Object.keys(METHODS).map((key) => {
      const rows = results.filter((row) => row.method === key)
      return { key, name: METHODS[key], vehicles: rows.length, km: rows.reduce((sum, row) => sum + row.km, 0) }
    }),
    byEntity: group('entity'),
    bySupplier: group('supplier'),
    warnings: results.filter((row) => row.notes.some((note) => WARNING_NOTES.includes(note))).length,
  }
}
