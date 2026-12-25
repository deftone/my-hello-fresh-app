import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../daten/db'
import { BEREICHE, type Bereich } from '../daten/rezept'
import { gruppiere, istFest, setzeFastLeer, speichereVorrat, type Vorratsartikel } from '../daten/vorrat'
import { Dialog } from './Dialog'
import { Textfeld } from './Textfeld'

export function VorratBereich() {
  const vorrat = useLiveQuery(() => db.vorrat.toArray())
  const [offen, setOffen] = useState<Vorratsartikel | 'neu'>()
  const [fehler, setFehler] = useState(false)

  if (!vorrat) return null
  return (
    <>
      <p>Hier steht, was immer im Haus sein soll. Tippe auf „Auffüllen“, dann steht der Artikel auf der nächsten Einkaufsliste.</p>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
      {vorrat.length === 0 && <p className="bald">Hier steht noch nichts. Lege an, was immer im Haus sein soll.</p>}
      {gruppiere(vorrat).map(({ gruppe, artikel }) => (
        <section key={gruppe}>
          <h2>{gruppe}</h2>
          {artikel.map((v) => (
            <div key={v.id} className="zeile vorrat">
              {istFest(v)
                ? <span className="name">{v.name}</span>
                : <button type="button" className="name" aria-label={`${v.name} bearbeiten`} onClick={() => setOffen(v)}>{v.name}</button>}
              <span className="chips">
                <button
                  type="button" aria-label={`${v.name} auffüllen`} aria-pressed={v.einkauf === 'offen'}
                  onClick={() => void setzeFastLeer(v.id, v.einkauf !== 'offen').then(() => setFehler(false), () => setFehler(true))}
                >
                  Auffüllen
                </button>
              </span>
            </div>
          ))}
        </section>
      ))}
      <div className="knopfzeile unten"><button type="button" onClick={() => setOffen('neu')}>Neuer Artikel</button></div>
      {offen && <ArtikelDialog artikel={offen === 'neu' ? undefined : offen} onSchliessen={() => setOffen(undefined)} />}
    </>
  )
}

function ArtikelDialog({ artikel, onSchliessen }: { artikel?: Vorratsartikel; onSchliessen: () => void }) {
  const [name, setName] = useState(artikel?.name ?? '')
  const [bereich, setBereich] = useState<Bereich>(artikel?.bereich ?? 'Trockenwaren')
  const [fehler, setFehler] = useState(false)
  const erledige = (arbeit: PromiseLike<void>) => void arbeit.then(onSchliessen, () => setFehler(true))

  function speichere(e: FormEvent) {
    e.preventDefault()
    if (name.trim()) erledige(speichereVorrat({ name: name.trim(), bereich }, artikel?.id))
  }
  return (
    <Dialog titel={artikel ? 'Artikel bearbeiten' : 'Neuer Artikel'} onSchliessen={onSchliessen}>
      <form onSubmit={speichere}>
        <Textfeld name="Name" wert={name} onAendern={setName} />
        <label className="feld">
          Bereich im Laden
          <select value={bereich} onChange={(e) => setBereich(e.target.value as Bereich)}>
            {BEREICHE.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
        <div className="stapel">
          <button type="submit" disabled={!name.trim()}>Speichern</button>
          {artikel && <button type="button" className="zweit" onClick={() => erledige(db.vorrat.delete(artikel.id))}>Löschen</button>}
          <button type="button" className="zweit" onClick={onSchliessen}>Abbrechen</button>
        </div>
      </form>
    </Dialog>
  )
}
