import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateMileage,
  categorize,
  dayFromFileName,
  DEFAULT_TOLERANCE,
  dayToDate,
  dayToIso,

  daysPerYear,
  readingThresholds,
  deviationClass,
  financingMethods,
  summarize,
  toDay,
} from '../public/tools/gereden-kilometers/calculation.js'

const day = (iso) => toDay(iso)
const periodStart = day('2026-01-01')
const periodEnd = day('2026-12-31')

function fleetRow(overrides) {
  return {
    'License Plate': 'AB123C',
    'Financing Method': 'OL LEG',
    Powertrain: 'BEV',
    'Fuel Type': 'Electric',
    'CO2 Emission': 0,
    Status: 'Actief',
    'Start Date': '2024-01-01',
    'Registration Date': '2024-01-01',
    'Contract Mileage': 36500,
    ...overrides,
  }
}

test('reads dates from strings, Excel serials and file names', () => {
  assert.equal(dayToIso(toDay('2026-03-15')), '2026-03-15')
  assert.equal(dayToIso(toDay('15-3-2026')), '2026-03-15')
  assert.equal(dayToIso(toDay(46096)), '2026-03-15')
  assert.equal(dayToIso(dayFromFileName('Full Fleetoverview (intern)_20251231_130902.xlsx')), '2025-12-31')
  assert.equal(dayFromFileName('zonder datum.xlsx'), null)
})

test('maps powertrains to the report categories', () => {
  assert.equal(categorize('BEV', 'Electric'), 'electric')
  assert.equal(categorize('PHEV', 'Electric Petrol'), 'phev')
  assert.equal(categorize('MHEV', 'Petrol'), 'hybrid')
  assert.equal(categorize('ICE', 'Diesel'), 'combustion')
  assert.equal(categorize('', ''), 'unknown')
})

test('uses the rate between two readings for a full year', () => {
  const startRows = [fleetRow({ 'Date of Last Mileage': '2025-07-01', 'Vehicle Mileage': 20000 })]
  const endRows = [fleetRow({ 'Date of Last Mileage': '2026-07-01', 'Vehicle Mileage': 56500 })]
  const [row] = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  assert.equal(row.method, 'readings')
  assert.equal(row.activeDays, 365)
  assert.equal(Math.round(row.kmPerDay), 100)
  assert.equal(Math.round(row.km), 36500)
})

test('counts only the active days of a vehicle that left during the period', () => {
  const startRows = [fleetRow({ 'Date of Last Mileage': '2025-06-01', 'Vehicle Mileage': 10000 })]
  const endRows = [fleetRow({
    Status: 'Inactief',
    'Vehicle Exit Date': '2026-01-31',
    'Date of Last Mileage': '2026-01-31',
    'Vehicle Mileage': 34400,
  })]
  const [row] = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  assert.equal(row.activeDays, 31)
  assert.equal(Math.round(row.km), 3100)
})

test('falls back to the reading since first registration for new vehicles', () => {
  const endRows = [fleetRow({
    'Start Date': '2026-07-01',
    'Registration Date': '2026-07-01',
    'Date of Last Mileage': '2026-10-09',
    'Vehicle Mileage': 5000,
  })]
  const [row] = calculateMileage({ startRows: [], endRows, periodStart, periodEnd })
  assert.equal(row.method, 'lifetime')
  assert.equal(row.activeDays, 184)
  assert.equal(Math.round(row.km), 9200)
  assert.ok(row.notes.includes('newInEnd'))
})

