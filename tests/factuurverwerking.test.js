import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createGeneriqueCsv,
  createGeneriqueCsvBytes,
  decodeCsvBytes,
  encodeWindows1252,
  GENERIQUE_HEADERS,
  mapGeneriqueRows,
  mapMhcRows,
  mhcPdfProduct,
  parseMhcPdfLines,
  pdfItemsToLines,
  parseMhcText,
  parseMhcWorksheetRows,
  parseCsvText,
  parseGeneriqueWorksheetRows,
  findAlphabetHeaderIndex,
  findArvalHeaderIndex,
  findAthlonHeaderIndex,
  findAyvensHeaderIndex,
  findEasyrentHeaderIndex,
  formatShortDate,
  mapAthlonRows,
  mapAyvensRows,
  mapEasyrentRows,
  parseAthlonWorksheetRows,
  parseAyvensWorksheetRows,
  parseEasyrentWorksheetRows,
  mapAlphabetRows,
  mapVwpfsRows,
  mapAaLeaseRows,
  parseAaLeasePeriodDate,
  parseAaLeaseWorksheetRows,
  parseVwpfsWorksheetRows,
  vwpfsOtherProduct,
  vwpfsPlateFromText,
  mapArvalRows,
  parseAlphabetWorksheetRows,
  parseArvalWorksheetRows,
  parseNumber,
  SUPPLIER_PROCESSORS,
} from '../public/tools/factuurverwerking/processing.js'

const ALPHABET_HEADERS = [
  'Record-soort', 'Debiteurnummer', 'Factuurdatum', 'Factuurnummer', 'Omschrijving',
  'Bedrag basis btw hoog', 'Bedrag basis btw laag', 'Bedrag basis btw nul', 'Bedrag btw',
  'Bedrag lease', 'Bedrag brandstof', 'Bedrag diversen', 'Kenteken',
  'Datum aanvang periode', 'Datum einde periode', 'Aanslagnummer overtreding',
  'Datum overtreding', 'Soort bekeuring', 'Schadenummer', 'Schadedatum', 'Factuurtekst',
]

function alphabetRecords(...lines) {
  const rows = [ALPHABET_HEADERS, ...lines.map((line) => ALPHABET_HEADERS.map((header) => line[header] ?? ''))]
  return parseAlphabetWorksheetRows(rows)
}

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
  assert.equal(result.values[7], '5-3-2024')
  assert.equal(result.values[8], '5-3-2024')
  assert.equal(result.missingPlate, true)
  assert.equal(formatShortDate(45356), '5-3-2024')
})

test('exports all Generique columns as semicolon-separated CSV with Dutch decimals', () => {
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'bedrag', 'perc. BTW', 'Kenteken'],
    ['INV-4', '000123', '100,00', '21', 'AA-00-BB'],
  ])
  const csv = createGeneriqueCsv(mapArvalRows(records))
  const [header, data, end] = csv.split('\r\n')

  assert.equal(header, GENERIQUE_HEADERS.join(';'))
  assert.equal(data.split(';').length, 17)
  assert.match(data, /;100,00;21;21,00;121,00;/)
  assert.equal(end, '')
})

test('writes CSV like Excel "CSV (gescheiden door lijstscheidingsteken)": ANSI, no BOM, quotes only when needed', () => {
  const row = { values: ['Ayvens', '1', 'F-1', 'AB-12-CD', 'Type', 'Prod; met "quote"', '1-2-2026', '', '', '', '', '', -12.5, 21, 0, -12.5, '=SOM(A1) €'] }
  const csv = createGeneriqueCsv([row])
  const data = csv.split('\r\n')[1]
  assert.equal(data, 'Ayvens;1;F-1;AB-12-CD;Type;"Prod; met ""quote""";1-2-2026;;;;;;-12,50;21;0,00;-12,50;\'=SOM(A1) €')

  const bytes = createGeneriqueCsvBytes([row])
  assert.notEqual(bytes[0], 0xef) // geen UTF-8 BOM
  assert.deepEqual([...encodeWindows1252('N° coût €')], [0x4e, 0xb0, 0x20, 0x63, 0x6f, 0xfb, 0x74, 0x20, 0x80])
  assert.equal(decodeCsvBytes(bytes), csv)
})

test('merges Generique files from ANSI CSV, UTF-8 CSV and Excel rows into one upload', () => {
  const first = createGeneriqueCsvBytes([
    { values: ['Ayvens', '10', 'A-1', 'AA-11-BB', 'Lease', 'Coût', '1-2-2026', '', '', '', '', '', 100, 21, 21, 121, 'x'] },
  ])
  const oldUtf8 = new TextEncoder().encode(`\uFEFF"${GENERIQUE_HEADERS.join('";"')}"\r\n"Arval";"20";"B-2";"";"Brandstof";"";"3-2-2026";"";"";"";"";"";50,00;21;10,50;60,50;"oud"\r\n\r\n`)
  const records = [
    ...parseGeneriqueWorksheetRows(parseCsvText(decodeCsvBytes(first)), 'a.csv'),
    ...parseGeneriqueWorksheetRows(parseCsvText(decodeCsvBytes(oldUtf8)), 'b.csv'),
    // Excel: kolommen in andere volgorde en een echte datum als serienummer.
    ...parseGeneriqueWorksheetRows([
      ['Commentaire', ...GENERIQUE_HEADERS.slice(0, 16)],
      ['z', 'Alphabet', '30', 'C-3', 'CC-33-DD', 'Schade', '', 45356, '', '', '', '', '', 12.5, 21, 2.625, 15.125],
    ], 'c.xlsx'),
  ]
  const rows = mapGeneriqueRows(records)

  assert.equal(rows.length, 3)
  assert.equal(rows[0].values[1], '10')
  assert.equal(rows[0].values[5], 'Coût')
  assert.equal(rows[1].values[0], 'Arval')
  assert.equal(rows[1].missingPlate, true)
  assert.deepEqual(rows[2].values.slice(0, 7), ['Alphabet', '30', 'C-3', 'CC-33-DD', 'Schade', '', '5-3-2024'])
  assert.equal(rows[2].values[16], 'z')

  const lines = createGeneriqueCsv(rows).split('\r\n')
  assert.equal(lines.length, 5)
  assert.equal(lines[1], 'Ayvens;10;A-1;AA-11-BB;Lease;Coût;1-2-2026;;;;;;100,00;21;21,00;121,00;x')
  assert.equal(lines[2], 'Arval;20;B-2;;Brandstof;;3-2-2026;;;;;;50,00;21;10,50;60,50;oud')
  assert.equal(lines[3], 'Alphabet;30;C-3;CC-33-DD;Schade;;5-3-2024;;;;;;12,50;21;2,63;15,13;z')
})

