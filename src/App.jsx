import logo from './assets/logo-traxall-tools.png'
import rdwIcon from './assets/icon-rdw-datacheck.png'
import fleetIcon from './assets/icon-vloot-analyse-intern.png'
import invoiceIcon from './assets/icon-factuurcontrole.png'
import costsIcon from './assets/icon-kostenrapportage.png'
import deductionsIcon from './assets/icon-inhoudingen.png'
import changesIcon from './assets/icon-mutatierapportage.png'
import countsIcon from './assets/icon-aantallen-voor-facturen.png'
import vatIcon from './assets/icon-btw-correctie.png'
import matrixIcon from './assets/icon-contractwijziging-matrixcontrole.png'
import mileageIcon from './assets/icon-update-kilometerstanden.png'
import guidesIcon from './assets/icon-handleidingen.png'
import './App.css'

const tools = [
  {
    title: 'RDW Datacheck',
    description: 'Raadpleeg voertuiggegevens aan de hand van een kenteken.',
    icon: rdwIcon,
    url: 'https://traxallnetherlands.github.io/rdw-datacheck/',
  },
  {
    title: 'Vloot Analyse Intern',
    description: 'Analyseer wagenparkgegevens en bekijk de belangrijkste inzichten.',
    icon: fleetIcon,
    url: 'https://traxallnetherlands.github.io/vloot-analyse-intern/',
  },
  {
    title: 'Factuurcontrole',
    description: 'Controleer facturen en breng afwijkingen in beeld.',
    icon: invoiceIcon,
    url: 'https://traxallnetherlands.github.io/factuurcontrole/',
  },
  {
    title: 'Kostenrapportage',
    description: 'Maak rapportages van wagenparkkosten.',
    icon: costsIcon,
    url: 'https://traxallnetherlands.github.io/kostenrapportagev0.1/',
  },
  {
    title: 'Inhoudingen',
    description: 'Verwerk gegevens voor inhoudingen en exporteer resultaten.',
    icon: deductionsIcon,
    url: 'https://traxallnetherlands.github.io/inhoudingen/',
  },
  {
    title: 'Mutatierapportage',
    description: 'Bekijk en verwerk mutaties in het wagenpark.',
    icon: changesIcon,
    url: 'https://traxallnetherlands.github.io/mutatierapportage/',
  },
  {
    title: 'Aantallen voor facturen',
    description: 'Verwerk aantallen voor facturatie.',
    icon: countsIcon,
    url: 'https://traxallnetherlands.github.io/aantallenvoorfacturen/',
  },
  {
    title: 'BTW-correctie',
    description: 'Bereken en controleer btw-correcties.',
    icon: vatIcon,
    url: 'https://traxallnetherlands.github.io/btw-correctie/',
  },
  {
    title: 'Contractwijziging Matrixcontrole',
    description: 'Vergelijk contractwijzigingen met de matrix.',
    icon: matrixIcon,
    url: 'https://traxallnetherlands.github.io/contractwijziging-matrixcontrole/',
  },
  {
    title: 'Update kilometerstanden',
    description: 'Controleer kilometerstanden en bijbehorende fleet-data.',
    icon: mileageIcon,
    url: 'https://traxallnetherlands.github.io/update-kilometerstanden/',
  },
  {
    title: 'Handleidingen',
    description: 'Bekijk uitleg en handleidingen voor de TraXall-tools.',
    icon: guidesIcon,
    url: 'https://traxallnetherlands.github.io/handleidingen/',
    newTab: true,
  },
]

function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <img className="brand-logo" src={logo} alt="TraXall Tools" />
      </header>

      <main>
        <section className="tools-section" aria-label="TraXall-tools">
          <div className="tool-grid">
            {tools.map((tool) => (
              <a
                className="tool-card"
                key={tool.title}
                href={tool.url}
                target={tool.newTab ? '_blank' : undefined}
                rel={tool.newTab ? 'noopener noreferrer' : undefined}
              >
                <img className="tool-icon" src={tool.icon} alt="" />
                <div className="card-copy">
                  <h2>{tool.title}</h2>
                  <p>{tool.description}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
