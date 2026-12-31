import {
  DEFAULT_FINANCING,
  calculateMileage,
  dayFromFileName,
  dayToDate,
  dayToIso,
  daysPerYear,
  deviationClass,
  DEFAULT_TOLERANCE,
  financingMethods,
  formatDay,
  isAllowedStatus,
  latestMileageDay,
  summarize,
  toDay,
} from './calculation.js'

const $ = (id) => document.getElementById(id)
const state = { start: null, end: null, results: [], summary: null, lang: 'nl' }

// ---------- Vertalingen (resultaat en Excel-export) ----------

const I18N = {
  nl: {
    locale: 'nl-NL',
    summaryTitle: '4. Samenvatting',
    categoryTitle: 'Per aandrijving',
    methodTitle: 'Per berekeningsmethode',
    yearTitle: 'Per kalenderjaar',
    yearHead: ['Jaar', "Aantal auto's", 'Totaal km', 'Ton CO²'],
    vehiclesTitle: '5. Voertuigen',
    search: 'Zoek op kenteken, entiteit, opmerking…',
    exportButton: 'Excel export',
    kpis: ['Voertuigen', 'Totaal km', 'Gem. km per voertuig', 'Dagen in periode', 'Ton CO²', 'Te controleren'],
    categoryHead: ['Aandrijving', "Aantal auto's", 'Totaal km', 'Gem. km per auto', 'Ton CO²'],
    methodHead: ['Methode', "Aantal auto's", 'Totaal km', 'Aandeel km'],
    total: 'Totaal',
    categories: {
      electric: 'Elektrisch',
      hybrid: 'Hybride (benzine)',
      phev: 'Plug-in hybride',
      combustion: 'Verbranding',
      unknown: 'Onbekend',
    },
    methods: {
      readings: 'Twee km-standen',
      lifetime: 'Km-stand sinds 1e toelating',
      contract: 'Contractueel jaarkilometrage',
      none: 'Geen gegevens',
    },
    notes: {
      decreased: 'Km-stand eind lager dan begin',
      unchanged: 'Km-stand niet gewijzigd',
      inconsistent: (row) => `Controleren: km-standen kloppen onderling niet (${Math.round(row.inconsistentReadings.between)} km/dag tussen de standen, ${Math.round(row.inconsistentReadings.lifetime)} km/dag sinds 1e toelating), ${row.method === 'contract' ? 'contractueel jaarkilometrage gebruikt' : `dagen sinds 1e toelating gebruikt met km-stand ${row.lifetimeReading}`}`,
      lifetimeImplausible: (row) => `Controleren: km-stand sinds 1e toelating geeft ${Math.round(row.lifetimeRate)} km/dag, contractueel jaarkilometrage gebruikt`,
      shortInterval: ({ rejectedReadings: r }) => r
        ? `Km-standen liggen ${r.days} dagen uit elkaar (minimaal ${r.minDays} nodig), dagen sinds 1e toelating gebruikt`
        : 'Km-standen te dicht bij elkaar, dagen sinds 1e toelating gebruikt',
      unstable: 'Controleren: km-standen kort na elkaar en tempo wijkt sterk af van gemiddelde sinds 1e toelating',
      noData: 'Geen km-standen en geen jaarkilometrage',
      missingInEnd: 'Niet meer in eind-overzicht',
      newInEnd: 'Nieuw in eind-overzicht',
      implausible: 'Controleren: meer dan 250 km per dag',
      low: 'Controleren: minder dan 3 km per dag',
      contractTotal: 'Jaarkilometrage boven 100.000: als totaal over de looptijd omgerekend',
    },
    statuses: {},
    columns: {
      plate: 'Kenteken',
      km: 'Gereden km in periode',
      kmShort: 'Gereden km',
      co2Tonnes: 'Ton CO²',
      category: 'Groep rapportage',
      powertrain: 'Powertrain',
      fuelType: 'Brandstof',
      co2: 'CO² (g/km)',
      entity: 'Entiteit',
      costCenter: 'Kostenplaats',
      supplier: 'Leasemaatschappij',
      financing: 'Financiering',
      brand: 'Merk',
      model: 'Model',
      statusStart: 'Status begin',
      statusEnd: 'Status eind',
      startDate: 'Start contract',
      exitDate: 'Uitdatum',
      registrationDate: 'Datum 1e toelating',
      activeFrom: 'Actief in periode vanaf',
      activeTo: 'Actief in periode t/m',
      activeDays: 'Actieve dagen in periode',
      readingDays: 'Dagen tussen km-standen',
      kmYear: (year) => `Gereden km ${year}`,
      contractDuration: 'Looptijd (maanden)',
      reading1Day: 'Datum stand 1',
      reading1Km: 'Km-stand 1',
      reading2Day: 'Datum stand 2',
      reading2Km: 'Km-stand 2',
      kmPerDay: 'Km per dag',
      method: 'Methode',
      contractMileage: 'Jaarkilometrage contract',
      expectedKm: 'Verwacht km (contract)',
      deviationKm: 'Afwijking km',
      deviationPct: 'Afwijking %',
      deviationClass: 'Beoordeling',
      driver: 'Berijder',
      endDate: 'Einde contract',
      notes: 'Opmerkingen',
    },
    sheets: { report: 'Rapportage', data: 'Data', method: 'Methodologie' },
    deviationTitle: 'Afwijking gereden km t.o.v. contract',
    deviationHead: ['Beoordeling', "Aantal auto's", 'Gereden km', 'Verwacht km (contract)', 'Afwijking km', 'Afwijking %'],
    deviation: { over: 'Boven contract', within: 'Binnen tolerantie', under: 'Onder contract', none: 'Geen vergelijking' },
    comparedTotal: 'Totaal vergeleken',
    filterAll: 'Alle voertuigen',
    deviationReport: (tol) => `Afwijking gereden km t.o.v. contract (tolerantie ±${tol}%)`,
    report: {
      title: 'Kilometerrapportage',
      info: ['Periode vanaf', 'Periode tot en met', 'Dagen in periode', 'Financieringsvormen', 'Statussen', 'Begin-overzicht', 'Eind-overzicht'],
      statuses: 'Actief, Inactief, Inleverproces bezig',
      perCategory: 'Gereden kilometers per aandrijving',
      leaseTitle: "Leaseauto's – aanlevering duurzaamheidsrapportage",
      leaseInfo: ['Eenheid afstand', 'Aantal voertuigen in vloot', 'Dagen in rapportageperiode'],
      leaseHead: ["Overzicht leaseauto's", "Aantal auto's", 'Totaal gereden km'],
      leaseRows: {
        electric: "Elektrische leaseauto's",
        hybrid: "Hybride leaseauto's (benzine)",
        phev: "Plug-in hybride leaseauto's",
        combustion: "Leaseauto's met verbrandingsmotor",
        unknown: "Leaseauto's met onbekende aandrijving",
      },
      leaseTotal: 'Totaal',
      groups: [
        ['Per entiteit', 'Entiteit'],
        ['Per leasemaatschappij', 'Leasemaatschappij'],
        ['Per berekeningsmethode', 'Methode'],
      ],
      fileName: 'Kilometerrapportage',
      to: 'tm',
    },
    methodology: [
      ['Berekening gereden kilometers over de periode', true],
      [''],
      ['Voor deze rapportage zijn twee Full Fleetoverviews vergeleken: één van het begin en één van het einde van de periode. De voertuigen zijn op kenteken gekoppeld. Per voertuig wordt een gemiddeld aantal kilometers per dag bepaald en vermenigvuldigd met het aantal dagen dat het voertuig binnen de periode actief was.'],
      [''],
      ['1. Twee km-standen', true],
      ['Staan in beide overzichten bruikbare kilometerstanden die minimaal een kwart van de actieve dagen van het voertuig in de periode uit elkaar liggen (minimaal 30 en maximaal 90 dagen; bij een heel jaar actief 90 dagen, bij een kwartaal 30 dagen), dan is het gemiddelde per dag het verschil in kilometers gedeeld door het aantal dagen tussen beide standen. Liggen de standen dichter bij elkaar, dan zijn ze te weinig betrouwbaar en wordt methode 2 gebruikt. Liggen ze minder dan de helft van de actieve dagen uit elkaar (minimaal 45 en maximaal 180 dagen), dan wordt het tempo vergeleken met het gemiddelde sinds 1e toelating; is het meer dan twee keer zo hoog of minder dan de helft, dan krijgt het voertuig de opmerking "Controleren".'],
      [''],
      ['2. Km-stand sinds 1e toelating', true],
      ['Is er maar één bruikbare kilometerstand (bijvoorbeeld bij een nieuw voertuig, of als de stand niet is gewijzigd), dan delen we de meest recente stand door het aantal dagen sinds de datum van 1e toelating. Dit geldt ook als de twee standen te dicht bij elkaar liggen. In de export staan dan wel beide km-standen, maar km per dag is km-stand 2 gedeeld door het aantal dagen sinds 1e toelating.'],
      [''],
      ['3. Contractueel jaarkilometrage', true],
      ['Zonder bruikbare kilometerstand gebruiken we het contractuele jaarkilometrage, gedeeld door 365. Op voertuigniveau is dit minder nauwkeurig, maar voor het totale wagenpark geeft het een beter beeld dan de waarde op nul te zetten.'],
      [''],
      ['Actieve dagen', true],
      ['Een voertuig telt mee vanaf de startdatum van het contract (of de eerste dag van de periode) tot en met de uitdatum (of de laatste dag van de periode). Voertuigen die tijdens de periode zijn gestart of ingeleverd tellen dus alleen mee voor de dagen dat ze actief waren.'],
      [''],
      ['Uitgangspunten', true],
      ['• Alleen kentekens met status Actief, Inactief of Inleverproces bezig worden meegenomen. Bestellingen en annuleringen tellen niet mee.'],
      ['• Kilometerstanden van 100 km of minder worden genegeerd.'],
      ['• Kloppen de twee km-standen onderling niet (het tempo ertussen is meer dan twee keer zo hoog als zowel het gemiddelde sinds 1e toelating als het contract, bijvoorbeeld door een stand van 1.000.000 km of een te lage begin-stand), dan rekenen we met de stand die op zichzelf een geloofwaardig gemiddelde sinds 1e toelating geeft. Geeft de km-stand sinds 1e toelating meer dan 250 km per dag (bijvoorbeeld bij een geïmporteerde auto), dan gebruiken we het contractuele jaarkilometrage. Deze voertuigen krijgen de opmerking "Controleren".'],
      ['• Beslaat de periode meer dan één kalenderjaar, dan worden de gereden kilometers per voertuig ook per kalenderjaar verdeeld: km per dag × actieve dagen in dat jaar.'],
      ['• Dubbele regels van hetzelfde kenteken worden samengevoegd; de meest recente kilometerstand wordt gebruikt.'],
      ['• CO²-uitstoot = CO²-waarde (g/km) uit het Full Fleetoverview × gereden kilometers. Volledig elektrische auto\'s rekenen we als 0.'],
      ['• Afwijking t.o.v. contract: verwachte km = contractueel jaarkilometrage ÷ 365 × actieve dagen. Afwijking % = gereden km ÷ verwachte km − 1. Auto\'s waarvan de gereden km zelf op het contract zijn geschat, worden niet vergeleken.'],
      ['• Een contractueel jaarkilometrage boven 100.000 km wordt gezien als totaal over de looptijd en omgerekend naar een jaarkilometrage.'],
      ['• Voertuigen met de opmerking "Controleren" (meer dan 250 of minder dan 3 km per dag), "Km-stand eind lager dan begin" of zonder gegevens verdienen een handmatige controle.'],
    ],
  },
  en: {
    locale: 'en-GB',
    summaryTitle: '4. Summary',
    categoryTitle: 'By powertrain',
    methodTitle: 'By calculation method',
    yearTitle: 'By calendar year',
    yearHead: ['Year', 'Number of cars', 'Total km', 'Tonnes CO²'],
    vehiclesTitle: '5. Vehicles',
    search: 'Search by plate, entity, remark…',
    exportButton: 'Excel export',
    kpis: ['Vehicles', 'Total km', 'Avg. km per vehicle', 'Days in period', 'Tonnes CO²', 'To check'],
    categoryHead: ['Powertrain', 'Number of cars', 'Total km', 'Avg. km per car', 'Tonnes CO²'],
    methodHead: ['Method', 'Number of cars', 'Total km', 'Share of km'],
    total: 'Total',
    categories: {
      electric: 'Electric',
      hybrid: 'Hybrid (petrol)',
      phev: 'Plug-in hybrid',
      combustion: 'Combustion',
      unknown: 'Unknown',
    },
    methods: {
      readings: 'Two odometer readings',
      lifetime: 'Reading since first registration',
      contract: 'Contractual annual mileage',
      none: 'No data',
    },
    notes: {
      decreased: 'End reading lower than start reading',
      unchanged: 'Odometer reading unchanged',
      inconsistent: (row) => `Check: readings do not match (${Math.round(row.inconsistentReadings.between)} km/day between the readings, ${Math.round(row.inconsistentReadings.lifetime)} km/day since first registration), ${row.method === 'contract' ? 'contractual annual mileage used' : `days since first registration used with reading ${row.lifetimeReading}`}`,
      lifetimeImplausible: (row) => `Check: reading since first registration gives ${Math.round(row.lifetimeRate)} km/day, contractual annual mileage used`,
      shortInterval: ({ rejectedReadings: r }) => r
        ? `Readings are ${r.days} days apart (at least ${r.minDays} needed), days since first registration used`
        : 'Readings too close together, days since first registration used',
      unstable: 'Check: readings close together and rate differs strongly from the average since first registration',
      noData: 'No readings and no annual mileage',
      missingInEnd: 'No longer in end overview',
      newInEnd: 'New in end overview',
      implausible: 'Check: more than 250 km per day',
      low: 'Check: less than 3 km per day',
      contractTotal: 'Annual mileage above 100,000: converted as total over the contract term',
    },
    statuses: {
      Actief: 'Active',
      Inactief: 'Inactive',
      'Inleverproces bezig': 'Return in progress',
    },
    columns: {
      plate: 'Licence plate',
      km: 'Km driven in period',
      kmShort: 'Km driven',
      co2Tonnes: 'Tonnes CO²',
      category: 'Reporting group',
      powertrain: 'Powertrain',
      fuelType: 'Fuel type',
      co2: 'CO² (g/km)',
      entity: 'Entity',
      costCenter: 'Cost centre',
      supplier: 'Leasing company',
      financing: 'Financing',
      brand: 'Brand',
      model: 'Model',
      statusStart: 'Status start',
      statusEnd: 'Status end',
      startDate: 'Contract start',
      exitDate: 'Exit date',
      registrationDate: 'First registration',
      activeFrom: 'Active in period from',
      activeTo: 'Active in period until',
      activeDays: 'Active days in period',
      readingDays: 'Days between readings',
      kmYear: (year) => `Km driven ${year}`,
      contractDuration: 'Contract term (months)',
      reading1Day: 'Date reading 1',
      reading1Km: 'Reading 1 (km)',
      reading2Day: 'Date reading 2',
      reading2Km: 'Reading 2 (km)',
      kmPerDay: 'Km per day',
      method: 'Method',
      contractMileage: 'Contractual annual mileage',
      expectedKm: 'Expected km (contract)',
      deviationKm: 'Deviation km',
      deviationPct: 'Deviation %',
      deviationClass: 'Assessment',
      driver: 'Driver',
      endDate: 'Contract end',
      notes: 'Remarks',
    },
    sheets: { report: 'Report', data: 'Data', method: 'Methodology' },
    deviationTitle: 'Kilometres driven vs. contract',
    deviationHead: ['Assessment', 'Number of cars', 'Km driven', 'Expected km (contract)', 'Deviation km', 'Deviation %'],
    deviation: { over: 'Above contract', within: 'Within tolerance', under: 'Below contract', none: 'No comparison' },
    comparedTotal: 'Total compared',
    filterAll: 'All vehicles',
    deviationReport: (tol) => `Kilometres driven vs. contract (tolerance ±${tol}%)`,
    report: {
      title: 'Mileage report',
      info: ['Period from', 'Period until', 'Days in period', 'Financing methods', 'Statuses', 'Start overview', 'End overview'],
      statuses: 'Active, Inactive, Return in progress',
      perCategory: 'Kilometres driven by powertrain',
      leaseTitle: 'Lease car travel – sustainability reporting',
      leaseInfo: ['Units for distance', '#Vehicles in fleet', 'Days of reporting period'],
      leaseHead: ['Lease car overview', 'Total # of cars', 'Total # KM driven'],
      leaseRows: {
        electric: 'Lease electric vehicles',
        hybrid: 'Lease petrol hybrid vehicles',
        phev: 'Lease plug-in-hybrid vehicles',
        combustion: 'Lease combustion vehicles',
        unknown: 'Lease unknown vehicles',
      },
      leaseTotal: 'Total',
      groups: [
        ['By entity', 'Entity'],
        ['By leasing company', 'Leasing company'],
        ['By calculation method', 'Method'],
      ],
      fileName: 'Mileage report',
      to: 'to',
    },
    methodology: [
      ['Calculation of kilometres driven in the period', true],
      [''],
      ['This report compares two Full Fleetoverviews: one from the start and one from the end of the period. Vehicles are matched on licence plate. For each vehicle an average number of kilometres per day is determined and multiplied by the number of days the vehicle was active within the period.'],
      [''],
      ['1. Two odometer readings', true],
      ['If both overviews contain usable odometer readings at least a quarter of the active days of the vehicle in the period apart (at least 30 and at most 90 days; 90 days when active for a full year, 30 days for a quarter), the daily average is the difference in kilometres divided by the number of days between the readings. Readings closer together are not reliable enough and method 2 is used instead. If they are less than half the active days apart (at least 45 and at most 180 days), the rate is compared with the average since first registration; if it is more than twice as high or less than half, the vehicle is marked "Check".'],
      [''],
      ['2. Reading since first registration', true],
      ['If only one usable reading is available (for example for a new vehicle, or when the reading did not change), the most recent reading is divided by the number of days since the date of first registration. This also applies when the two readings are too close together. The export then still shows both readings, but km per day is reading 2 divided by the number of days since first registration.'],
      [''],
      ['3. Contractual annual mileage', true],
      ['Without a usable odometer reading the contractual annual mileage divided by 365 is used. This is less accurate per vehicle, but gives a better picture for the fleet as a whole than setting the value to zero.'],
      [''],
      ['Active days', true],
      ['A vehicle counts from the contract start date (or the first day of the period) up to and including the exit date (or the last day of the period). Vehicles that started or were returned during the period only count for the days they were active.'],
      [''],
      ['Assumptions', true],
      ['• Only licence plates with status Active, Inactive or Return in progress are included. Orders and cancellations are excluded.'],
      ['• Odometer readings of 100 km or less are ignored.'],
      ['• If the two readings do not match (the rate between them is more than twice both the average since first registration and the contract, for example because of a reading of 1,000,000 km or a start reading that is too low), the reading that gives a credible average since first registration on its own is used. If the reading since first registration gives more than 250 km per day (for example for an imported car), the contractual annual mileage is used. These vehicles are marked "Check".'],
      ['• If the period covers more than one calendar year, the kilometres per vehicle are also split by calendar year: km per day × active days in that year.'],
      ['• Duplicate rows of the same licence plate are merged; the most recent odometer reading is used.'],
      ['• CO² emissions = CO² value (g/km) from the Full Fleetoverview × kilometres driven. Fully electric cars count as 0.'],
      ['• Deviation vs. contract: expected km = contractual annual mileage ÷ 365 × active days. Deviation % = km driven ÷ expected km − 1. Vehicles whose kilometres were themselves estimated from the contract are not compared.'],
      ['• A contractual annual mileage above 100,000 km is treated as the total over the contract term and converted to an annual mileage.'],
      ['• Vehicles with the remark "Check" (more than 250 or less than 3 km per day), "End reading lower than start reading" or without data should be reviewed manually.'],
    ],
  },
}