test('finds Alphabet headers and only maps record type 1 invoice lines', () => {
  const rows = [['Alphabet export'], ALPHABET_HEADERS]
  assert.equal(findAlphabetHeaderIndex(rows), 1)
  assert.equal(SUPPLIER_PROCESSORS.alphabet.findHeaderIndex(rows), 1)

  const records = alphabetRecords(
    { 'Record-soort': 0, Debiteurnummer: 72001487 },
    {
      'Record-soort': 1, Debiteurnummer: 72001487, Factuurnummer: 100, Factuurdatum: 46311,
      Omschrijving: 'CONTINUATIE LEASE (VI01)', 'Bedrag basis btw hoog': 100, 'Bedrag btw': 21,
      'Bedrag lease': 100, 'Bedrag brandstof': 0, 'Bedrag diversen': 0, Kenteken: 'AB-12-CD',
      'Datum aanvang periode': 46302, 'Datum einde periode': 46332, Factuurtekst: 'Maand december',
    },
    { 'Record-soort': 2, Debiteurnummer: 72001487, Factuurnummer: 100 },
  )
  const results = mapAlphabetRows(records)

  assert.equal(results.length, 1)
  assert.deepEqual(results[0].values, [
    'Alphabet', '72001487', '100', 'AB-12-CD', 'Leasetarief', 'Maand december',
    '16-10-2026', '7-10-2026', '6-11-2026', '', '', '', 100, 21, 21, 121,
    'Leasetarief/Maand december',
  ])
})

test('splits Alphabet lines with several amount types into separate Generique rows', () => {
  const records = alphabetRecords({
    'Record-soort': 1, Debiteurnummer: 1, Factuurnummer: 200, Factuurdatum: 46311,
    Omschrijving: 'INNAME LEASE (VI01)', 'Bedrag basis btw hoog': -1287.94, 'Bedrag basis btw nul': 0,
    'Bedrag btw': -270.47, 'Bedrag lease': -1287.82, 'Bedrag brandstof': 0, 'Bedrag diversen': -0.12,
    Kenteken: 'N220FT', 'Datum aanvang periode': 46302, 'Datum einde periode': 46356,
  })
  const results = mapAlphabetRows(records)
  const totalIncl = results.reduce((sum, row) => sum + row.values[15], 0)

  assert.deepEqual(results.map((row) => row.values[4]), ['Leasetarief', 'INNAME LEASE (VI01)'])
  assert.deepEqual(results.map((row) => row.values[12]), [-1287.82, -0.12])
  assert.deepEqual(results.map((row) => row.values[14]), [-270.44, -0.03])
  assert.ok(Math.abs(totalIncl - -1558.41) < 0.011)
})

test('uses the violation date for start and end and appends fine details to the comment', () => {
  const records = alphabetRecords({
    'Record-soort': 1, Debiteurnummer: 1, Factuurnummer: 300, Factuurdatum: 46304,
    Omschrijving: 'BEKEURINGEN (VO01)', 'Bedrag basis btw hoog': 12.5, 'Bedrag basis btw nul': 94.45,
    'Bedrag btw': 2.63, 'Bedrag lease': 0, 'Bedrag brandstof': 0, 'Bedrag diversen': 107,
    Kenteken: 'HXN86R', 'Datum aanvang periode': 46302, 'Datum einde periode': 46302,
    'Aanslagnummer overtreding': '4000001011985442', 'Datum overtreding': 46237,
    'Soort bekeuring': 'Parkeerbelasting', 'Schadenummer': 999, Schadedatum: '',
    Factuurtekst: 'Boete tekst',
  })
  const results = mapAlphabetRows(records)

  assert.equal(results.length > 0, true)
  results.forEach((row) => {
    assert.equal(row.values[7], '3-8-2026')
    assert.equal(row.values[8], '3-8-2026')
    assert.match(row.values[16], /\/Boete tekst\/Parkeerbelasting\/4000001011985442$/)
    assert.equal(row.values[16].includes('999'), false)
  })
  assert.deepEqual(
    results.slice(0, 2).map((row) => row.values[4]),
    ['Administratiekosten boete', 'Boete'],
  )
})

test('uses the damage date and appends the damage number only when a damage date exists', () => {
  const base = {
    'Record-soort': 1, Debiteurnummer: 1, Factuurnummer: 400, Factuurdatum: 46304,
    Omschrijving: 'EIGEN RISICO (VR01)', 'Bedrag basis btw nul': 135, 'Bedrag btw': 0,
    'Bedrag diversen': 135, Kenteken: 'HTK91X', 'Datum aanvang periode': 46300,
    'Datum einde periode': 46301, Schadenummer: 3716899, Factuurtekst: 'Schade achterzijde',
  }
  const [withDamage] = mapAlphabetRows(alphabetRecords({ ...base, Schadedatum: 46253 }))
  const [withoutDamage] = mapAlphabetRows(alphabetRecords(base))

  assert.equal(withDamage.values[7], '19-8-2026')
  assert.equal(withDamage.values[8], '19-8-2026')
  assert.equal(withDamage.values[16], 'EIGEN RISICO (VR01)/Schade achterzijde/3716899')
  assert.equal(withoutDamage.values[7], '5-10-2026')
  assert.equal(withoutDamage.values[16], 'EIGEN RISICO (VR01)/Schade achterzijde')
})

test('flags a missing Alphabet license plate and falls back to the invoice date', () => {
  const [result] = mapAlphabetRows(alphabetRecords({
    'Record-soort': 1, Debiteurnummer: 1, Factuurnummer: 500, Factuurdatum: '05-03-2024',
    Omschrijving: 'DIVERSEN', 'Bedrag basis btw nul': 10, 'Bedrag btw': 0, 'Bedrag diversen': 10,
  }))

  assert.equal(result.missingPlate, true)
  assert.equal(result.values[7], '5-3-2024')
  assert.equal(result.values[8], '5-3-2024')
})

test('reads Arval Excel dates as raw serial numbers, independent of the cell format', () => {
  assert.equal(SUPPLIER_PROCESSORS.arval.rawValues, true)
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'factuurdatum', 'periode begin', 'Contractuele\neinddatum', 'bedrag', 'perc. BTW'],
    ['25042240', 433407, 46371, 46362, 46405, 100, 21],
  ])
  const [result] = mapArvalRows(records)

  assert.equal(result.values[2], '25042240')
  assert.equal(result.values[6], '15-12-2026')
  assert.equal(result.values[7], '6-12-2026')
  assert.equal(result.values[8], '18-1-2027')
  assert.equal(result.invalidDateCount, 0)
})

test('parses month-name dates with dashes, two-digit years and English abbreviations', () => {
  assert.equal(formatShortDate('15-Dec-26'), '15-12-2026')
  assert.equal(formatShortDate('15 Dec 2026'), '15-12-2026')
  assert.equal(formatShortDate('1 Oct 2026'), '1-10-2026')
  assert.equal(formatShortDate('3 mrt 2026'), '3-3-2026')
  assert.equal(formatShortDate('15 Dec jjjj'), '')
})

test('ends Arval type and product with a slash only when specificatie is empty', () => {
  const records = parseArvalWorksheetRows([
    ['factuurnr', 'debiteurnr', 'bedrag', 'kostensoort', 'omschrijving', 'item', 'specificatie'],
    ['INV-1', '1', '1', 'JRBS', 'JRBS', 'REST', ''],
    ['INV-2', '1', '1', 'JRBS', 'JRBS', 'REST', 'administratiekosten'],
    ['INV-3', '1', '1', 'SCHA', 'LEAS', 'ERIS', '226279137'],
  ])
  const results = mapArvalRows(records)

  assert.equal(results[0].values[4], 'JRBS/JRBS/REST/')
  assert.equal(results[0].values[5], 'JRBS/JRBS/REST/')
  assert.equal(results[0].values[16], 'JRBS/JRBS/REST')
  assert.equal(results[1].values[4], 'JRBS/JRBS/REST/administratiekosten')
  assert.equal(results[2].values[4], 'SCHA/LEAS/ERIS')
  assert.equal(results[2].values[16], 'SCHA/LEAS/ERIS/226279137')
})

