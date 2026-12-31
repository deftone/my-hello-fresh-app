import { useState } from 'react'
import { SICHERUNG_FERTIG, sichereAlsDatei } from '../daten/datei'
import type { Einstellungen } from '../daten/db'
import { erinnereSpaeter, sollErinnern } from '../daten/sicherung'

/** Erinnert auf der Startseite an die Sicherung und erstellt sie auf Knopfdruck. */
export function SicherungHinweis({ einstellungen }: { einstellungen: Einstellungen }) {
  const [stand, setStand] = useState<'bereit' | 'laeuft' | 'fertig' | 'fehler'>('bereit')

  async function sichere() {
    setStand('laeuft')
    try {
      await sichereAlsDatei()
      setStand('fertig')
    } catch {
      setStand('fehler')
    }
  }

  // Nach dem Sichern ist nichts mehr fällig. Die Meldung soll trotzdem stehen bleiben.
  if (stand === 'fertig') return <p role="status">{SICHERUNG_FERTIG}</p>
  if (!sollErinnern(einstellungen)) return null
  return (
    <section className="kasten">
      <h2>Zeit für eine Sicherung</h2>
      <p>Deine Rezepte liegen nur auf diesem Handy. Mit einer Sicherung gehen sie nicht verloren.</p>
      <div className="knopfzeile">
        <button type="button" disabled={stand === 'laeuft'} onClick={() => void sichere()}>Jetzt sichern</button>
        <button type="button" className="zweit" disabled={stand === 'laeuft'} onClick={() => void erinnereSpaeter(7)}>In einer Woche</button>
      </div>
      {stand === 'fehler' && <p role="alert">Die Sicherung konnte nicht erstellt werden. Bitte versuche es noch einmal.</p>}
    </section>
  )
}
