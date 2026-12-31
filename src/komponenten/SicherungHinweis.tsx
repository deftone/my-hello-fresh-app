import { useState } from 'react'
import { SICHERUNG_FERTIG, sichereAlsDatei } from '../daten/datei'
import type { Einstellungen, GithubZugang } from '../daten/db'
import { erinnereSpaeter, sollErinnern } from '../daten/sicherung'

/** Erinnert auf der Startseite an die Sicherung und erstellt sie auf Knopfdruck. */
export function SicherungHinweis({ einstellungen, github }: { einstellungen: Einstellungen; github?: GithubZugang }) {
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
  // Dann sichert die App gerade von selbst. Erst wenn das nicht klappt, ist der Hinweis nötig.
  if (github?.letzteSicherung && !github.fehler) return null
  return (
    <section className="kasten">
      <h2>Zeit für eine Sicherung</h2>
      <p>Deine Rezepte liegen nur auf diesem Handy. Mit einer Sicherung gehen sie nicht verloren.</p>
      {github?.fehler && <p>Automatisch hat es nicht geklappt: {github.fehler}</p>}
      <div className="knopfzeile">
        <button type="button" disabled={stand === 'laeuft'} onClick={() => void sichere()}>Jetzt sichern</button>
        <button type="button" className="zweit" disabled={stand === 'laeuft'} onClick={() => void erinnereSpaeter(7)}>In einer Woche</button>
      </div>
      {stand === 'fehler' && <p role="alert">Die Sicherung konnte nicht erstellt werden. Bitte versuche es noch einmal.</p>}
    </section>
  )
}
