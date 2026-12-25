import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../daten/db'
import { ergaenzeEintrag } from '../daten/einkauf'
import { heute } from '../daten/kalender'
import { bisText, dringlichkeit, findeNamen, kuehlmenge, type Kuehlgut } from '../daten/kuehlschrank'
import { verstehe } from '../daten/sprache'
import { setzeFastLeer, type Vorratsartikel } from '../daten/vorrat'
import { Dialog } from './Dialog'
import { KuehlgutDialog, type KuehlgutVorschlag } from './KuehlgutDialog'
import { KuehlgutText } from './KuehlgutText'
import { Symbol } from './Symbol'
import { useSpracherkennung } from './useSpracherkennung'

type Frage =
  | { art: 'eintrag'; vorschlag: KuehlgutVorschlag }
  | { art: 'weg'; treffer: Kuehlgut[] }
  | { art: 'fastLeer'; name: string; artikel: Vorratsartikel[] }

export function KuehlschrankBereich() {
  const daten = useLiveQuery(async () => ({
    inhalt: await db.kuehlschrank.orderBy('bis').toArray(),
    vorrat: await db.vorrat.toArray(),
    gelernt: await db.haltbarkeiten.toArray(),
  }))
  const [text, setText] = useState('')
  const [frage, setFrage] = useState<Frage>()
  const [meldung, setMeldung] = useState('')
  const [entfernt, setEntfernt] = useState<Kuehlgut>()
  const sprache = useSpracherkennung(bearbeite)

  if (!daten) return null
  const { inhalt, vorrat, gelernt } = daten
  const aktuell = heute()

  function sage(neu: string, weg?: Kuehlgut) {
    setMeldung(neu)
    setEntfernt(weg)
  }
  function erledige(arbeit: PromiseLike<unknown>, danach: string, weg?: Kuehlgut) {
    setFrage(undefined)
    arbeit.then(() => sage(danach, weg), () => sage('Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.'))
  }
  const entferne = (gut: Kuehlgut) => erledige(db.kuehlschrank.delete(gut.id), `Verbraucht: ${gut.name}`, gut)

  /** Speichert noch nichts, sondern zeigt immer erst eine Rückfrage. */
  function bearbeite(satz: string) {
    sage('')
    setText(satz)
    const s = verstehe(satz, aktuell)
    if (!s) return sage('Das habe ich nicht verstanden. Sag zum Beispiel „Tomatensoße in den Kühlschrank“.')
    if (s.art === 'rein') return setFrage({ art: 'eintrag', vorschlag: s })
    const artikel = findeNamen(s.name, vorrat)
    const treffer = findeNamen(s.name, inhalt)
    if (s.art === 'weg' && treffer.length > 0) return setFrage({ art: 'weg', treffer })
    if (s.art === 'weg' && artikel.length === 0) return sage(`${s.name} finde ich nicht im Kühlschrank.`)
    setFrage({ art: 'fastLeer', name: artikel.length === 1 ? artikel[0]!.name : s.name, artikel })
  }

  function sende(e: FormEvent) {
    e.preventDefault()
    if (text.trim()) bearbeite(text)
  }
  function schliesse() {
    setFrage(undefined)
    setText('')
  }

  return (
    <>
      <form className="ansage" onSubmit={sende}>
        <h2>Neuen Eintrag hinzufügen</h2>
        {sprache.moeglich && (
          <button type="button" className="sprechen" aria-pressed={sprache.hoert} onClick={sprache.hoere}>
            <Symbol name="mikrofon" /> {sprache.hoert ? 'Ich höre zu …' : 'Sprechen'}
          </button>
        )}
        <div className="mitMikro">
          <input
            type="text" aria-label="Was ist passiert?" placeholder="Oder tippen: Reste Chili, zwei Portionen"
            value={text} onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="zweit" disabled={!text.trim()}>Weiter</button>
        </div>
      </form>
      <details className="klein beispiele">
        <summary>Was kann ich sagen?</summary>
        <p>„Tomatensoße in den Kühlschrank“, „Reste Chili, zwei Portionen“, „500 Gramm Tofu bis Samstag“, „Müsli ist fast leer“, „Tomatensoße ist weg“</p>
      </details>
      {(sprache.meldung || meldung) && (
        <p className="rueckmeldung" role="status">
          {sprache.meldung || meldung}
          {entfernt && (
            <button type="button" className="zweit" onClick={() => erledige(db.kuehlschrank.put(entfernt), `Wieder da: ${entfernt.name}`)}>Rückgängig</button>
          )}
        </p>
      )}

      {inhalt.length === 0 && <p className="bald">Hier steht noch nichts. Sag oder tippe, was im Kühlschrank liegt.</p>}
      <ul className="kuehlliste">
        {inhalt.map((gut) => {
          return (
            <li key={gut.id} className={dringlichkeit(gut.bis, aktuell)}>
              <button
                type="button" className="name" aria-label={`${gut.name} bearbeiten`}
                onClick={() => setFrage({ art: 'eintrag', vorschlag: gut })}
              >
                <KuehlgutText gut={gut} heute={aktuell} />
              </button>
              <button type="button" className="zweit" aria-label={`${gut.name} verbraucht`} onClick={() => entferne(gut)}>Verbraucht</button>
            </li>
          )
        })}
      </ul>
      {inhalt.length > 0 && (
        <p className="klein">Alle Daten sind Richtwerte. Prüfe vor dem Essen immer Aussehen und Geruch. Heikles wie Hack, Fisch und Geflügel gehört nach Ablauf in den Müll, auch wenn es noch gut riecht.</p>
      )}

      {frage?.art === 'eintrag' && (
        <KuehlgutDialog
          vorschlag={frage.vorschlag} gelernt={gelernt} onSchliessen={schliesse}
          onGespeichert={(name) => { schliesse(); sage(`Gespeichert: ${name}`) }}
        />
      )}
      {frage?.art === 'weg' && (
        <Dialog titel={frage.treffer.length === 1 ? `${frage.treffer[0]!.name} verbraucht?` : 'Was ist verbraucht?'} onSchliessen={schliesse}>
          <div className="stapel">
            {frage.treffer.map((gut) => (
              <button key={gut.id} type="button" onClick={() => { setText(''); entferne(gut) }}>
                {frage.treffer.length === 1 ? 'Ja, verbraucht' : [gut.name, kuehlmenge(gut), bisText(gut.bis, aktuell)].filter(Boolean).join(', ')}
              </button>
            ))}
            <button type="button" className="zweit" onClick={schliesse}>Abbrechen</button>
          </div>
        </Dialog>
      )}
      {frage?.art === 'fastLeer' && (
        <Dialog titel={frage.artikel.length > 1 ? 'Was soll auf die Einkaufsliste?' : `${frage.name} auf die Einkaufsliste?`} onSchliessen={schliesse}>
          {frage.artikel.length === 0 && <p>{frage.name} steht nicht in deinem Vorratsregal. Ich setze es als eigenen Eintrag auf die Liste.</p>}
          <div className="stapel">
            {frage.artikel.length === 0 && (
              <button type="button" onClick={() => { setText(''); erledige(ergaenzeEintrag(frage.name), `Auf der Einkaufsliste: ${frage.name}`) }}>Ja, passt</button>
            )}
            {frage.artikel.map((v) => (
              <button key={v.id} type="button" onClick={() => { setText(''); erledige(setzeFastLeer(v.id, true), `Auf der Einkaufsliste: ${v.name}`) }}>
                {frage.artikel.length === 1 ? 'Ja, passt' : v.name}
              </button>
            ))}
            <button type="button" className="zweit" onClick={schliesse}>Abbrechen</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
