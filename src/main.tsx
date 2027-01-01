import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router'
import { App } from './App'
import { Fehlerseite } from './komponenten/DatenbankHinweis'
import { beobachte, ruheImHintergrund } from './daten/waechter'
import { ladeGrundstock } from './daten/grundstock'
import { gleicheVorratAb } from './daten/vorrat'
import { pflegeVerlauf } from './daten/verlauf'
import { fordereDauerhaftenSpeicherAn } from './daten/speicher'
import { sichereAutomatisch } from './daten/automatik'
import { ladeAussehen, zeigeAussehen } from './daten/aussehen'
import './stil.css'
import './konsole.css'

zeigeAussehen(ladeAussehen())
beobachte()
ruheImHintergrund()
pflegeVerlauf()
sichereAutomatisch()
void fordereDauerhaftenSpeicherAn().catch(() => undefined)
void ladeGrundstock().catch((fehler: unknown) => console.error('Startrezepte nicht angelegt', fehler))
void gleicheVorratAb().catch((fehler: unknown) => console.error('Vorratsregal nicht abgeglichen', fehler))

// Adressen mit #, weil GitHub Pages Unterseiten sonst nicht findet.
// Diese Bauart des Routers kann das Verlassen einer Seite mit ungespeicherten Eingaben aufhalten.
const router = createHashRouter([{ path: '*', element: <App />, errorElement: <Fehlerseite /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
