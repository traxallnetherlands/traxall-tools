import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createGeneriqueCsv,
  findArvalHeaderIndex,
  formatShortDate,
  mapArvalRows,
  parseArvalWorksheetRows,
  parseNumber,
} from '../public/tools/factuurverwerking/processing.js'

test('finds Arval headers after introductory rows and normalizes line breaks', () => {
  const rows = [
    ['ARVAL Facturen'],
    ['factuurnr', 'debiteurnr', 'factuurdatum', 'Contractuele\neinddatum', 'bedrag'],
  ]

  assert.equal(findArvalHeaderIndex(rows), 1)
  assert.deepEqual(parseArvalWorksheetRows(rows), [])
})

test('maps Dutch month dates and Arval cost fields to the Generique columns', () => {
  const records = parseArvalWorksheetRows([
    [
      'factuurnr', 'debiteurnr', 'factuurdatum', 'periode begin',
      'Contractuele\neinddatum', 'bedrag', 'perc. BTW', 'kostensoort',
      'omschrijving', 'item', 'specificatie',
    ],
    [
      'INV-1', '000123', '15 nov 2026', '20 dec 2023', '31 dec 2026',
      '100,00', '21', 'INZT', 'BRST', 'CWYZ', 'jaarafrekening matrix contract',
    ],
  ])
  const [result] = mapArvalRows(records)

  assert.equal(result.values[0], 'Arval')
  assert.equal(result.values[1], '000123')
  assert.equal(result.values[4], 'INZT/BRST/CWYZ/jaarafrekening matrix contract')
  assert.equal(result.values[5], 'INZT/BRST/CWYZ/jaarafrekening matrix contract')
  assert.equal(result.values[6], '15-11-2026')
  assert.equal(result.values[7], '20-12-2023')
  assert.equal(result.values[8], '31-12-2026')
  assert.equal(result.values[12], 100)
  assert.equal(result.values[13], 21)
  assert.equal(result.values[14], 21)
  assert.equal(result.values[15], 121)
  assert.equal(result.values[16], 'INZT/BRST/CWYZ/jaarafrekening matrix contract')
})

test('falls back to the other period date when a period date is missing or invalid', () => {
  const records = parseArvalWorksheetRows([
    [
      'factuurnr', 'debiteurnr', 'bedrag', 'factuurdatum',
      'periode begin', 'Contractuele\neinddatum',
    ],
    ['INV-1', '000123', '1', '15 nov 2026', '', '20 dec 2023'],
    ['INV-2', '000123', '1', '15 nov 2026', '20 dec 2023', ''],
    ['INV-3', '000123', '1', '15 nov 2026', 'ongeldige datum', '31 dec 2026'],
  ])
  const results = mapArvalRows(records)

  assert.equal(results[0].values[7], '20-12-2023')
  assert.equal(results[0].values[8], '20-12-2023')
  assert.equal(results[1].values[7], '20-12-2023')
  assert.equal(results[1].values[8], '20-12-2023')
  assert.equal(results[2].values[7], '31-12-2026')
  assert.equal(results[2].values[8], '31-12-2026')
  assert.equal(results[2].invalidDateCount, 1)
})

test('excludes numeric and alphanumeric references from type and product but keeps the full comment', () => {
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'bedrag', 'perc. BTW', 'kostensoort', 'omschrijving', 'item', 'specificatie'],
    ['INV-2', '000456', '1.234,56', '0', 'Onderhoud', 'Reparatie', 'Arbeid', 'NH2600125899'],
  ])
  const [result] = mapArvalRows(records)

  assert.equal(parseNumber('1.234,56'), 1234.56)
  assert.equal(result.values[4], 'Onderhoud/Reparatie/Arbeid')
  assert.equal(result.values[5], 'Onderhoud/Reparatie/Arbeid')
  assert.equal(result.values[12], 1234.56)
  assert.equal(result.values[14], 0)
  assert.equal(result.values[15], 1234.56)
  assert.equal(result.values[16], 'Onderhoud/Reparatie/Arbeid/NH2600125899')
})

test('flags missing license plates and falls back to invoice date for both periods', () => {
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'factuurdatum', 'bedrag', 'perc. BTW', 'Kenteken'],
    ['INV-3', '000789', '2024-03-05', '50', '0', ''],
  ])
  const [result] = mapArvalRows(records)

  assert.equal(result.values[3], '')
  assert.equal(result.values[7], '05-03-2024')
  assert.equal(result.values[8], '05-03-2024')
  assert.equal(result.missingPlate, true)
  assert.equal(formatShortDate(45356), '05-03-2024')
})

test('exports all Generique columns as semicolon-separated CSV with Dutch decimals', () => {
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'bedrag', 'perc. BTW', 'Kenteken'],
    ['INV-4', '000123', '100,00', '21', 'AA-00-BB'],
  ])
  const csv = createGeneriqueCsv(mapArvalRows(records))
  const [header, data] = csv.slice(1).split('\r\n')

  assert.equal(header.split(';').length, 17)
  assert.equal(data.split(';').length, 17)
  assert.match(data, /;100,00;21;21,00;121,00;/)
})
