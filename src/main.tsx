import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router'
import { App } from './App'
import { ladeGrundstock } from './daten/grundstock'
import { ladeStandardvorrat } from './daten/vorrat'
import { fordereDauerhaftenSpeicherAn } from './daten/speicher'
import './stil.css'

void fordereDauerhaftenSpeicherAn().catch(() => undefined)
void ladeGrundstock().catch((fehler: unknown) => console.error('Startrezepte nicht angelegt', fehler))
void ladeStandardvorrat().catch((fehler: unknown) => console.error('Standardvorrat nicht angelegt', fehler))

// Adressen mit #, weil GitHub Pages Unterseiten sonst nicht findet.
// Diese Bauart des Routers kann das Verlassen einer Seite mit ungespeicherten Eingaben aufhalten.
const router = createHashRouter([{ path: '*', element: <App /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
