import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { App } from './App'
import { fordereDauerhaftenSpeicherAn } from './daten/speicher'
import './stil.css'

void fordereDauerhaftenSpeicherAn().catch(() => undefined)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Adressen mit #, weil GitHub Pages Unterseiten sonst nicht findet. */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