const t = () => I18N[state.lang]
const fmt = (digits = 0) => new Intl.NumberFormat(t().locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
const statusText = (status) => t().statuses[status] || status || ''
const notesText = (row) => row.notes.map((note) => {
  const text = t().notes[note]
  if (typeof text === 'function') return text(row)
  return text || note
}).join('; ')
const categoryText = (key) => t().categories[key]
const methodText = (key) => t().methods[key]
const tolerance = () => {
  const text = String($('tolerance').value ?? '').trim().replace(',', '.')
  const value = Number(text)
  return text !== '' && Number.isFinite(value) && value >= 0 ? value / 100 : DEFAULT_TOLERANCE
}
const tolerancePct = () => Math.round(tolerance() * 1000) / 10
const deviationText = (row) => t().deviation[deviationClass(row, tolerance())]
function deviationHtml(row) {
  if (row.deviationPct === null) return ''
  const pct = fmt(1).format(row.deviationPct * 100)
  return `<span class="dev ${deviationClass(row, tolerance())}">${row.deviationPct > 0 ? '+' : ''}${pct}%</span>`
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  })[char])
}

function readingText(reading) {
  if (!reading) return ''
  return `${fmt().format(reading.km)} km · ${formatDay(reading.day)}`
}

function tableColumns() {
  const c = t().columns
  return [
    [c.plate, (row) => row.displayPlate || row.plate],
    [c.entity, (row) => row.entity],
    [c.costCenter, (row) => row.costCenter],
    [c.powertrain, (row) => row.powertrain],
    [c.supplier, (row) => row.supplier],
    [c.financing, (row) => row.financing],
    [c.statusStart, (row) => statusText(row.statusStart)],
    [c.statusEnd, (row) => statusText(row.statusEnd)],
    [c.contractDuration, (row) => row.contractDuration || '', 'num'],
    [c.contractMileage, (row) => (row.contractAnnual ? fmt().format(row.contractAnnual) : ''), 'num'],
    [c.activeDays, (row) => row.activeDays, 'num'],
    [c.reading1Km, (row) => readingText(row.reading1)],
    [c.reading2Km, (row) => readingText(row.reading2)],
    [c.readingDays, (row) => row.readingDays ?? '', 'num'],
    [c.method, (row) => `<span class="badge ${row.method}">${escapeHtml(methodText(row.method))}</span>`, '', true],
    [c.kmPerDay, (row) => fmt(1).format(row.kmPerDay), 'num'],
    [c.kmShort, (row) => fmt().format(row.km), 'num'],
    [c.expectedKm, (row) => (row.expectedKm === null ? '' : fmt().format(row.expectedKm)), 'num'],
    [c.deviationKm, (row) => (row.deviationKm === null ? '' : fmt().format(row.deviationKm)), 'num'],
    [c.deviationPct, deviationHtml, 'num', true],
    [c.deviationClass, deviationText],
    [c.co2Tonnes, (row) => fmt(2).format(row.co2Tonnes), 'num'],
    [c.notes, (row) => notesText(row), 'note'],
  ]
}