const ATHLON_HEADERS = [
  'KLANT- NUMMER', 'FACTUUR- NUMMER', 'DATUM', 'SOORT FACTUUR- REGEL', 'OMSCHRIJVING', 'REGEL- NUMMER',
  'JAAR', 'MAAND', 'BESTEL- NUMMER', 'BESTEL- POSITIE', 'KOSTENPLAATS', 'KOSTENPLAATS', 'KENTEKEN',
  'BERIJDER', 'KOSTEN- DRAGER', 'PO NUMMER', 'EXCL. BTW', 'BTW %', 'BTW', 'INCL. BTW', 'VALUTA', 'REFERENTIE',
]

function athlonRows(...lines) {
  return [ATHLON_HEADERS, ...lines.map((line) => ATHLON_HEADERS.map((header) => line[header] ?? ''))]
}

test('maps Athlon/Wagenplan lines like the Querybook, with the chosen supplier in column A', () => {
  const rows = athlonRows(
    {
      'KLANT- NUMMER': '4001639', 'FACTUUR- NUMMER': '74082037', DATUM: '08112026',
      OMSCHRIJVING: 'Niet in contract opgenomen investering', JAAR: 2024, MAAND: 7,
      KENTEKEN: 'GBT05F', BERIJDER: 'T. Schrijvers  ',
      'EXCL. BTW': 80.33, 'BTW %': 21, BTW: 16.8693, 'INCL. BTW': 97.1993,
    },
    ATHLON_HEADERS.reduce((line, header) => ({ ...line, [header]: header }), {}),
    {},
  )
  assert.equal(findAthlonHeaderIndex(rows), 0)
  const records = parseAthlonWorksheetRows(rows)
  assert.equal(records.length, 1)

  const [result] = mapAthlonRows(records)
  assert.deepEqual(result.values, [
    'Athlon', '4001639', '74082037', 'GBT05F', 'Niet in contract opgenomen investering', 'T. Schrijvers',
    '8-11-2026', '1-7-2024', '31-7-2024', '', '', '',
    80.33, 21, 16.8693, 97.1993,
    'Niet in contract opgenomen investering, Jaar: 2024, Maand: 7',
  ])
  assert.equal(result.invalidDateCount, 0)
  assert.equal(mapAthlonRows(records, { supplierName: 'Wagenplan' })[0].values[0], 'Wagenplan')
})

test('handles Athlon fines, numeric DATUM without leading zero and month ends', () => {
  const records = parseAthlonWorksheetRows(athlonRows(
    { 'KLANT- NUMMER': '1', DATUM: 8112026, OMSCHRIJVING: 'Bekeuring', JAAR: 2024, MAAND: 2, 'BTW %': 21, 'EXCL. BTW': 7.5 },
    { 'KLANT- NUMMER': '1', DATUM: '31122026', OMSCHRIJVING: 'Bekeuring', JAAR: 2026, MAAND: 12, 'BTW %': 0, 'EXCL. BTW': 50 },
  ))
  const [fee, fine] = mapAthlonRows(records)

  assert.equal(fee.values[4], 'Administratiekosten boete')
  assert.equal(fee.values[6], '8-11-2026')
  assert.equal(fee.values[8], '29-2-2024')
  assert.equal(fee.values[16], 'Bekeuring, Jaar: 2024, Maand: 2')
  assert.equal(fine.values[4], 'Bekeuring')
  assert.equal(fine.values[6], '31-12-2026')
  assert.equal(fine.values[7], '1-12-2026')
  assert.equal(fine.values[8], '31-12-2026')
  assert.equal(SUPPLIER_PROCESSORS['athlon-wagenplan'].rawValues, true)
})

test('maps Easyrent T50 lines with invoice and vehicle context like the Querybook', () => {
  const rows = [
    ['T00', '07-12-2026', '09:31', 'CSV-standaard', 'EasyRent20261207093119.CSV', 8],
    ['T10', '605596', '01-12-2026', '1400357', 'Huur', '-471,90'],
    ['T20', '703512', 'GHP-59-B', '', '15-10-2026', '09:00', '11-11-2026', '14:15', '-471,90'],
    ['T50', 'Zakelijk maandtarief', '', '-390,00', 'H', 0, 0],
    ['T50', 'Reeds eerder gefactureerd: artikelen', '', '-300', '', 0, 0],
    ['T50', 'Onbekende regel', '', '10', 'X', 0, 0],
    ['T10', '716036', '06-11-2026', '1400357', 'Bekeuring', '-93,04'],
    ['T20', '706665', 'GPP-62-G', '', '02-03-2026', '09:00', '04-01-2027', '09:00', '-93,04'],
    ['T50', 'Bekeuring REST002601692022        HSV67H 063990', '31-07-2026  Bekeuringen  Niet CJIB', '-83,04', '0', 0, 0],
    ['T50', 'Administratiekosten bekeuring', '31-07-2026  Bekeuringen  Niet CJIB', '-10', 'H', 0, 0],
  ]
  assert.equal(findEasyrentHeaderIndex(rows), 0)
  assert.equal(findEasyrentHeaderIndex([['factuurnr', 'bedrag']]), -1)
  const results = mapEasyrentRows(parseEasyrentWorksheetRows(rows))

  assert.equal(results.length, 5)
  assert.deepEqual(results[0].values, [
    'Easyrent', '1400357', '605596', 'GHP59B', 'Zakelijk maandtarief', 'Zakelijk maandtarief',
    '1-12-2026', '1-11-2026', '11-11-2026', '', '', '', -390, 21, -81.9, -471.9, 'Zakelijk maandtarief',
  ])
  assert.equal(results[1].values[13], 21)
  assert.equal(results[2].values[13], '')
  assert.equal(results[1].values[16], 'Reeds eerder gefactureerd: artikelen')
  assert.equal(results[2].values[16], 'Onbekende regel - BTW-code niet herkend: X')
  assert.equal(results[2].missingVatRate, true)

  const [fine, fee] = results.slice(3)
  assert.deepEqual(fine.values.slice(3, 9), ['GPP62G', 'Bekeuring', 'Bekeuring', '6-11-2026', '31-7-2026', '31-7-2026'])
  assert.deepEqual(fine.values.slice(12), [-83.04, 0, 0, -83.04, 'Bekeuring REST002601692022        HSV67H 063990'])
  assert.equal(fee.values[4], 'Administratiekosten bekeuring')
  assert.equal(fee.values[7], '31-7-2026')
  assert.equal(fee.values[16], 'Administratiekosten bekeuring')
})

