import { Link, Navigate, NavLink, Route, Routes } from 'react-router'
import { Symbol, type SymbolName } from './komponenten/Symbol'
import { UpdateHinweis } from './komponenten/UpdateHinweis'
import { EinstellungenSeite } from './seiten/EinstellungenSeite'
import { Bald } from './seiten/Bald'
import { KuehlschrankSeite } from './seiten/KuehlschrankSeite'

const BEREICHE: { pfad: string; name: string; symbol: SymbolName }[] = [
  { pfad: '/', name: 'Start', symbol: 'start' },
  { pfad: '/rezepte', name: 'Rezepte', symbol: 'rezepte' },
  { pfad: '/woche', name: 'Woche', symbol: 'woche' },
  { pfad: '/einkauf', name: 'Einkauf', symbol: 'einkauf' },
  { pfad: '/kuehlschrank', name: 'Kühlschrank', symbol: 'kuehlschrank' },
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
        <Routes>
          <Route path="/" element={
            <Bald titel="Heute" text="Hier siehst du bald zuerst, was heute und morgen wegmuss, und passende Rezepte dazu." />
          } />
          <Route path="/rezepte" element={
            <Bald titel="Rezepte" text="Hier sammelst du bald deine Rezepte: vegane Basis, Varianten für die Kinder und eigene Fotos." />
          } />
          <Route path="/woche" element={
            <Bald titel="Wochenplan" text="Hier wählt ihr bald gemeinsam die Mittagessen für die Woche aus." />
          } />
          <Route path="/einkauf" element={
            <Bald titel="Einkaufsliste" text="Hier entsteht bald die Einkaufsliste aus deinem Wochenplan, sortiert nach Bereichen im Laden." />
          } />
          <Route path="/kuehlschrank" element={<KuehlschrankSeite />} />
          <Route path="/einstellungen" element={<EinstellungenSeite />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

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