function setStatus(message, isError = false) {
  $('status').textContent = message
  $('status').classList.toggle('error', isError)
}

// ---------- Uploads en instellingen ----------

async function readFleet(file) {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  let rows = []
  for (const name of workbook.SheetNames) {
    const sheetRows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: '', raw: true })
    if (sheetRows.length > rows.length) rows = sheetRows
  }
  if (!rows.length || !Object.hasOwn(rows[0], 'License Plate')) {
    throw new Error(`${file.name} lijkt geen Full Fleetoverview te zijn (kolom "License Plate" ontbreekt).`)
  }
  return rows
}

async function loadFile(slot, file) {
  if (!file) return
  const box = $(`${slot}Box`)
  try {
    setStatus(`${file.name} wordt ingelezen…`)
    const rows = await readFleet(file)
    state[slot] = { name: file.name, rows, fileDay: dayFromFileName(file.name), latest: latestMileageDay(rows) }
    box.classList.add('ready')
    box.querySelector('.file-button').textContent = 'Upload voltooid'
    $(`${slot}Info`).textContent = `${file.name} · ${fmt().format(rows.length)} regels`
    setStatus('')
    afterUpload()
  } catch (error) {
    state[slot] = null
    box.classList.remove('ready')
    setStatus(error.message, true)
  }
}