test('uses the preceding T25 date for Easyrent own risk and Excel dates for the context', () => {
  const rows = [
    ['T10', 700001, 46357, 1400357, 'Schade', 250],
    ['T20', 700002, 'AB-12-CD', '', 46300, 0.375, 46400, 0.375, 250],
    ['T25', 'Schade', 46310],
    ['T50', 'Eigen risico schade', '', 250, '0', 0, 0],
    ['T50', 'Eigen risico', '', 50, '0', 0, 0],
  ]
  const [withDamageDate, withoutDamageDate] = mapEasyrentRows(parseEasyrentWorksheetRows(rows))

  assert.equal(withDamageDate.values[6], '1-12-2026')
  assert.equal(withDamageDate.values[7], formatShortDate(46310))
  assert.equal(withDamageDate.values[8], formatShortDate(46310))
  assert.equal(withoutDamageDate.values[7], '')
  assert.equal(withoutDamageDate.invalidDateCount, 2)
  assert.equal(SUPPLIER_PROCESSORS.easyrent.rawValues, true)
})

const AYVENS_HEADERS = [
  'Debiteurnummer', 'Klant', 'Naam bedrijf deel 1', 'Naam bedrijf deel 2', 'Naam bedrijf deel 3', 'Kostenplaats',
  'Extern factuurnummer', 'Datum factuur', 'Soort factuur', 'Soort factuuromschrijving', 'Faktuuromschrijving',
  'Oms BTW-vrije comp', 'Begin periode datum', 'Eind periode datum', 'Contractnummer ', 'Kenteken',
  'Vervangend vervoer contractnummer', 'Schade dossiernummer', 'Naam berijder', 'Percentage btw',
  'Bedrag exclusief btw', 'Bedrag btw', 'Bedrag inclusief btw', 'Registratienummer',
  'tekst_1', 'tekst_2', 'tekst_3', 'tekst_4', 'tekst_5', 'tekst_6', 'tekst_7', 'tekst_8', 'tekst_9', 'tekst_10',
  'Extern Beschikkingsnr', 'Afdeling id', 'Schade oorzaak id', 'Schade aard', 'Datum schade', 'Plaats Ongeval',
  'Tijdstip Ongeval', 'Schadeformulier', 'Expert.bedrag casco', 'Kenteken vervangend vervoer',
]

function ayvensResults(...lines) {
  const base = { Debiteurnummer: 1919000000, Klant: 20058230, 'Extern factuurnummer': 14619597, 'Datum factuur': 46361 }
  const rows = [AYVENS_HEADERS, ...lines.map((line) => AYVENS_HEADERS.map((header) => (line === null ? '' : { ...base, ...line }[header] ?? '')))]
  return mapAyvensRows(parseAyvensWorksheetRows(rows))
}

test('maps Ayvens lines, drops total rows and builds the damage comment', () => {
  const totalsRow = AYVENS_HEADERS.map((header) => ({ 'Bedrag exclusief btw': 100, 'Bedrag btw': 21, 'Bedrag inclusief btw': 121 })[header] ?? '')
  const rows = [AYVENS_HEADERS, AYVENS_HEADERS.map((header) => ({
    Debiteurnummer: 1919000000, Klant: 20058230, 'Extern factuurnummer': 14619597, 'Datum factuur': 46361,
    'Soort factuuromschrijving': 'Assurantie Eigen risico', Faktuuromschrijving: 'Eigen risico',
    'Oms BTW-vrije comp': 'Doorber.eigen ris.cc', Kenteken: 'K847DZ', 'Bedrag exclusief btw': 150, 'Bedrag btw': 0,
    'Bedrag inclusief btw': 150, 'Schade oorzaak id': 'Verlies Partieel', 'Schade aard': 'Audio/Navigatie Dashboard',
    'Datum schade': 45445, 'Plaats Ongeval': 'Schijndel', 'Tijdstip Ongeval': '1800 uur',
    Schadeformulier: 'Niet ontvangen', 'Expert.bedrag casco': '0.00',
  })[header] ?? ''), totalsRow]
  assert.equal(findAyvensHeaderIndex(rows), 0)
  const records = parseAyvensWorksheetRows(rows)
  assert.equal(records.length, 1)

  const [result] = mapAyvensRows(records)
  assert.deepEqual(result.values.slice(0, 9), [
    'Ayvens', '20058230', '14619597', 'K847DZ', 'Assurantie Eigen risico', 'Eigen risico',
    '5-12-2026', '2-6-2024', '2-6-2024',
  ])
  assert.equal(result.values[16], 'Assurantie Eigen risico - Eigen risico - Schade oorzaak id: Verlies Partieel - Schade aard: Audio/Navigatie Dashboard - Datum schade: 2-6-2024 - Plaats Ongeval: Schijndel - Tijdstip Ongeval: 1800 uur - Schadeformulier: Niet ontvangen - Expert.bedrag casco: 0.00')
  // Leeg btw-percentage met btw-bedrag 0 wordt 0%.
  assert.deepEqual([result.values[13], result.missingVatRate], [0, false])
  assert.equal(mapAyvensRows(records, { supplierName: 'Ayvens (ex-Leaseplan)' })[0].values[0], 'Ayvens (ex-Leaseplan)')
})

test('fills Ayvens Produit from text columns, TC costs and Fleetport', () => {
  const [fine, tc, text, fleetport] = ayvensResults(
    { 'Soort factuuromschrijving': 'Diverse kosten zonder contract', 'Oms BTW-vrije comp': 'BEKEURINGEN HUUR', 'Begin periode datum': 46326, 'Eind periode datum': 46342 },
    { 'Soort factuuromschrijving': 'Diverse kosten op contract', tekst_1: 'Aan ons berekende kosten door TC:', tekst_3: '01-11-26          0     1,0  Waskosten             97084380' },
    { tekst_1: 'Hierbij belasten wij een parkeerboete', tekst_2: 'Gemeente Gent', tekst_3: 'd.d. 04-08-2026 om 16:37', tekst_6: '   ' },
    { Faktuuromschrijving: 'Inname', tekst_2: 'aangeboden door Fleetport van kenteken R927FS' },
  )
  assert.equal(fine.values[5], 'BEKEURINGEN HUUR')
  assert.equal(fine.values[4], 'Diverse kosten zonder contract')
  assert.deepEqual([fine.values[7], fine.values[8]], ['31-10-2026', '16-11-2026'])
  assert.equal(tc.values[5], 'Waskosten')
  assert.deepEqual([tc.values[7], tc.values[8]], ['1-11-2026', '1-11-2026'])
  assert.equal(tc.values[16], 'Diverse kosten op contract - Waskosten - Aan ons berekende kosten door TC: 01-11-26 0 1,0 Waskosten 97084380')
  assert.equal(text.values[5], 'Hierbij belasten wij een parkeerboete')
  assert.equal(text.values[7], '4-8-2026')
  assert.equal(text.values[16], 'Hierbij belasten wij een parkeerboete - Hierbij belasten wij een parkeerboete Gemeente Gent d.d. 04-08-2026 om 16:37')
  assert.equal(fleetport.values[5], 'Poolkosten')
})

