import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import type { Tag } from '../daten/kalender'
import { erstelleZettel, ladeZettelstand } from '../daten/zettel'

/** Der Knopf im Wochenplan. Erst er bringt die Zutaten der Woche auf den Einkaufszettel. */
export function ZettelBereich({ woche, heute }: { woche: Tag; heute: Tag }) {
  const zettel = useLiveQuery(() => ladeZettelstand(woche, heute), [woche, heute])
  const [arbeitet, setArbeitet] = useState(false)
  const [fehler, setFehler] = useState(false)
  if (!zettel) return null
  const { geplant, stand } = zettel

  async function erstelle() {
    setArbeitet(true)
    try {
      await erstelleZettel(woche, heute)
      setFehler(false)
    } catch {
      setFehler(true)
    } finally {
      setArbeitet(false)
    }
  }

  return (
    <section className="zettel" aria-label="Einkaufszettel">
      <button
        type="button" className={stand === 'aktuell' ? 'zweit' : undefined}
        disabled={arbeitet || (geplant === 0 && stand !== 'veraltet')} onClick={() => void erstelle()}
      >
        {stand === 'fehlt' ? 'Einkaufszettel erstellen' : 'Einkaufszettel aktualisieren'}
      </button>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
      <p className="klein" role="status">
        {stand === 'veraltet' ? <strong>Der Plan hat sich geändert, der Einkaufszettel noch nicht. </strong>
          : geplant === 0 ? 'Für diese Woche ist ab heute nichts geplant. '
          : stand === 'aktuell' ? 'Diese Woche steht auf dem Einkaufszettel. '
          : 'Danach stehen die Zutaten ab heute auf dem Einkaufszettel. '}
        {stand !== 'fehlt' && <Link to="/einkauf">Zum Einkaufszettel</Link>}
      </p>
    </section>
  )
}