function afterUpload() {
  if (state.start && state.end) {
    // Verkeerd om geüpload? Dan wisselen we de bestanden op basis van de datum.
    const startKey = state.start.fileDay ?? state.start.latest ?? 0
    const endKey = state.end.fileDay ?? state.end.latest ?? 0
    if (startKey > endKey) {
      ;[state.start, state.end] = [state.end, state.start]
      $('startInfo').textContent = `${state.start.name} · ${fmt().format(state.start.rows.length)} regels`
      $('endInfo').textContent = `${state.end.name} · ${fmt().format(state.end.rows.length)} regels`
      setStatus('De bestanden zijn omgewisseld: het oudste overzicht staat nu bij "Begin van de periode".')
    }
    suggestPeriod()
    renderFinancingOptions()
  }
  updateProcessButton()
}

function suggestPeriod() {
  if (!$('periodStart').value && state.start?.fileDay != null) $('periodStart').value = dayToIso(state.start.fileDay + 1)
  if (!$('periodEnd').value && state.end?.fileDay != null) $('periodEnd').value = dayToIso(state.end.fileDay)
  updatePeriodDays()
}

function updatePeriodDays() {
  const start = toDay($('periodStart').value)
  const end = toDay($('periodEnd').value)
  $('periodDays').textContent = start !== null && end !== null && end >= start
    ? `${end - start + 1} dagen in de periode.`
    : 'Kies de eerste en laatste dag van de periode.'
  updateProcessButton()
}