test('only handles vehicles with status Actief, Inactief or Inleverproces bezig', () => {
  const endRows = [
    fleetRow({ 'License Plate': 'AA111A', Status: 'Actief' }),
    fleetRow({ 'License Plate': 'BB222B', Status: 'Inleverproces bezig' }),
    fleetRow({ 'License Plate': 'CC333C', Status: 'Inactief', 'Vehicle Exit Date': '2026-06-30' }),
    fleetRow({ 'License Plate': 'DD444D', Status: 'Order : Wacht op aflevering' }),
    fleetRow({ 'License Plate': 'EE555E', Status: 'Annulering' }),
    fleetRow({ 'License Plate': 'FF666F', Status: 'Vehicle selection in process', 'Financing Method': 'OL' }),
  ]
  const plates = calculateMileage({ startRows: [], endRows, periodStart, periodEnd }).map((row) => row.plate).sort()
  assert.deepEqual(plates, ['AA111A', 'BB222B', 'CC333C'])
  assert.deepEqual(financingMethods(endRows), ['OL LEG'])
})

test('falls back to the contract mileage without readings and ignores tiny readings', () => {
  const endRows = [fleetRow({ 'Date of Last Mileage': '2026-12-01', 'Vehicle Mileage': 15 })]
  const [row] = calculateMileage({ startRows: endRows, endRows, periodStart, periodEnd })
  assert.equal(row.method, 'contract')
  assert.equal(Math.round(row.km), 36500)
})

test('filters on financing method and merges duplicate plates', () => {
  const endRows = [
    fleetRow({ 'Date of Last Mileage': '2026-06-01', 'Vehicle Mileage': 0 }),
    fleetRow({ 'Date of Last Mileage': '2026-06-01', 'Vehicle Mileage': 40000 }),
    fleetRow({ 'License Plate': 'ZZ999Z', 'Financing Method': 'STR' }),
    fleetRow({ 'License Plate': '', 'Financing Method': 'MOB' }),
  ]
  assert.deepEqual(financingMethods(endRows), ['OL LEG', 'STR'])
  const results = calculateMileage({ startRows: [], endRows, periodStart, periodEnd })
  assert.equal(results.length, 1)
  assert.equal(results[0].reading2.km, 40000)
})

test('summarizes per category and calculates CO2 for combustion vehicles', () => {
  const endRows = [
    fleetRow({ 'Date of Last Mileage': '2026-06-01', 'Vehicle Mileage': 50000 }),
    fleetRow({ 'License Plate': 'XY987Z', Powertrain: 'ICE', 'Fuel Type': 'Petrol', 'CO2 Emission': 120, 'Contract Mileage': 10000 }),
  ]
  const results = calculateMileage({ startRows: [], endRows, periodStart, periodEnd })
  const summary = summarize(results, periodStart, periodEnd)
  const combustion = summary.byCategory.find((row) => row.key === 'combustion')
  assert.equal(summary.vehicles, 2)
  assert.equal(combustion.vehicles, 1)
  assert.equal(Math.round(combustion.km), 10000)
  assert.equal(combustion.co2Tonnes.toFixed(2), '1.20')
})

test('treats a very high contract mileage as total over the term and flags outliers', () => {
  const endRows = [
    fleetRow({ 'License Plate': 'AA111A', 'Contract Mileage': 150000, 'Contract Duration': 60 }),
    fleetRow({ 'License Plate': 'BB222B', 'Date of Last Mileage': '2026-06-30', 'Vehicle Mileage': 170000 }),
    fleetRow({ 'License Plate': 'CC333C', 'Contract Mileage': 0 }),
  ]
  const startRows = [fleetRow({ 'License Plate': 'BB222B', 'Date of Last Mileage': '2025-12-31', 'Vehicle Mileage': 120000 })]
  const results = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  const byPlate = Object.fromEntries(results.map((row) => [row.plate, row]))
  assert.equal(Math.round(byPlate.AA111A.km), 30000)
  assert.ok(byPlate.AA111A.notes.includes('contractTotal'))
  assert.ok(byPlate.BB222B.notes.includes('implausible'))
  assert.ok(byPlate.CC333C.notes.includes('noData'))
  assert.equal(summarize(results, periodStart, periodEnd).warnings, 3)
})