test('derives Ayvens periods from text dates, month names and the invoice date', () => {
  const results = ayvensResults(
    { 'Eind periode datum': 46342 },
    { tekst_3: 'Blankenburgverbinding in de maand December.', 'Datum factuur': 46402 },
    { tekst_3: 'Blankenburgverbinding in de maand September.' },
    { tekst_3: '03-01-2026 tm 09-01-2026' },
    { tekst_2: 'dd 14-11-26 welke niet is opgenomen in het leasecontract' },
    { tekst_5: 'vervangen d.d. 13-05-2026' },
    { tekst_1: 'Zonder datum' },
  )
  assert.deepEqual(results.map((result) => [result.values[7], result.values[8]]), [
    ['16-11-2026', '16-11-2026'],
    ['31-12-2026', '31-12-2026'],
    ['30-9-2026', '30-9-2026'],
    ['3-1-2026', '3-1-2026'],
    ['14-11-2026', '14-11-2026'],
    ['13-5-2026', '13-5-2026'],
    ['5-12-2026', '5-12-2026'],
  ])
})

test('uses the replacement plate for Ayvens and flags multiple or missing plates', () => {
  const [single, multiple, none] = ayvensResults(
    { 'Kenteken vervangend vervoer': 'KXJ96Z' },
    { 'Kenteken vervangend vervoer': 'T012XF-GXK92T-GBD65K-KSP08T' },
    {},
  )
  assert.deepEqual([single.values[3], single.multiplePlates, single.missingPlate], ['KXJ96Z', false, false])
  assert.deepEqual([multiple.values[3], multiple.multiplePlates], ['T012XF-GXK92T-GBD65K-KSP08T', true])
  assert.deepEqual([none.values[3], none.missingPlate], ['', true])
  // Zonder btw-bedrag blijft een leeg percentage leeg en gemarkeerd.
  assert.deepEqual([none.values[13], none.missingVatRate], ['', true])
})

// Fictieve MHC-regels in dezelfde pipe-indeling als de echte export.
const MHC_BASE = 'Testbedrijf B.V.||5000001|AB123C||Jansen, P.||TESTMERK Model 1'
function mhcResults(...lines) {
  return mapMhcRows(parseMhcWorksheetRows(parseMhcText(lines.join('\r\n')), 'mhc.csv'))
}

test('maps MHC lease terms into lease and fuel advance rows', () => {
  const rows = mhcResults(
    `26VLT000001|01/12/2026|LeaseTermijnen|2000001|${MHC_BASE}|151,75|977,20|205,23|825,45|29,93|175,30|01/12/2026|31/12/2026`,
  )
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0].values, ['MHC', '2000001', '26VLT000001', 'AB123C', 'LeaseTermijnen', 'Leasetarief', '1-12-2026', '1-12-2026', '31-12-2026', '', '', '', 825.45, 21, 175.3, 1000.75, 'LeaseTermijnen - Leasetarief'])
  assert.deepEqual(rows[1].values.slice(5, 17), ['Brandstofvoorschot', '1-12-2026', '1-12-2026', '31-12-2026', '', '', '', 151.75, 21, 29.93, 181.68, 'LeaseTermijnen - Brandstofvoorschot'])
})

test('splits MHC fuel settlements into 21% and 0% rows and computes VAT', () => {
  const rows = mhcResults(
    `26VDX000002|30/09/2026|BrandstofAfrekening|2000001|Testbedrijf B.V.||5000001|AB123C|74300|Jansen, P.||TESTMERK Model 1||-37,93|-142,50|104,57|77,10|27,47|01/09/2026|30/09/2026||`,
    `26VDX000003|30/09/2026|BrandstofAfrekening|2000001|${MHC_BASE}||-95,03|-142,50|47,47|47,47|0,00|01/09/2026|30/09/2026||`,
  )
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0].values.slice(5, 16), ['Brandstof', '30-9-2026', '1-9-2026', '30-9-2026', '', '', '', -65.4, 21, -13.73, -79.13])
  assert.deepEqual(rows[1].values.slice(5, 17), ['Brandstof 0% btw', '30-9-2026', '1-9-2026', '30-9-2026', '', '', '', 27.47, 0, 0, 27.47, 'BrandstofAfrekening - Brandstof 0% btw'])
  assert.deepEqual(rows[2].values.slice(12, 16), [-95.03, 21, -19.96, -114.99])
})

test('reads MHC fines with multi-line descriptions, fine date and details', () => {
  const fine = [
    `25VDX000004|26/02/2026|Boete|2000001|${MHC_BASE}`,
    'Omschr. overtreding   : Overschrijding maximum snelheid buiten de bebouwde kom, met 4 km/h  ',
    '(verkeersbord A 1)',
    '                    ',
    'Pleegdatum            :   21/02/2026                  Tijdstip   :  12:24                       ',
    'In de gemeente        :   Teststad Hallstraat 5 Feitcode   :  VA004                       ',
    'Plaatsaanduiding      :   N231 Testweg                                           ',
    'Kenmerk administratie :   zie link voor details       Fotofilm   :  zie link voor details       ',
    'Opgelegde sanctie     :   42,00 EURO                  Te betalen :  42,00 EURO                  ',
    '                                                      Beroepdat  :  05/04/2026                  ',
    '42,00|42,00|0,00||',
  ].join('|')
  const [row] = mhcResults(fine)
  assert.equal(row.values[5], 'Boete')
  assert.deepEqual(row.values.slice(6, 16), ['26-2-2026', '21-2-2026', '21-2-2026', '', '', '', 42, 0, 0, 42])
  assert.equal(row.values[16], 'Boete - Overschrijding maximum snelheid buiten de bebouwde kom, met 4 km/h (verkeersbord A 1) - Pleegdatum: 21-2-2026 12:24 - Gemeente: Teststad Hallstraat 5 - Plaats: N231 Testweg')
})

test('maps other MHC charges and skips rows without amounts', () => {
  const rows = mhcResults(
    'Fact.#|Fact.dat|Omschrijving|Deb.#',
    `26VDX000005|16/12/2026|OverigeDoorbelastingen|2000001|${MHC_BASE}|58,00|70,18|12,18||`,
    `25VDX000006|03/07/2025|DoorbelastingSchade|2000001|${MHC_BASE}|-300,00|-300,00|0,00||`,
    `26VLT000007|07/10/2026|ContractWijziging|2000001|${MHC_BASE}||`,
  )
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0].values.slice(4, 17), ['OverigeDoorbelastingen', 'OverigeDoorbelastingen', '16-12-2026', '16-12-2026', '16-12-2026', '', '', '', 58, 21, 12.18, 70.18, 'OverigeDoorbelastingen'])
  assert.equal(rows[0].needsCheck, true)
  assert.deepEqual(rows[1].values.slice(12, 16), [-300, 0, 0, -300])
  assert.equal(rows.notices[0], '1 MHC-regel(s) zonder bedragen overgeslagen.')
  assert.match(rows.notices[1], /Geen PDF gevonden voor 2 regel/)
})

