import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Textfeld } from '../komponenten/Textfeld'
import { db } from '../daten/db'
import { GLEICHWERTIG, speichereZuordnung } from '../daten/zutaten'

const NICHT_GESPEICHERT = 'Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.'

export function ZuordnungenSeite() {
  const zuordnungen = useLiveQuery(() => db.zuordnungen.toArray())
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [meldung, setMeldung] = useState('')

  async function speichere(e: FormEvent) {
    e.preventDefault()
    try {
      const grund = await speichereZuordnung(a, b)
      setMeldung(grund ?? '')
      if (grund) return
      setA('')
      setB('')
    } catch {
      setMeldung(NICHT_GESPEICHERT)
    }
  }

  return (
    <>
      <h1>Gleichwertige Zutaten</h1>
      <p>Hast du eine davon im Haus, zählt sie auch für Rezepte mit der anderen. Das gilt für Vorschläge und Einkaufsliste.</p>
      {zuordnungen?.map((z) => (
        <div key={z.id} className="zeile">
          <span>{z.a} = {z.b}</span>
          <button
            type="button" className="zweit" aria-label={`${z.a} = ${z.b} löschen`}
            onClick={() => void db.zuordnungen.delete(z.id).then(() => setMeldung(''), () => setMeldung(NICHT_GESPEICHERT))}
          >
            Löschen
          </button>
        </div>
      ))}
      <form onSubmit={(e) => void speichere(e)}>
        <h2>Neu festlegen</h2>
        <Textfeld name="Zutat, z. B. Schmand" wert={a} onAendern={setA} />
        <Textfeld name="Gleichwertig mit, z. B. Crème fraîche" wert={b} onAendern={setB} />
        {meldung && <p role="alert">{meldung}</p>}
        <div className="knopfzeile">
          <button type="submit" disabled={!a.trim() || !b.trim()}>Speichern</button>
          <Link to="/einkauf" className="knopf zweit">Zur Einkaufsliste</Link>
        </div>
      </form>
      <details className="beispiele">
        <summary>Das weiß die App schon</summary>
        {GLEICHWERTIG.map((g) => <p key={g} className="klein">{g.replaceAll(', ', ' = ')}</p>)}
      </details>
    </>
  )
}