test('compares kilometres driven with the contractual annual mileage', () => {
  const startRows = [
    fleetRow({ 'License Plate': 'AA111A', 'Contract Mileage': 30000, 'Date of Last Mileage': '2025-12-31', 'Vehicle Mileage': 10000 }),
    fleetRow({ 'License Plate': 'BB222B', 'Contract Mileage': 30000, 'Date of Last Mileage': '2025-12-31', 'Vehicle Mileage': 10000 }),
  ]
  const endRows = [
    fleetRow({ 'License Plate': 'AA111A', 'Contract Mileage': 30000, 'Date of Last Mileage': '2026-12-31', 'Vehicle Mileage': 46500 }),
    fleetRow({ 'License Plate': 'BB222B', 'Contract Mileage': 30000, 'Date of Last Mileage': '2026-12-31', 'Vehicle Mileage': 41000 }),
    fleetRow({ 'License Plate': 'CC333C', 'Contract Mileage': 20000 }),
  ]
  const results = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  const byPlate = Object.fromEntries(results.map((row) => [row.plate, row]))
  assert.equal(Math.round(byPlate.AA111A.expectedKm), 30000)
  assert.equal(Math.round(byPlate.AA111A.deviationPct * 100), 22)
  assert.equal(deviationClass(byPlate.AA111A), 'over')
  assert.equal(deviationClass(byPlate.BB222B), 'within')
  assert.equal(deviationClass(byPlate.BB222B, 0.02), 'over')
  assert.equal(byPlate.CC333C.deviationPct, null)
  assert.equal(deviationClass(byPlate.CC333C), 'none')
  const summary = summarize(results, periodStart, periodEnd)
  assert.deepEqual(summary.deviation.map((row) => row.vehicles), [1, 1, 0, 1])
  assert.equal(Math.round(summary.deviationTotal.expectedKm), 60000)
})

test('writes Excel dates as whole days without a time', () => {
  const date = dayToDate(toDay('2026-03-25'))
  assert.equal(date.toISOString(), '2026-03-25T00:00:00.000Z')
  const serial = date.getTime() / 86400000 + 25569
  assert.equal(serial, Math.floor(serial))
  assert.equal(dayToDate(null), null)
})

test('only trusts odometer readings that are far enough apart', () => {
  const base = { 'Registration Date': '2024-01-01', 'Start Date': '2024-01-01' }
  const startRows = [
    fleetRow({ ...base, 'License Plate': 'SH0RT1', 'Date of Last Mileage': '2026-11-01', 'Vehicle Mileage': 40000 }),
    fleetRow({ ...base, 'License Plate': 'UNST4B', 'Date of Last Mileage': '2026-07-01', 'Vehicle Mileage': 40000 }),
    fleetRow({ ...base, 'License Plate': 'STE4DY', 'Date of Last Mileage': '2026-07-01', 'Vehicle Mileage': 40000 }),
  ]
  const endRows = [
    // 30 dagen: te kort, terugval op km-stand sinds 1e toelating
    fleetRow({ ...base, 'License Plate': 'SH0RT1', 'Date of Last Mileage': '2026-12-01', 'Vehicle Mileage': 45000 }),
    // 120 dagen, 125 km/dag terwijl gemiddeld ~53 km/dag: bruikbaar maar controleren
    fleetRow({ ...base, 'License Plate': 'UNST4B', 'Date of Last Mileage': '2026-10-29', 'Vehicle Mileage': 55000 }),
    // 120 dagen in lijn met het gemiddelde
    fleetRow({ ...base, 'License Plate': 'STE4DY', 'Date of Last Mileage': '2026-10-29', 'Vehicle Mileage': 46000 }),
  ]
  const results = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  const byPlate = Object.fromEntries(results.map((row) => [row.plate, row]))
  assert.equal(byPlate.SH0RT1.method, 'lifetime')
  assert.ok(byPlate.SH0RT1.notes.includes('shortInterval'))
  assert.deepEqual(
    { first: dayToIso(byPlate.SH0RT1.rejectedReadings.first.day), last: dayToIso(byPlate.SH0RT1.rejectedReadings.last.day), days: byPlate.SH0RT1.rejectedReadings.days, minDays: byPlate.SH0RT1.rejectedReadings.minDays },
    { first: '2026-11-01', last: '2026-12-01', days: 30, minDays: 90 },
  )
  assert.equal(byPlate.STE4DY.rejectedReadings, null)
  // De export toont de echte km-standen; km per dag loopt vanaf de datum 1e toelating.
  assert.equal(dayToIso(byPlate.SH0RT1.reading1.day), '2026-11-01')
  assert.equal(dayToIso(byPlate.SH0RT1.reading2.day), '2026-12-01')
  assert.equal(byPlate.SH0RT1.readingDays, 30)
  assert.equal(dayToIso(byPlate.SH0RT1.lifetimeFrom), '2024-01-01')
  assert.equal(byPlate.SH0RT1.kmPerDay, 45000 / (toDay('2026-12-01') - toDay('2024-01-01')))
  assert.equal(byPlate.UNST4B.method, 'readings')
  assert.equal(byPlate.UNST4B.readingDays, 120)
  assert.ok(byPlate.UNST4B.notes.includes('unstable'))
  assert.equal(byPlate.STE4DY.method, 'readings')
  assert.ok(!byPlate.STE4DY.notes.includes('unstable'))
})

