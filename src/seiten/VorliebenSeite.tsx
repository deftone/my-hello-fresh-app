import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Textfeld } from '../komponenten/Textfeld'
import { db } from '../daten/db'
import { speichereVorliebe } from '../daten/einkauf'

export function VorliebenSeite() {
  const vorlieben = useLiveQuery(() => db.vorlieben.toArray())
  const [von, setVon] = useState('')
  const [zu, setZu] = useState('')
  const [fehler, setFehler] = useState(false)

  function erledige(arbeit: PromiseLike<void>, danach?: () => void) {
    arbeit.then(() => { setFehler(false); danach?.() }, () => setFehler(true))
  }
  function speichere(e: FormEvent) {
    e.preventDefault()
    erledige(speichereVorliebe(von, zu), () => { setVon(''); setZu('') })
  }

  return (
    <>
      <h1>Vorlieben</h1>
      <p>Auf der Einkaufsliste steht dann immer deine Wahl. Die Rezepte selbst bleiben unverändert.</p>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
      {vorlieben?.map((v) => (
        <div key={v.id} className="zeile">
          <span>{v.von} wird zu <strong>{v.zu}</strong></span>
          <button type="button" className="zweit" aria-label={`Vorliebe für ${v.von} löschen`} onClick={() => erledige(db.vorlieben.delete(v.id))}>Löschen</button>
        </div>
      ))}
      <form onSubmit={speichere}>
        <h2>Neue Vorliebe</h2>
        <Textfeld name="Im Rezept steht, z. B. Nudeln" wert={von} onAendern={setVon} />
        <Textfeld name="Ich kaufe, z. B. Vollkornnudeln" wert={zu} onAendern={setZu} />
        <div className="knopfzeile">
          <button type="submit" disabled={!von.trim() || !zu.trim()}>Speichern</button>
          <Link to="/einkauf" className="knopf zweit">Zur Einkaufsliste</Link>
        </div>
      </form>
    </>
  )
}
