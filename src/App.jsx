import logo from './assets/logo-traxall-tools.png'
import './App.css'

const Icon = ({ name, size = 24 }) => {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m7 16 4-5 4 3 5-7"/></>,
    invoice: <><path d="M6 2h9l3 3v17H6z"/><path d="M15 2v4h4M9 11h6M9 15h6M9 18h4"/></>,
    car: <><path d="M5 17h14l-1.5-6H6.5z"/><path d="m6.5 11 1.5-4h8l1.5 4M7 17v2M17 17v2"/><circle cx="8" cy="14" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r=".8" fill="currentColor" stroke="none"/></>,
    calculator: <><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h2M14 11h2M8 15h2M14 15h2M8 19h2M14 19h2"/></>,
    arrow: <><path d="M5 12h14M14 7l5 5-5 5"/></>,
    folder: <><path d="M3 7h7l2 2h9v10H3z"/></>,
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

const tools = [
  { title: 'RDW Datacheck', description: 'Raadpleeg voertuiggegevens aan de hand van een kenteken.', icon: 'car', color: 'blue', url: 'https://traxallnetherlands.github.io/rdw-datacheck/' },
  { title: 'Vloot Analyse Intern', description: 'Analyseer wagenparkgegevens en bekijk de belangrijkste inzichten.', icon: 'chart', color: 'orange', url: 'https://traxallnetherlands.github.io/vloot-analyse-intern/' },
  { title: 'Factuurcontrole', description: 'Controleer facturen en breng afwijkingen in beeld.', icon: 'invoice', color: 'orange', url: 'https://traxallnetherlands.github.io/factuurcontrole/' },
  { title: 'Kostenrapportage', description: 'Maak rapportages van wagenparkkosten.', icon: 'chart', color: 'blue', url: 'https://traxallnetherlands.github.io/kostenrapportagev0.1/' },
  { title: 'Inhoudingen', description: 'Verwerk gegevens voor inhoudingen en exporteer resultaten.', icon: 'calculator', color: 'orange', url: 'https://traxallnetherlands.github.io/inhoudingen/' },
  { title: 'Mutatierapportage', description: 'Bekijk en verwerk mutaties in het wagenpark.', icon: 'chart', color: 'blue', url: 'https://traxallnetherlands.github.io/mutatierapportage/' },
  { title: 'Aantallen voor facturen', description: 'Verwerk aantallen voor facturatie.', icon: 'calculator', color: 'orange', url: 'https://traxallnetherlands.github.io/aantallenvoorfacturen/' },
  { title: 'BTW-correctie', description: 'Bereken en controleer btw-correcties.', icon: 'calculator', color: 'blue', url: 'https://traxallnetherlands.github.io/btw-correctie/' },
  { title: 'Contractwijziging Matrixcontrole', description: 'Vergelijk contractwijzigingen met de matrix.', icon: 'grid', color: 'orange', url: 'https://traxallnetherlands.github.io/contractwijziging-matrixcontrole/' },
  { title: 'Update kilometerstanden', description: 'Controleer kilometerstanden en bijbehorende fleet-data.', icon: 'car', color: 'blue', url: 'https://traxallnetherlands.github.io/update-kilometerstanden/' },
  { title: 'Handleidingen', description: 'Bekijk uitleg en handleidingen voor de TraXall-tools.', icon: 'folder', color: 'orange', url: 'https://traxallnetherlands.github.io/handleidingen/', newTab: true },
]

function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src={logo} alt="TraXall Tools" />
        </div>
      </header>

      <main>
        <section className="tools-section" aria-label="TraXall-tools">
          <div className="tool-grid">
            {tools.map((tool) => (
              <a className={`tool-card ${tool.color}`} key={tool.title} href={tool.url} target={tool.newTab ? '_blank' : undefined} rel={tool.newTab ? 'noopener noreferrer' : undefined}>
                <div className="card-top">
                  <div className="tool-icon"><Icon name={tool.icon} size={27} /></div>
                </div>
                <h2>{tool.title}</h2>
                <p>{tool.description}</p>
                <span className="open-link">Openen <Icon name="arrow" size={18} /></span>
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