test('uses a default deviation tolerance of 15%', () => {
  assert.equal(DEFAULT_TOLERANCE, 0.15)
  const row = { deviationPct: 0.12, deviationKm: 1200 }
  assert.equal(deviationClass(row), 'within')
  assert.equal(deviationClass(row, 0.1), 'over')
  assert.equal(deviationClass({ deviationPct: -0.2, deviationKm: -2000 }), 'under')
})

test('scales the odometer reading thresholds with the period length', () => {
  assert.deepEqual(readingThresholds(365), { minDays: 90, stableDays: 180 })
  assert.deepEqual(readingThresholds(181), { minDays: 45, stableDays: 91 })
  assert.deepEqual(readingThresholds(92), { minDays: 30, stableDays: 46 })
  assert.deepEqual(readingThresholds(31), { minDays: 30, stableDays: 45 })
})

test('accepts readings about a quarter apart for a quarterly report', () => {
  const quarterStart = toDay('2026-10-01')
  const quarterEnd = toDay('2026-12-31')
  const base = { 'Registration Date': '2024-01-01', 'Start Date': '2024-01-01' }
  const startRows = [fleetRow({ ...base, 'Date of Last Mileage': '2026-09-30', 'Vehicle Mileage': 40000 })]
  // 62 dagen en ruim boven het gemiddelde: bij een jaar niet gebruikt, bij een kwartaal wel en zonder controle
  const endRows = [fleetRow({ ...base, 'Date of Last Mileage': '2026-12-01', 'Vehicle Mileage': 48000 })]
  const [row] = calculateMileage({ startRows, endRows, periodStart: quarterStart, periodEnd: quarterEnd })
  assert.equal(row.method, 'readings')
  assert.equal(row.readingDays, 62)
  assert.deepEqual(row.notes, [])
  const [yearRow] = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  assert.equal(yearRow.method, 'lifetime')
  assert.ok(yearRow.notes.includes('shortInterval'))
})

test('judges the reading interval on the active days of a vehicle returned early', () => {
  const base = { 'Registration Date': '2023-06-15', 'Start Date': '2023-06-15' }
  const startRows = [fleetRow({ ...base, 'Date of Last Mileage': '2025-12-29', 'Vehicle Mileage': 27954 })]
  const endRows = [fleetRow({ ...base, Status: 'Inactief', 'Vehicle Exit Date': '2026-02-27', 'Date of Last Mileage': '2026-02-27', 'Vehicle Mileage': 30120 })]
  const [row] = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  assert.equal(row.activeDays, 58)
  assert.equal(row.method, 'readings')
  assert.equal(row.readingDays, 60)
  assert.ok(!row.notes.includes('shortInterval'))
})