test('reads MHC PDF lines per plate into fixed Produit values', () => {
  const pdf = (invoice, ...body) => [
    'FACTUUR', `Factuurnummer : ${invoice}`, 'Kenteken Dossier Berijder Kostenplaats Bedrag', ...body,
    'Totaal bedrag exclusief BTW 1,00',
  ]
  const records = [
    ...parseMhcPdfLines(pdf('26VDX000010', 'AB-123-C 5000001 Jansen, P.', 'TESTMERK Model 1', 'Overige doorbelastingen',
      'Claim: Doorbelasting eigen risico(s) voor incident op 02/08/2026 68,00', 'Incidentnummer: 506264650 0,00',
      'Omschrijving: Glas - Barst in ruit (vervanging) 0,00'), 'a.pdf'),
    ...parseMhcPdfLines(pdf('26VDX000011', 'AB-123-C 5000001 Jansen, P.', 'Overige doorbelastingen',
      'Tol: Tol Blankenburgtunnel A24 / Blankenburgverbinding NLD 01/11/2026 1,57', 'Transport: 1,57',
      'CD-45-EF 5000002 Pietersen, K.', 'Extra kilometers: Betreft extra gereden kilometers met vervangende of huurauto. 6,20',
      'Vervangend vervoer: Hierbij belasten wij u een vervangende / huur auto, inzetdatum 31/10/2025 07:00:00 77,50'), 'b.pdf'),
    ...parseMhcPdfLines(pdf('25VDX000012', 'AB-123-C 5000001 Jansen, P.', 'Omschrijving schade: Doorbelaste schade conform innamerapport',
      '-300,00', 'Specificatie (niet acceptabele schades)', 'Eigen risico contract = 150,00'), 'c.pdf'),
  ]
  assert.deepEqual(records[1].pdf.sections, [{ plate: 'AB123C', product: 'Tolkosten' }, { plate: 'CD45EF', product: 'Vervangend vervoer' }])

  const base = (invoice, type, plate) => `${invoice}|01/12/2026|${type}|2000001|Testbedrijf B.V.||5000001|${plate}||Jansen, P.||TESTMERK|10,00|12,10|2,10||`
  const rows = mapMhcRows([...parseMhcWorksheetRows(parseMhcText([
    base('26VDX000010', 'OverigeDoorbelastingen', 'AB123C'),
    base('26VDX000011', 'OverigeDoorbelastingen', 'AB123C'),
    base('26VDX000011', 'OverigeDoorbelastingen', 'CD45EF'),
    base('25VDX000012', 'DoorbelastingSchade', 'AB123C'),
  ].join('\n')), 'mhc.csv'), ...records])
  assert.deepEqual(rows.map((row) => [row.values[4], row.values[5], row.values[16]]), [
    ['OverigeDoorbelastingen', 'Ruitschade', 'OverigeDoorbelastingen - Ruitschade'],
    ['OverigeDoorbelastingen', 'Tolkosten', 'OverigeDoorbelastingen - Tolkosten'],
    ['OverigeDoorbelastingen', 'Vervangend vervoer', 'OverigeDoorbelastingen - Vervangend vervoer'],
    ['DoorbelastingSchade', 'Innameschade', 'DoorbelastingSchade - Innameschade'],
  ])
  assert.equal(rows.notices, undefined)
})

test('classifies MHC PDF cost lines without variable numbers', () => {
  assert.equal(mhcPdfProduct('Reparatie & Onderhoud: Kosten Poolbeheer Fleetport L115LR.'), 'Poolkosten')
  assert.equal(mhcPdfProduct('Eigen Risico: Hierbij brengen wij u het vervangen van een band links voor in rekening ivm schade'), 'Bandenschade')
  assert.equal(mhcPdfProduct('Claim: Doorbelasting eigen risico(s) voor incident op 25/06/2026 Omschrijving: Innameschade'), 'Innameschade')
  assert.equal(mhcPdfProduct('Claim: Doorbelasting eigen risico(s) voor incident op 25/06/2026 Omschrijving: Manoeuvreren - Gaat parkeren'), 'Eigen risico schade')
  assert.equal(mhcPdfProduct('Schadereparatie: Doorbelasting schouwing'), 'Schouwingskosten')
  assert.equal(mhcPdfProduct('Kosten voortijdige beëindiging leasecontract.'), 'Voortijdige beëindiging')
  assert.equal(mhcPdfProduct('Overzetten contract naar nieuwe contractant.'), 'Contractoverzetting')
  assert.equal(mhcPdfProduct('Iets onbekends'), null)
  assert.deepEqual(pdfItemsToLines([
    { str: '450,00', transform: [1, 0, 0, 1, 500, 700] },
    { str: 'Claim:', transform: [1, 0, 0, 1, 50, 701] },
    { str: 'Kop', transform: [1, 0, 0, 1, 50, 760] },
  ]), ['Kop', 'Claim: 450,00'])
})

test('always leaves Generique columns J, K and L empty', () => {
  const csv = createGeneriqueCsv([{ values: ['A', '1', 'F', 'AB12CD', 'T', 'P', '1-1-2026', '', '', '2-1-2026', 74300, 3, 10, 21, 2.1, 12.1, 'x'] }])
  assert.equal(csv.split('\r\n')[1], 'A;1;F;AB12CD;T;P;1-1-2026;;;;;;10,00;21;2,10;12,10;x')
  const [merged] = mapGeneriqueRows(parseGeneriqueWorksheetRows([GENERIQUE_HEADERS, ['A', '1', 'F', 'AB12CD', 'T', 'P', '1-1-2026', '', '', '2-1-2026', '74300', '3', '10', '21', '2,1', '12,1', 'x']], 'g.csv'))
  assert.deepEqual(merged.values.slice(9, 12), ['', '', ''])
})

const VWPFS_HEADERS = [
  'Klant Nummer', 'Factuurnummer', 'Factuurdatum', 'Factuurregel Bedrag Excl BTW', 'Factuurregel BTW Bedrag',
  'Factuurregel Bedrag Incl BTW', 'Factuurregel BTW Percentage', 'Factuurregel Beschrijving',
  'Factuurregel Beschrijving Aanvulling', 'Factuurregel Begindatum', 'Factuurregel Einddatum', 'Kenteken',
]

