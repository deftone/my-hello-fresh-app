import { useEffect, useState } from 'react'
import { useRouteError } from 'react-router'
import { beschreibe, pruefeDatenbank } from '../daten/waechter'

const ABSTAND_MS = 10_000

/** Prüft regelmäßig, ob die Datenbank antwortet. Sonst blieben die Seiten ohne Erklärung leer. */
export function DatenbankHinweis() {
  const [grund, setGrund] = useState<string>()

  useEffect(() => {
    // Jede neue Runde macht ältere, noch wartende Antworten ungültig.
    let runde = 0
    let wecker: ReturnType<typeof setTimeout> | undefined
    async function pruefe() {
      const diese = ++runde
      clearTimeout(wecker)
      // Im Hintergrund bremst Android die App. Das wäre ein falscher Alarm.
      if (document.hidden) return
      const ergebnis = await pruefeDatenbank()
      if (diese !== runde || document.hidden) return
      setGrund(ergebnis)
      wecker = setTimeout(() => void pruefe(), ABSTAND_MS)
    }
    const beimWechsel = () => void pruefe()
    beimWechsel()
    document.addEventListener('visibilitychange', beimWechsel)
    return () => {
      runde++
      clearTimeout(wecker)
      document.removeEventListener('visibilitychange', beimWechsel)
    }
  }, [])

  return grund ? <Meldung grund={grund} /> : null
}

/** Ersetzt die englische Fehlerseite des Routers, wenn eine Seite gar nicht angezeigt werden kann. */
export function Fehlerseite() {
  return <main><Meldung grund={beschreibe(useRouteError())} /></main>
}

function Meldung({ grund }: { grund: string }) {
  return (
    <section className="kasten" role="alert">
      <h2>Die App kommt gerade nicht an deine Daten</h2>
      <p>Deshalb können Seiten leer aussehen. Das heißt nicht, dass etwas gelöscht ist. Meistens hilft es, neu zu laden.</p>
      <div className="knopfzeile"><button type="button" onClick={() => location.reload()}>Neu laden</button></div>
      <p>Hilft das nicht, schließe die App und alle Chrome-Tabs mit ihr ganz und öffne sie neu. Lösche nicht die Websitedaten, sonst sind deine Rezepte wirklich weg.</p>
      <p className="klein">Ursache: {grund}</p>
    </section>
  )
}
