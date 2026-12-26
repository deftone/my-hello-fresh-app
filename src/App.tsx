import { Link, Navigate, NavLink, Route, Routes, ScrollRestoration } from 'react-router'
import { Symbol, type SymbolName } from './komponenten/Symbol'
import { DatenbankHinweis } from './komponenten/DatenbankHinweis'
import { UpdateHinweis } from './komponenten/UpdateHinweis'
import { EinstellungenSeite } from './seiten/EinstellungenSeite'
import { EinkaufSeite } from './seiten/EinkaufSeite'
import { VorliebenSeite } from './seiten/VorliebenSeite'
import { KuehlschrankSeite } from './seiten/KuehlschrankSeite'
import { RezeptBearbeitenSeite } from './seiten/RezeptBearbeitenSeite'
import { RezeptImportSeite } from './seiten/RezeptImportSeite'
import { RezepteSeite } from './seiten/RezepteSeite'
import { RezeptSeite } from './seiten/RezeptSeite'
import { StartSeite } from './seiten/StartSeite'
import { GerichtWaehlenSeite } from './seiten/GerichtWaehlenSeite'
import { WocheSeite } from './seiten/WocheSeite'
import { ZuordnungenSeite } from './seiten/ZuordnungenSeite'

const BEREICHE: { pfad: string; name: string; symbol: SymbolName }[] = [
  { pfad: '/', name: 'Start', symbol: 'start' },
  { pfad: '/rezepte', name: 'Rezepte', symbol: 'rezepte' },
  { pfad: '/woche', name: 'Woche', symbol: 'woche' },
  { pfad: '/einkauf', name: 'Einkauf', symbol: 'einkauf' },
  { pfad: '/kuehlschrank', name: 'Vorrat', symbol: 'kuehlschrank' },
]

export function App() {
  return (
    <>
      <header className="kopf">
        <span className="marke">My Hello Fresh App</span>
        <Link to="/einstellungen" className="symbolknopf" aria-label="Einstellungen">
          <Symbol name="einstellungen" />
        </Link>
      </header>

      <main>
        <DatenbankHinweis />
        <Routes>
          <Route path="/" element={<StartSeite />} />
          <Route path="/rezepte" element={<RezepteSeite />} />
          <Route path="/rezepte/neu" element={<RezeptBearbeitenSeite />} />
          <Route path="/rezepte/import" element={<RezeptImportSeite />} />
          <Route path="/rezepte/:id" element={<RezeptSeite />} />
          <Route path="/rezepte/:id/bearbeiten" element={<RezeptBearbeitenSeite />} />
          <Route path="/woche" element={<WocheSeite />} />
          <Route path="/woche/:tag/waehlen" element={<GerichtWaehlenSeite />} />
          <Route path="/einkauf" element={<EinkaufSeite />} />
          <Route path="/einkauf/vorlieben" element={<VorliebenSeite />} />
          <Route path="/einkauf/gleichwertig" element={<ZuordnungenSeite />} />
          <Route path="/kuehlschrank" element={<KuehlschrankSeite />} />
          <Route path="/einstellungen" element={<EinstellungenSeite />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <ScrollRestoration />
      <UpdateHinweis />
      <nav className="leiste" aria-label="Hauptbereiche">
        {BEREICHE.map((b) => (
          <NavLink key={b.pfad} to={b.pfad} end={b.pfad === '/'}>
            <Symbol name={b.symbol} />
            <span>{b.name}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}