test('maps VWPFS invoice lines to Generique with plates and costs from the description', () => {
  // 46357 = 1-12-2026, 46327 = 1-11-2026, 46356 = 30-11-2026
  const line = (net, vatRate, type, supplement, plate = 'AB123C', start = 46327, end = 46356) => [
    '400000001', '26VTA0000001', 46357, net, net * vatRate / 100, net * (1 + vatRate / 100), vatRate,
    type, supplement, start, end, plate,
  ]
  const rows = mapVwpfsRows(parseVwpfsWorksheetRows([VWPFS_HEADERS,
    line(500, 21, 'Maandtermijn (belastbaar)', '-'),
    line(36.51, 0, 'Doorbelasting overige', 'Hierbij berekenen wij u inzake: Order 600001 Kenteken V-12-ABC Bestuurder Jan Jansen Bekeuring - VOORLOOP0 - NLD, periode 03/09/2026 t/m 03/09/2026', '-'),
    line(7.5, 21, 'Doorbelasting overige', 'Hierbij berekenen wij u inzake: Order 600001 Kenteken AB-123-C Bestuurder Jan Jansen Adm. kstn - VOORLOOP - NLD, periode 01/10/2026 t/m 31/10/2026', '-'),
    line(1.51, 0, 'Doorbelasting aanvullende diensten', 'Tol A24/Blankenburgverbinding d.d 7-11-2026  11:36 - AB123C - TOLKOSTEN - NLD.'),
    line(0.5, 21, 'Doorbelasting overige', 'Administratiekosten doorgang Blankenburg verbinding'),
    line(0.5, 21, 'Doorbelasting overige', 'Hierbij berekenen wij u inzake'),
    line(4.76, 21, 'Doorbelasting brandstof', 'Hierbij berekenen wij u laadkosten voor het laden bij een Tesla Supercharger d.d. 14/11/2026.'),
    line(91.5, 0, 'Doorbelasting PV', 'Beschikkingsnummer: 123 - DatumTijd: 14-08-2026 18:41', 'AB123C', 46248, 46280),
    line(7.5, 21, 'Doorbelasting PV', '-', 'AB123C', 46248, 46280),
    line(7.5, 21, 'Doorbelasting vervangend vervoer', 'Hierbij berekenen wij u inzake Vervangend vervoer brandstof handling kosten als gevolg van Onderhoud/Reparatie d.d. 25/11/2026'),
    line(77.75, 21, 'Doorbelasting vervangend vervoer', 'Hierbij berekenen wij u inzake Vervangend vervoer als gevolg van Onderhoud/Reparatie d.d. 10/11/2026'),
    line(143.74, 0, 'Doorbelasting ROB', 'Doorbelasting i.v.m. niet reparabele band, aanvraagdatum 12/11/2026 nieuwwaarde band 164.27 €'),
    line(66, 0, 'Doorbelasting overige', 'ER700001,KXX11X,Piet Pieters, beschikking: 1000000000000001 D.D. 22-06-26 om 13.41 4 km per uur harder', '-'),
    line(215, 21, 'Doorbelasting overige', 'Hierbij berekenen wij u inzake'),
  ], 'vwpfs.xlsx'))

  assert.deepEqual(rows.map((row) => [row.values[3], row.values[4], row.values[5], row.values[7], row.values[8]]), [
    ['AB123C', 'Maandtermijn (belastbaar)', 'Maandtermijn (belastbaar)', '1-11-2026', '30-11-2026'],
    ['V12ABC', 'Doorbelasting overige', 'Boete', '3-9-2026', '3-9-2026'],
    ['AB123C', 'Doorbelasting overige', 'Administratiekosten boete', '1-10-2026', '31-10-2026'],
    ['AB123C', 'Doorbelasting aanvullende diensten', 'Tolkosten', '7-11-2026', '7-11-2026'],
    ['AB123C', 'Doorbelasting overige', 'Administratiekosten tol', '1-11-2026', '30-11-2026'],
    ['AB123C', 'Doorbelasting overige', 'Administratiekosten tol', '1-11-2026', '30-11-2026'],
    ['AB123C', 'Doorbelasting brandstof', 'Brandstofafrekening', '14-11-2026', '14-11-2026'],
    ['AB123C', 'Doorbelasting PV', 'Boete', '14-8-2026', '14-8-2026'],
    ['AB123C', 'Doorbelasting PV', 'Administratiekosten boete', '14-8-2026', '14-8-2026'],
    ['AB123C', 'Doorbelasting vervangend vervoer', 'Brandstofafrekening', '25-11-2026', '25-11-2026'],
    ['AB123C', 'Doorbelasting vervangend vervoer', 'Vervangend vervoer', '10-11-2026', '10-11-2026'],
    ['AB123C', 'Doorbelasting ROB', 'Bandenschade', '12-11-2026', '12-11-2026'],
    ['KXX11X', 'Doorbelasting overige', 'Boete', '22-6-2026', '22-6-2026'],
    ['AB123C', 'Doorbelasting overige', 'Doorbelasting overige', '1-11-2026', '30-11-2026'],
  ])
  assert.deepEqual(rows[0].values.slice(0, 3), ['VWPFS', '400000001', '26VTA0000001'])
  assert.deepEqual(rows[0].values.slice(12), [500, 21, 105, 605, 'Maandtermijn (belastbaar)'])
  assert.equal(rows[0].values[6], '1-12-2026')
  // Met aanvulling: Type coût - Produit - aanvulling; zonder aanvulling ('-') alleen de beschrijving.
  assert.equal(rows[7].values[16], 'Doorbelasting PV - Boete - Beschikkingsnummer: 123 - DatumTijd: 14-08-2026 18:41')
  assert.equal(rows[8].values[16], 'Doorbelasting PV')
  assert.equal(rows.at(-1).needsCheck, true)
  assert.deepEqual(rows.notices, [
    'Kenteken uit de omschrijving gehaald bij 3 regel(s).',
    'Kostensoort niet herkend bij 1 regel(s); Produit is daar gelijk aan Type coût (gemarkeerd).',
  ])
  assert.ok(SUPPLIER_PROCESSORS.vwpfs.findHeaderIndex([['x'], VWPFS_HEADERS]) === 1)
})

test('classifies VWPFS order lines without driver names, numbers or dates', () => {
  const order = (text) => `Hierbij berekenen wij u inzake: Order 612345 Kenteken X-123-AB Bestuurder Kees de Vries ${text} - VOORLOOP - NLD, periode 01/10/2026 t/m 31/10/2026`
  assert.deepEqual([
    'Huur', 'Trekhaak', 'VSB/WIN-regeling Klant 22-24', 'Vierseizoenen banden', 'Diesel ACM',
    'Benzine Euro Loodvrij', 'kWh Electrisch laden', 'Handling aftanken of laden bij', 'brandstofkosten vva',
    'Kosten vva ivm onderhoud/repar', "Extra km's ivm onderhoud/repar", 'Bedrag extra kilometers',
    'Bezorgkosten omruil', 'Ophaalkosten', 'Levering reservesleutel', 'Eigen Risico schade',
    'Kosten ivm niet reparabele ban', 'Reeds eerder gefactureerd: art', 'Kosten stalling ivm poolbeheer',
    'Adminkosten Handling Tol provi', 'Tol 050726 19:02', 'Tolbetaling 26-12-25, 22:33 uu', 'Tolpassage A24 (datum en tijd)',
    '1x faaltransport', 'Tol Huur',
  ].map((text) => vwpfsOtherProduct(order(text))), [
    'Huurkosten', 'Huurkosten', 'Banden contractueel', 'Banden contractueel', 'Brandstofafrekening',
    'Brandstofafrekening', 'Brandstofafrekening', 'Brandstofafrekening', 'Brandstofafrekening',
    'Vervangend vervoer', 'Vervangend vervoer', 'Kilometerafrekening huur',
    'Bezorgkosten', 'Ophaalkosten', 'Sleutels', 'Eigen risico',
    'Bandenschade', 'Doorbelasting overige', 'Poolkosten',
    'Administratiekosten tol', 'Tolkosten', 'Tolkosten', 'Tolkosten',
    'Transportkosten', 'Huurkosten',
  ])
  assert.equal(vwpfsOtherProduct('Hierbij berekenen wij u inzake de aanvraag van een vervangend kentekenbewijs.'), 'Documentkosten')
  assert.equal(vwpfsOtherProduct('Hierbij berekenen wij u inzake voor de Demontage bestaande lader Awesems (wandmontage)'), 'Laadpaalkosten')
  assert.equal(vwpfsOtherProduct('Hierbij berekenen wij u inzake: * Voorrijkosten en arbeid monteur overname lader * ES SIM en Backoffice'), 'Laadpaalkosten')
  assert.equal(vwpfsOtherProduct('ER700002, P. Pieters, 100002 D.D. 21-09-26 om 17.26 10 km per uur harder rijden'), 'Boete')
  assert.equal(vwpfsOtherProduct('Order 600002 Kenteken X-123-AB Bestuurder Kees de Vries 240226 - VOORLOOP - NLD'), null)
  assert.equal(vwpfsPlateFromText('Factuur TB 202600001, VW Caddy Cargo, VXX22X, T. Jansen, vervangend vervoer VX333X'), 'VXX22X')
  assert.equal(vwpfsPlateFromText('Order 600001 Kenteken GXX-44-L Bestuurder'), 'GXX44L')
  assert.equal(vwpfsPlateFromText('Bekeuring - VOORLOOP0 - NLD'), '')
})