function renderFinancingOptions() {
  const methods = financingMethods(state.start?.rows, state.end?.rows)
  const counts = new Map()
  for (const row of state.end?.rows || []) {
    if (!row['License Plate'] || !isAllowedStatus(row.Status)) continue
    const key = String(row['Financing Method'] ?? '').trim() || '(leeg)'
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  $('financingOptions').replaceChildren(...methods.map((method) => {
    const label = document.createElement('label')
    label.className = 'check-option'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.value = method
    input.checked = DEFAULT_FINANCING.includes(method)
    input.addEventListener('change', updateProcessButton)
    const text = document.createElement('span')
    text.textContent = method
    const count = document.createElement('small')
    count.textContent = `(${counts.get(method) || 0})`
    label.append(input, text, count)
    return label
  }))
}

function selectedFinancing() {
  return [...$('financingOptions').querySelectorAll('input:checked')].map((input) => input.value)
}

function updateProcessButton() {
  const start = toDay($('periodStart').value)
  const end = toDay($('periodEnd').value)
  $('processButton').disabled = !(state.start && state.end && start !== null && end !== null && end >= start && selectedFinancing().length)
}

function setLanguage(lang) {
  state.lang = lang
  document.querySelectorAll('.flag-button').forEach((button) => button.classList.toggle('selected', button.dataset.lang === lang))
  applyStaticTexts()
  if (state.results.length) {
    renderSummary()
    renderResults()
  }
}

function applyStaticTexts() {
  $('summaryTitle').textContent = t().summaryTitle
  $('categoryTitle').textContent = t().categoryTitle
  $('methodTitle').textContent = t().methodTitle
  $('vehiclesTitle').textContent = t().vehiclesTitle
  $('search').placeholder = t().search
  $('deviationTitle').textContent = t().deviationTitle
  const filter = $('deviationFilter')
  const current = filter.value || 'all'
  filter.innerHTML = ['all', 'over', 'within', 'under', 'none']
    .map((key) => `<option value="${key}">${escapeHtml(key === 'all' ? t().filterAll : t().deviation[key])}</option>`).join('')
  filter.value = current
}

// ---------- Verwerken en tonen ----------

function process() {
  try {
    const periodStart = toDay($('periodStart').value)
    const periodEnd = toDay($('periodEnd').value)
    state.results = calculateMileage({
      startRows: state.start.rows,
      endRows: state.end.rows,
      periodStart,
      periodEnd,
      financing: selectedFinancing(),
    })
    state.summary = summarize(state.results, periodStart, periodEnd, tolerance())
    renderSummary()
    renderResults()
    $('exportButton').disabled = !state.results.length
    setStatus(`${fmt().format(state.results.length)} voertuigen verwerkt over ${formatDay(periodStart)} t/m ${formatDay(periodEnd)}.`)
  } catch (error) {
    setStatus(error.message, true)
  }
}

function renderSummary() {
  const summary = state.summary
  const labels = t().kpis
  const kpis = [
    [labels[0], fmt().format(summary.vehicles)],
    [labels[1], fmt().format(summary.totalKm)],
    [labels[2], fmt().format(summary.averageKm)],
    [labels[3], fmt().format(summary.periodDays)],
    [labels[4], fmt(2).format(summary.co2Tonnes)],
    [labels[5], fmt().format(summary.warnings), summary.warnings ? 'warn' : ''],
  ]
  $('kpis').innerHTML = kpis.map(([label, value, extra]) =>
    `<div class="kpi ${extra || ''}"><b>${value}</b><span>${label}</span></div>`).join('')

  const head = (cells) => `<thead><tr>${cells.map((cell, i) => `<th class="${i ? 'num' : ''}">${escapeHtml(cell)}</th>`).join('')}</tr></thead>`
  $('categoryTable').innerHTML = `${head(t().categoryHead)}
    <tbody>${summary.byCategory.map((row) => `<tr><td>${escapeHtml(categoryText(row.key))}</td><td class="num">${fmt().format(row.vehicles)}</td><td class="num">${fmt().format(row.km)}</td><td class="num">${fmt().format(row.vehicles ? row.km / row.vehicles : 0)}</td><td class="num">${fmt(2).format(row.co2Tonnes)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${t().total}</td><td class="num">${fmt().format(summary.vehicles)}</td><td class="num">${fmt().format(summary.totalKm)}</td><td class="num">${fmt().format(summary.averageKm)}</td><td class="num">${fmt(2).format(summary.co2Tonnes)}</td></tr></tfoot>`

  $('yearBox').hidden = summary.byYear.length < 2
  $('yearTitle').textContent = t().yearTitle
  $('yearTable').innerHTML = `${head(t().yearHead)}
    <tbody>${summary.byYear.map((row) => `<tr><td>${row.year}</td><td class="num">${fmt().format(row.vehicles)}</td><td class="num">${fmt().format(row.km)}</td><td class="num">${fmt(2).format(row.co2Tonnes)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${t().total}</td><td></td><td class="num">${fmt().format(summary.totalKm)}</td><td class="num">${fmt(2).format(summary.co2Tonnes)}</td></tr></tfoot>`

  $('methodTable').innerHTML = `${head(t().methodHead)}
    <tbody>${summary.byMethod.map((row) => `<tr><td>${escapeHtml(methodText(row.key))}</td><td class="num">${fmt().format(row.vehicles)}</td><td class="num">${fmt().format(row.km)}</td><td class="num">${summary.totalKm ? Math.round((row.km / summary.totalKm) * 100) : 0}%</td></tr>`).join('')}</tbody>`
  const devRow = (label, row, cls = '') => `<tr><td>${label}</td><td class="num">${fmt().format(row.vehicles)}</td><td class="num">${fmt().format(row.km)}</td><td class="num">${row.key === 'none' ? '' : fmt().format(row.expectedKm)}</td><td class="num">${row.key === 'none' ? '' : fmt().format(row.deviationKm)}</td><td class="num ${cls}">${row.key === 'none' || !row.expectedKm ? '' : `${row.km >= row.expectedKm ? '+' : ''}${fmt(1).format((row.km / row.expectedKm - 1) * 100)}%`}</td></tr>`
  $('deviationTitle').textContent = `${t().deviationTitle} (±${tolerancePct()}%)`
  $('deviationTable').innerHTML = `${head(t().deviationHead)}
    <tbody>${summary.deviation.filter((row) => row.key !== 'none').map((row) => devRow(t().deviation[row.key], row)).join('')}</tbody>
    <tbody class="total-row">${devRow(t().comparedTotal, { ...summary.deviationTotal, key: 'total' })}</tbody>
    <tbody>${devRow(t().deviation.none, summary.deviation.find((row) => row.key === 'none'))}</tbody>`
  $('summaryPanel').hidden = false
}

function renderResults() {
  const columns = tableColumns()
  $('resultsHead').innerHTML = columns.map(([label, , className]) => `<th class="${className === 'num' ? 'num' : ''}">${escapeHtml(label)}</th>`).join('')
  const query = $('search').value.trim().toLowerCase()
  const filter = $('deviationFilter').value || 'all'
  const filtered = filter === 'all' ? state.results : state.results.filter((row) => deviationClass(row, tolerance()) === filter)
  const rows = query
    ? filtered.filter((row) => [row.plate, row.displayPlate, row.entity, row.costCenter, row.supplier, notesText(row), methodText(row.method), categoryText(row.category), row.powertrain]
      .some((value) => String(value).toLowerCase().includes(query)))
    : filtered
  $('resultsBody').innerHTML = rows.map((row) => `<tr>${columns.map(([, value, className, isHtml]) => {
    const content = isHtml ? value(row) : escapeHtml(value(row))
    return `<td class="${className || ''}">${content}</td>`
  }).join('')}</tr>`).join('')
  $('resultsPanel').hidden = false
}

function clearAll() {
  Object.assign(state, { start: null, end: null, results: [], summary: null })
  for (const slot of ['start', 'end']) {
    const box = $(`${slot}Box`)
    box.classList.remove('ready')
    box.querySelector('.file-button').textContent = 'Selecteer of sleep bestand'
    $(`${slot}File`).value = ''
  }
  $('startInfo').textContent = 'Full Fleetoverview op of vlak voor de startdatum'
  $('endInfo').textContent = 'Full Fleetoverview op of vlak na de einddatum'
  $('periodStart').value = ''
  $('periodEnd').value = ''
  $('financingOptions').innerHTML = '<span class="hint">Verschijnt na het uploaden.</span>'
  $('summaryPanel').hidden = true
  $('resultsPanel').hidden = true
  $('exportButton').disabled = true
  $('search').value = ''
  setStatus('')
  updatePeriodDays()
}

// ---------- Excel-export ----------

const BLUE = 'FF213153'
const LIGHT = 'FFF5F7FA'

function styleHeader(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } }
    cell.alignment = { vertical: 'middle', wrapText: true }
  })
  row.height = 30
}

function sectionTitle(sheet, rowNumber, text) {
  const cell = sheet.getCell(`A${rowNumber}`)
  cell.value = text
  cell.font = { bold: true, size: 12, color: { argb: BLUE } }
}

