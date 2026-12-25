import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router'
import { App } from './App'
import { Fehlerseite } from './komponenten/DatenbankHinweis'
import { beobachte } from './daten/waechter'
import { ladeGrundstock } from './daten/grundstock'
import { ladeStandardvorrat } from './daten/vorrat'
import { fordereDauerhaftenSpeicherAn } from './daten/speicher'
import './stil.css'

beobachte()
void fordereDauerhaftenSpeicherAn().catch(() => undefined)
void ladeGrundstock().catch((fehler: unknown) => console.error('Startrezepte nicht angelegt', fehler))
void ladeStandardvorrat().catch((fehler: unknown) => console.error('Standardvorrat nicht angelegt', fehler))

// Adressen mit #, weil GitHub Pages Unterseiten sonst nicht findet.
// Diese Bauart des Routers kann das Verlassen einer Seite mit ungespeicherten Eingaben aufhalten.
const router = createHashRouter([{ path: '*', element: <App />, errorElement: <Fehlerseite /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