test('assigns VWPFS lines without a readable description by their fixed toll amounts', () => {
  const line = (net, vatRate, supplement) => [
    '400000001', '26VTA0000002', 46357, net, net * vatRate / 100, net * (1 + vatRate / 100), vatRate,
    'Doorbelasting overige', supplement, 46327, 46356, '-',
  ]
  const order = (text) => `Hierbij berekenen wij u inzake: Order 600003 Kenteken X-123-AB Bestuurder Kees de Vries ${text} - VOORLOOP - NLD, periode 01/02/2026 t/m 28/02/2026`
  const rows = mapVwpfsRows(parseVwpfsWorksheetRows([VWPFS_HEADERS,
    line(1.25, 21, order('240226')),
    line(1.57, 0, order('240226 10:03')),
    line(-250, 0, order('Correctie factuur 100001')),
  ], 'vwpfs.xlsx'))
  assert.deepEqual(rows.map((row) => [row.values[3], row.values[5], Boolean(row.needsCheck)]), [
    ['X123AB', 'Administratiekosten tol', false],
    ['X123AB', 'Tolkosten', false],
    ['X123AB', 'Doorbelasting overige', true],
  ])
})

const AA_LEASE_HEADERS = [
  'Soort factuur', 'Debiteur', 'Contract', 'Kenteken', 'Factuurnummer', 'Factuur maand', 'Factuur jaar',
  'Factuur datum', 'Vanaf datum', 'T/m datum', 'Factuurbedrag', 'Factuur- omschrijving-1', 'Factuur- omschrijving-2',
  'Voorschot', 'BTW% van de regel', 'Regelbedrag', 'BTW-bedrag', 'Basis BTW-0 in regel',
]

test('splits AA Lease month lines into lease and fuel advance and reads loose lines', () => {
  // 46342 = 16-11-2026
  const line = (kind, month, from, until, amount, text1, text2, advance, vatRate, lineAmount, vat) => [
    kind, '3000001', '600001', 'AB123C', 10000001, month, '26', 46342, from, until, amount, text1, text2,
    advance, vatRate, lineAmount, vat, vatRate ? 0 : lineAmount,
  ]
  const rows = mapAaLeaseRows(parseAaLeaseWorksheetRows([AA_LEASE_HEADERS,
    line('MAAND', '12', '11226', '311226', 1633.39, '', '', 637.21, 21, 2270.6, 476.83),
    line('MAAND', '11', '101126', '301126', -679.18, '', '', 0, 21, -679.18, -142.63),
    line('VOORSCHOT', '10', '11026', '311026', 0, 'Brandstofvoorschot 01-10-2026 / 31-10-2026', '', 325.99, 21, 325.99, 68.46),
    line('LOS', '11', '', '', 1.57, 'Tol', 'A24/Blankenburgverbinding 4/10/2026 14:22', 0, 0, 1.57, 0),
    line('LOS', '09', '', '', 874.53, 'Brandstofafrekening t/m 20260930', '', 0, 0, 874.53, 0),
    line('LOS', '11', '', '', 318, 'Eigen Risico', 'd.d. 06-11-2026, Bumper achter', 0, 0, 318, 0),
    line('LOS', '11', '', '', 74.76, 'ROB', 'Poolbeheer', 0, 21, 74.76, 15.7),
    line('LOS', '09', '', '', -1211.05, 'Herrekening contract', '', 0, 21, -1211.05, -254.32),
    line('LOS', '11', '', '', 350, 'Manco bij inname', 'Reservesleutel', 0, 21, 350, 73.5),
    line('LOS', '11', '', '', 10, 'Iets nieuws', '', 0, 21, 10, 2.1),
  ], 'aa.xls'))

  assert.deepEqual(rows.map((row) => [row.values[4], row.values[5], row.values[7], row.values[8], row.values[12], row.values[14], row.values[15]]), [
    ['Leasetarief', 'Leasetarief', '1-12-2026', '31-12-2026', 1633.39, 343.01, 1976.4],
    ['Brandstofvoorschot', 'Brandstofvoorschot', '1-12-2026', '31-12-2026', 637.21, 133.82, 771.03],
    ['Leasetarief', 'Leasetarief', '10-11-2026', '30-11-2026', -679.18, -142.63, -821.81],
    ['Brandstofvoorschot', 'Brandstofvoorschot', '1-10-2026', '31-10-2026', 325.99, 68.46, 394.45],
    ['Tol', 'Tolkosten', '4-10-2026', '4-10-2026', 1.57, 0, 1.57],
    ['Brandstofafrekening', 'Brandstofafrekening', '1-9-2026', '30-9-2026', 874.53, 0, 874.53],
    ['Eigen Risico', 'Eigen risico', '6-11-2026', '6-11-2026', 318, 0, 318],
    ['ROB', 'Poolkosten', '1-11-2026', '30-11-2026', 74.76, 15.7, 90.46],
    ['Herrekening contract', 'Herrekening contract', '1-9-2026', '30-9-2026', -1211.05, -254.32, -1465.37],
    ['Manco bij inname', 'Sleutels', '1-11-2026', '30-11-2026', 350, 73.5, 423.5],
    ['Iets nieuws', 'Iets nieuws', '1-11-2026', '30-11-2026', 10, 2.1, 12.1],
  ])
  assert.deepEqual(rows[0].values.slice(0, 4), ['AA Lease', '3000001', '10000001', 'AB123C'])
  assert.equal(rows[0].values[6], '16-11-2026')
  assert.equal(rows[4].values[16], 'Tol - Tolkosten - A24/Blankenburgverbinding 4/10/2026 14:22')
  assert.equal(rows.at(-1).needsCheck, true)
  assert.deepEqual(rows.notices, ['Kostensoort niet herkend bij 1 regel(s); Produit is daar gelijk aan Type coût (gemarkeerd).'])
  assert.deepEqual(parseAaLeasePeriodDate('11226'), { year: 2026, month: 12, day: 1 })
  assert.deepEqual(parseAaLeasePeriodDate('301126'), { year: 2026, month: 11, day: 30 })
})