const BASE_DATA_COLUMNS = [
  // Klant en voertuig
  { key: 'plate', width: 12 },
  { key: 'driver', width: 24 },
  { key: 'entity', width: 32 },
  { key: 'costCenter', width: 26 },
  { key: 'brand', width: 14 },
  { key: 'model', width: 18 },
  { key: 'powertrain', width: 11 },
  { key: 'co2', width: 10, numFmt: '0' },
  // Contract
  { key: 'supplier', width: 22 },
  { key: 'financing', width: 11 },
  { key: 'statusStart', width: 18 },
  { key: 'statusEnd', width: 18 },
  { key: 'registrationDate', width: 12, date: true },
  { key: 'startDate', width: 12, date: true },
  { key: 'endDate', width: 12, date: true },
  { key: 'contractDuration', width: 11, numFmt: '0' },
  { key: 'contractMileage', width: 13, numFmt: '#,##0' },
  { key: 'exitDate', width: 12, date: true },
  // Berekening
  { key: 'activeFrom', width: 13, date: true },
  { key: 'activeTo', width: 13, date: true },
  { key: 'activeDays', width: 11, numFmt: '0' },
  { key: 'reading1Day', width: 12, date: true },
  { key: 'reading1Km', width: 11, numFmt: '#,##0' },
  { key: 'reading2Day', width: 12, date: true },
  { key: 'reading2Km', width: 11, numFmt: '#,##0' },
  { key: 'readingDays', width: 11, numFmt: '0' },
  { key: 'method', width: 28 },
  { key: 'kmPerDay', width: 10, numFmt: '0.0' },
  { key: 'km', width: 14, numFmt: '#,##0' },
  { key: 'co2Tonnes', width: 10, numFmt: '0.000' },
  { key: 'expectedKm', width: 13, numFmt: '#,##0' },
  { key: 'deviationKm', width: 12, numFmt: '#,##0' },
  { key: 'deviationPct', width: 11, numFmt: '+0.0%;-0.0%;0.0%' },
  { key: 'deviationClass', width: 18 },
  { key: 'notes', width: 45 },
  // Verborgen hulpkolom: groep voor de tabellen op het Rapportage-blad (bij lege Powertrain afgeleid van de brandstof).
  { key: 'category', width: 18, hidden: true },
]

let DATA_COLUMNS = BASE_DATA_COLUMNS
const multiYear = () => (state.summary?.byYear?.length || 0) > 1

// Bij een periode over meerdere kalenderjaren komt na "Gereden km in periode" een kolom per jaar.
function setDataColumns() {
  if (!multiYear()) {
    DATA_COLUMNS = BASE_DATA_COLUMNS
    return
  }
  const index = BASE_DATA_COLUMNS.findIndex((column) => column.key === 'km') + 1
  const years = state.summary.byYear.map(({ year }) => ({ key: `km${year}`, year, width: 13, numFmt: '#,##0' }))
  DATA_COLUMNS = [...BASE_DATA_COLUMNS.slice(0, index), ...years, ...BASE_DATA_COLUMNS.slice(index)]
}

const columnHeader = (column) => (column.year ? t().columns.kmYear(column.year) : t().columns[column.key])

function columnLetter(key) {
  let n = DATA_COLUMNS.findIndex((column) => column.key === key) + 1
  let letters = ''
  while (n > 0) {
    const rest = (n - 1) % 26
    letters = String.fromCharCode(65 + rest) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

function buildDataSheet(workbook) {
  const sheet = workbook.addWorksheet(t().sheets.data, { views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }] })
  sheet.columns = DATA_COLUMNS.map((column) => ({ header: columnHeader(column), key: column.key, width: column.width }))
  styleHeader(sheet.getRow(1))
  const kmPerDayCol = columnLetter('kmPerDay')
  const daysCol = columnLetter('activeDays')
  const kmCol = columnLetter('km')
  const co2Col = columnLetter('co2')
  const categoryCol = columnLetter('category')
  const electric = categoryText('electric')

  state.results.forEach((row, index) => {
    const r = index + 2
    const values = {
      ...row,
      plate: row.displayPlate || row.plate,
      category: categoryText(row.category),
      method: methodText(row.method),
      statusStart: statusText(row.statusStart),
      statusEnd: statusText(row.statusEnd),
      notes: notesText(row),
      reading1Day: row.reading1?.day ?? null,
      reading1Km: row.reading1?.km ?? null,
      reading2Day: row.reading2?.day ?? null,
      reading2Km: row.reading2?.km ?? null,
      contractMileage: row.contractAnnual || null,
      contractDuration: row.contractDuration || null,
      expectedKm: row.expectedKm,
      deviationKm: row.deviationKm,
      deviationPct: row.deviationPct,
      deviationClass: deviationText(row),
    }
    const excelRow = sheet.addRow(DATA_COLUMNS.map((column) => {
      const value = values[column.key]
      if (column.date) return dayToDate(value)
      return value === '' ? null : value
    }))
    // Berekeningen als formule, zodat ze in Excel na te rekenen zijn.
    const cell = (key) => excelRow.getCell(DATA_COLUMNS.findIndex((column) => column.key === key) + 1)
    const ref = (key) => `${columnLetter(key)}${r}`
    if (row.readingDays !== null) {
      cell('readingDays').value = { formula: `${ref('reading2Day')}-${ref('reading1Day')}`, result: row.readingDays }
    }
    if (row.method === 'lifetime' && row.lifetimeFrom !== null && row.reading2) {
      // Km per dag sinds 1e toelating (of start contract als die datum ontbreekt), met de gebruikte km-stand.
      const originRef = ref(row.registrationDate !== null ? 'registrationDate' : 'startDate')
      const used = row.lifetimeReading === 1 ? 'reading1' : 'reading2'
      cell('kmPerDay').value = { formula: `${ref(`${used}Km`)}/(${ref(`${used}Day`)}-${originRef})`, result: row.kmPerDay }
    } else if (row.method === 'contract' && row.contractAnnual > 0) {
      cell('kmPerDay').value = { formula: `${ref('contractMileage')}/365`, result: row.kmPerDay }
    } else if (row.method === 'readings' && row.readingDays > 0) {
      cell('kmPerDay').value = { formula: `(${ref('reading2Km')}-${ref('reading1Km')})/${ref('readingDays')}`, result: row.kmPerDay }
    }
    cell('km').value = { formula: `${kmPerDayCol}${r}*${daysCol}${r}`, result: row.km }
    // Km per kalenderjaar: km per dag × actieve dagen in dat jaar.
    const yearDays = daysPerYear(row.activeFrom, row.activeTo)
    for (const column of DATA_COLUMNS.filter((item) => item.year)) {
      const y = column.year
      cell(column.key).value = {
        formula: `${kmPerDayCol}${r}*MAX(0,MIN(${ref('activeTo')},DATE(${y},12,31))-MAX(${ref('activeFrom')},DATE(${y},1,1))+1)`,
        result: row.kmPerDay * (yearDays[y] || 0),
      }
    }
    cell('co2Tonnes').value = {
      formula: `IF(${categoryCol}${r}="${electric}",0,${co2Col}${r}*${kmCol}${r}/1000000)`,
      result: row.co2Tonnes,
    }
    if (row.expectedKm !== null) {
      cell('expectedKm').value = { formula: `${ref('contractMileage')}/365*${ref('activeDays')}`, result: row.expectedKm }
    }
    if (row.deviationKm !== null) {
      cell('deviationKm').value = { formula: `${ref('km')}-${ref('expectedKm')}`, result: row.deviationKm }
      cell('deviationPct').value = { formula: `IFERROR(${ref('km')}/${ref('expectedKm')}-1,"")`, result: row.deviationPct }
    }
    const devClass = deviationClass(row, tolerance())
    if (devClass === 'over' || devClass === 'under') {
      cell('deviationPct').font = { bold: true, color: { argb: devClass === 'over' ? 'FFB42318' : 'FF1D3C78' } }
    }
    if (index % 2 === 1) excelRow.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } } })
  })

  DATA_COLUMNS.forEach((column, index) => {
    const excelColumn = sheet.getColumn(index + 1)
    if (column.numFmt) excelColumn.numFmt = column.numFmt
    if (column.date) excelColumn.numFmt = 'dd-mm-yyyy'
    if (column.hidden) excelColumn.hidden = true
  })
  sheet.getRow(1).eachCell((cell) => { cell.numFmt = 'General' })
  sheet.autoFilter = { from: 'A1', to: `${columnLetter('notes')}1` }
}