test('reads DDMMYYYY dates from file names', () => {
  assert.equal(dayToIso(dayFromFileName('31122025-full-fleetoverview-Dustin.xlsx')), '2025-12-31')
  assert.equal(dayToIso(dayFromFileName('01042025-full-fleetoverview-Shell.xlsx')), '2025-04-01')
  assert.equal(dayToIso(dayFromFileName('Full_Fleetoverview_20261231_Makro.xlsx')), '2026-12-31')
})

test('ignores an odometer reading that does not match the other reading', () => {
  const base = { 'Registration Date': '2022-10-03', 'Start Date': '2022-10-03', 'Contract Mileage': 30000 }
  // Begin-stand van 1.331 km bij een auto van ruim 2 jaar: onmogelijk laag
  const startRows = [
    fleetRow({ ...base, 'License Plate': 'L0W111', 'Date of Last Mileage': '2025-01-15', 'Vehicle Mileage': 1331 }),
    fleetRow({ ...base, 'License Plate': 'M1LL10', 'Date of Last Mileage': '2025-01-15', 'Vehicle Mileage': 60000 }),
  ]
  const endRows = [
    fleetRow({ ...base, 'License Plate': 'L0W111', 'Date of Last Mileage': '2026-05-05', 'Vehicle Mileage': 110888 }),
    // Eind-stand van 1.000.000 km: plaatshouder
    fleetRow({ ...base, 'License Plate': 'M1LL10', 'Date of Last Mileage': '2026-05-05', 'Vehicle Mileage': 1000000 }),
  ]
  const results = calculateMileage({ startRows, endRows, periodStart, periodEnd })
  const byPlate = Object.fromEntries(results.map((row) => [row.plate, row]))
  assert.equal(byPlate.L0W111.method, 'lifetime')
  assert.equal(byPlate.L0W111.lifetimeReading, 2)
  assert.ok(byPlate.L0W111.notes.includes('inconsistent'))
  assert.ok(byPlate.L0W111.kmPerDay < 100)
  assert.equal(byPlate.M1LL10.method, 'lifetime')
  assert.equal(byPlate.M1LL10.lifetimeReading, 1)
  assert.ok(byPlate.M1LL10.kmPerDay < 100)
})

test('uses the contract when the reading since first registration is implausible', () => {
  const endRows = [fleetRow({ 'Registration Date': '2026-05-15', 'Start Date': '2026-05-15', 'Date of Last Mileage': '2026-10-05', 'Vehicle Mileage': 105520, 'Contract Mileage': 30000 })]
  const [row] = calculateMileage({ startRows: [], endRows, periodStart, periodEnd })
  assert.equal(row.method, 'contract')
  assert.ok(row.notes.includes('lifetimeImplausible'))
  assert.equal(Math.round(row.kmPerDay * 365), 30000)
})

test('splits kilometres by calendar year for a period of several years', () => {
  assert.deepEqual(daysPerYear(toDay('2024-01-01'), toDay('2026-12-31')), { 2024: 366, 2025: 365, 2026: 365 })
  const startRows = [fleetRow({ 'Date of Last Mileage': '2023-12-31', 'Vehicle Mileage': 20000 })]
  const endRows = [fleetRow({ 'Date of Last Mileage': '2026-12-31', 'Vehicle Mileage': 129600 })]
  const from = toDay('2024-01-01')
  const results = calculateMileage({ startRows, endRows, periodStart: from, periodEnd })
  const summary = summarize(results, from, periodEnd)
  assert.deepEqual(summary.byYear.map((row) => row.year), [2024, 2025, 2026])
  assert.equal(Math.round(summary.byYear.reduce((sum, row) => sum + row.km, 0)), Math.round(summary.totalKm))
  assert.equal(Math.round(summary.byYear[0].km), 36600)
})