function buildReportSheet(workbook) {
  const summary = state.summary
  const text = t().report
  const sheet = workbook.addWorksheet(t().sheets.report, { views: [{ showGridLines: false }] })
  sheet.columns = [{ width: 40 }, { width: 18 }, { width: 18 }, { width: 20 }, { width: 18 }, { width: 14 }]
  const client = state.results.find((row) => row.client)?.client || ''
  const lastRow = Math.max(state.results.length + 1, 2)
  const range = (col) => `'${t().sheets.data}'!$${col}$2:$${col}$${lastRow}`
  const kmRange = range(columnLetter('km'))
  const catRange = range(columnLetter('category'))
  const co2Range = range(columnLetter('co2Tonnes'))
  const numberFormats = (from, to, formats) => {
    for (let i = from; i <= to; i++) {
      Object.entries(formats).forEach(([col, numFmt]) => { sheet.getCell(`${col}${i}`).numFmt = numFmt })
    }
  }

  sheet.getCell('A1').value = text.title
  sheet.getCell('A1').font = { bold: true, size: 18, color: { argb: BLUE } }
  sheet.getCell('A2').value = client
  sheet.getCell('A2').font = { bold: true, size: 13 }

  const infoValues = [
    [dayToDate(summary.periodStart), 'dd-mm-yyyy'],
    [dayToDate(summary.periodEnd), 'dd-mm-yyyy'],
    [summary.periodDays],
    [selectedFinancing().join(', ')],
    [text.statuses],
    [state.start.name],
    [state.end.name],
  ]
  infoValues.forEach(([value, numFmt], i) => {
    const row = sheet.getRow(4 + i)
    row.getCell(1).value = text.info[i]
    row.getCell(1).font = { bold: true }
    row.getCell(2).value = value
    if (numFmt) row.getCell(2).numFmt = numFmt
    row.getCell(2).alignment = { horizontal: 'left' }
  })

  // Per aandrijving
  let r = 13
  sectionTitle(sheet, r, text.perCategory)
  r += 1
  sheet.getRow(r).values = t().categoryHead
  styleHeader(sheet.getRow(r))
  const firstCategoryRow = r + 1
  for (const category of summary.byCategory) {
    r += 1
    const row = sheet.getRow(r)
    row.getCell(1).value = categoryText(category.key)
    row.getCell(2).value = { formula: `COUNTIF(${catRange},A${r})`, result: category.vehicles }
    row.getCell(3).value = { formula: `SUMIF(${catRange},A${r},${kmRange})`, result: category.km }
    row.getCell(4).value = { formula: `IFERROR(C${r}/B${r},0)`, result: category.vehicles ? category.km / category.vehicles : 0 }
    row.getCell(5).value = { formula: `SUMIF(${catRange},A${r},${co2Range})`, result: category.co2Tonnes }
  }
  r += 1
  const totalRow = sheet.getRow(r)
  totalRow.getCell(1).value = t().total
  totalRow.getCell(2).value = { formula: `SUM(B${firstCategoryRow}:B${r - 1})`, result: summary.vehicles }
  totalRow.getCell(3).value = { formula: `SUM(C${firstCategoryRow}:C${r - 1})`, result: summary.totalKm }
  totalRow.getCell(4).value = { formula: `IFERROR(C${r}/B${r},0)`, result: summary.averageKm }
  totalRow.getCell(5).value = { formula: `SUM(E${firstCategoryRow}:E${r - 1})`, result: summary.co2Tonnes }
  totalRow.font = { bold: true }
  totalRow.eachCell((cell) => { cell.border = { top: { style: 'thin', color: { argb: BLUE } } } })
  numberFormats(firstCategoryRow, r, { B: '#,##0', C: '#,##0', D: '#,##0', E: '0.00' })
  const categoryTotalRow = r

  // Per kalenderjaar (alleen bij een periode over meerdere jaren)
  if (multiYear()) {
    r += 3
    sectionTitle(sheet, r, t().yearTitle)
    r += 1
    sheet.getRow(r).values = t().yearHead
    styleHeader(sheet.getRow(r))
    const firstYearRow = r + 1
    const electric = categoryText('electric')
    for (const item of summary.byYear) {
      r += 1
      const yearRange = range(columnLetter(`km${item.year}`))
      const co2PerKm = range(columnLetter('co2'))
      sheet.getCell(`A${r}`).value = item.year
      sheet.getCell(`B${r}`).value = { formula: `COUNTIF(${yearRange},">0")`, result: item.vehicles }
      sheet.getCell(`C${r}`).value = { formula: `SUM(${yearRange})`, result: item.km }
      sheet.getCell(`D${r}`).value = { formula: `SUMPRODUCT((${catRange}<>"${electric}")*${co2PerKm}*${yearRange})/1000000`, result: item.co2Tonnes }
    }
    r += 1
    sheet.getCell(`A${r}`).value = t().total
    sheet.getCell(`C${r}`).value = { formula: `SUM(C${firstYearRow}:C${r - 1})`, result: summary.totalKm }
    sheet.getCell(`D${r}`).value = { formula: `SUM(D${firstYearRow}:D${r - 1})`, result: summary.co2Tonnes }
    sheet.getRow(r).font = { bold: true }
    ;['A', 'B', 'C', 'D'].forEach((col) => { sheet.getCell(`${col}${r}`).border = { top: { style: 'thin', color: { argb: BLUE } } } })
    numberFormats(firstYearRow, r, { A: '0', B: '#,##0', C: '#,##0', D: '0.00' })
    for (let i = firstYearRow; i <= r; i++) sheet.getCell(`A${i}`).alignment = { horizontal: 'left' }
  }

  // Aanlevering duurzaamheidsrapportage (opzet van het lease-template)
  r += 3
  sectionTitle(sheet, r, text.leaseTitle)
  r += 1
  const leaseStart = r
  const leaseInfo = [
    'km',
    { formula: `B${categoryTotalRow}`, result: summary.vehicles },
    summary.periodDays,
  ]
  leaseInfo.forEach((value, i) => {
    sheet.getCell(`A${r}`).value = text.leaseInfo[i]
    sheet.getCell(`B${r}`).value = value
    r += 1
  })
  r += 1
  sheet.getRow(r).values = text.leaseHead
  styleHeader(sheet.getRow(r))
  const leaseFirst = r + 1
  summary.byCategory.forEach((category, i) => {
    r += 1
    const source = firstCategoryRow + i
    sheet.getCell(`A${r}`).value = text.leaseRows[category.key]
    sheet.getCell(`B${r}`).value = { formula: `B${source}`, result: category.vehicles }
    sheet.getCell(`C${r}`).value = { formula: `ROUND(C${source},0)`, result: Math.round(category.km) }
  })
  r += 1
  sheet.getCell(`A${r}`).value = text.leaseTotal
  sheet.getCell(`B${r}`).value = { formula: `SUM(B${leaseFirst}:B${r - 1})`, result: summary.vehicles }
  sheet.getCell(`C${r}`).value = {
    formula: `SUM(C${leaseFirst}:C${r - 1})`,
    result: summary.byCategory.reduce((sum, c) => sum + Math.round(c.km), 0),
  }
  sheet.getRow(r).font = { bold: true }
  ;['A', 'B', 'C'].forEach((col) => { sheet.getCell(`${col}${r}`).border = { top: { style: 'thin', color: { argb: BLUE } } } })
  numberFormats(leaseStart, r, { B: '#,##0', C: '#,##0' })

  // Afwijking t.o.v. contract
  r += 3
  sectionTitle(sheet, r, t().deviationReport(tolerancePct()))
  r += 1
  sheet.getRow(r).values = t().deviationHead
  styleHeader(sheet.getRow(r))
  const classRange = range(columnLetter('deviationClass'))
  const expectedRange = range(columnLetter('expectedKm'))
  const deviationKmRange = range(columnLetter('deviationKm'))
  const firstDeviationRow = r + 1
  const deviationRows = ['over', 'within', 'under']
  for (const key of deviationRows) {
    const item = summary.deviation.find((row) => row.key === key)
    r += 1
    sheet.getCell(`A${r}`).value = t().deviation[key]
    sheet.getCell(`B${r}`).value = { formula: `COUNTIF(${classRange},A${r})`, result: item.vehicles }
    sheet.getCell(`C${r}`).value = { formula: `SUMIF(${classRange},A${r},${kmRange})`, result: item.km }
    sheet.getCell(`D${r}`).value = { formula: `SUMIF(${classRange},A${r},${expectedRange})`, result: item.expectedKm }
    sheet.getCell(`E${r}`).value = { formula: `SUMIF(${classRange},A${r},${deviationKmRange})`, result: item.deviationKm }
    sheet.getCell(`F${r}`).value = { formula: `IFERROR(C${r}/D${r}-1,"")`, result: item.expectedKm ? item.km / item.expectedKm - 1 : '' }
  }
  r += 1
  const total = summary.deviationTotal
  sheet.getCell(`A${r}`).value = t().comparedTotal
  sheet.getCell(`B${r}`).value = { formula: `SUM(B${firstDeviationRow}:B${r - 1})`, result: total.vehicles }
  sheet.getCell(`C${r}`).value = { formula: `SUM(C${firstDeviationRow}:C${r - 1})`, result: total.km }
  sheet.getCell(`D${r}`).value = { formula: `SUM(D${firstDeviationRow}:D${r - 1})`, result: total.expectedKm }
  sheet.getCell(`E${r}`).value = { formula: `SUM(E${firstDeviationRow}:E${r - 1})`, result: total.deviationKm }
  sheet.getCell(`F${r}`).value = { formula: `IFERROR(C${r}/D${r}-1,"")`, result: total.deviationPct }
  sheet.getRow(r).font = { bold: true }
  ;['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => { sheet.getCell(`${col}${r}`).border = { top: { style: 'thin', color: { argb: BLUE } } } })
  r += 1
  const none = summary.deviation.find((row) => row.key === 'none')
  sheet.getCell(`A${r}`).value = t().deviation.none
  sheet.getCell(`B${r}`).value = { formula: `COUNTIF(${classRange},A${r})`, result: none.vehicles }
  sheet.getCell(`C${r}`).value = { formula: `SUMIF(${classRange},A${r},${kmRange})`, result: none.km }
  numberFormats(firstDeviationRow, r, { B: '#,##0', C: '#,##0', D: '#,##0', E: '#,##0', F: '+0.0%;-0.0%;0.0%' })

  // Overige uitsplitsingen
  const groups = [
    summary.byEntity,
    summary.bySupplier,
    summary.byMethod.map((item) => ({ ...item, name: methodText(item.key) })),
  ]
  groups.forEach((rows, i) => {
    const [title, nameLabel] = text.groups[i]
    r += 3
    sectionTitle(sheet, r, title)
    r += 1
    sheet.getRow(r).values = [nameLabel, ...t().categoryHead.slice(1)]
    styleHeader(sheet.getRow(r))
    const first = r + 1
    for (const item of rows) {
      r += 1
      sheet.getRow(r).values = [item.name, item.vehicles, item.km, item.vehicles ? item.km / item.vehicles : 0, item.co2Tonnes ?? 0]
    }
    numberFormats(first, r, { B: '#,##0', C: '#,##0', D: '#,##0', E: '0.00' })
  })
}

function buildMethodSheet(workbook) {
  const sheet = workbook.addWorksheet(t().sheets.method, { views: [{ showGridLines: false }] })
  sheet.getColumn(1).width = 120
  t().methodology.forEach(([value, bold], i) => {
    const cell = sheet.getCell(`A${i + 1}`)
    cell.value = value
    cell.alignment = { wrapText: true, vertical: 'top' }
    if (bold) cell.font = { bold: true, color: { argb: BLUE }, size: i === 0 ? 14 : 11 }
  })
}

async function exportExcel() {
  if (!state.results.length) return
  try {
    $('exportButton').disabled = true
    setStatus('Excelbestand wordt gemaakt…')
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'TraXall Tools'
    workbook.created = new Date()
    // Excel berekent alle formules opnieuw bij openen, zodat ook nulwaarden direct zichtbaar zijn.
    workbook.calcProperties.fullCalcOnLoad = true
    setDataColumns()
    buildReportSheet(workbook)
    buildDataSheet(workbook)
    buildMethodSheet(workbook)

    const buffer = await workbook.xlsx.writeBuffer()
    const client = (state.results.find((row) => row.client)?.client || 'klant').replace(/[^\w-]+/g, '-')
    const { fileName, to } = t().report
    const name = `${fileName}_${dayToIso(state.summary.periodStart)}_${to}_${dayToIso(state.summary.periodEnd)}_${client}.xlsx`
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    link.download = name
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setStatus(`${name} is gedownload.`)
  } catch (error) {
    setStatus(`Export mislukt: ${error.message}`, true)
  } finally {
    $('exportButton').disabled = !state.results.length
  }
}

// ---------- Events ----------

for (const slot of ['start', 'end']) {
  const box = $(`${slot}Box`)
  $(`${slot}File`).addEventListener('change', (event) => loadFile(slot, event.target.files[0]))
  box.addEventListener('dragover', (event) => { event.preventDefault(); box.classList.add('drag-over') })
  box.addEventListener('dragleave', () => box.classList.remove('drag-over'))
  box.addEventListener('drop', (event) => {
    event.preventDefault()
    box.classList.remove('drag-over')
    loadFile(slot, event.dataTransfer.files[0])
  })
}

$('periodStart').addEventListener('change', updatePeriodDays)
$('periodEnd').addEventListener('change', updatePeriodDays)
$('processButton').addEventListener('click', process)
$('clearButton').addEventListener('click', clearAll)
$('exportButton').addEventListener('click', exportExcel)
$('langNl').addEventListener('click', () => setLanguage('nl'))
$('langEn').addEventListener('click', () => setLanguage('en'))
$('search').addEventListener('input', () => state.results.length && renderResults())
$('deviationFilter').addEventListener('change', () => state.results.length && renderResults())
$('tolerance').addEventListener('change', () => {
  if (!state.results.length) return
  state.summary = summarize(state.results, state.summary.periodStart, state.summary.periodEnd, tolerance())
  renderSummary()
  renderResults()
})
applyStaticTexts()
