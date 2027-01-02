import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../daten/db'
import { ergaenzeEintrag } from '../daten/einkauf'
import { heute } from '../daten/kalender'
import { bisText, dringlichkeit, findeNamen, friereEin, kuehlmenge, taueAuf, type Kuehlgut } from '../daten/kuehlschrank'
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

/** Kühlschrank oder, mit `tk`, TK-Schrank. */
export function KuehlschrankBereich({ tk }: { tk: boolean }) {
  const daten = useLiveQuery(async () => ({
    inhalt: await db.kuehlschrank.orderBy('bis').toArray(),
    vorrat: await db.vorrat.toArray(),
    gelernt: await db.haltbarkeiten.toArray(),
  }))
  const [text, setText] = useState('')
  const [frage, setFrage] = useState<Frage>()
  const [meldung, setMeldung] = useState('')
  /** Der Stand vor der letzten Änderung, für „Rückgängig“. */
  const [vorher, setVorher] = useState<Kuehlgut>()
  const sprache = useSpracherkennung(bearbeite)

  if (!daten) return null
  const { inhalt: alles, vorrat, gelernt } = daten
  const inhalt = alles.filter((gut) => (gut.gefroren ?? false) === tk)
  const aktuell = heute()

  function sage(neu: string, alterStand?: Kuehlgut) {
    setMeldung(neu)
    setVorher(alterStand)
  }
  function erledige(arbeit: PromiseLike<unknown>, danach: string, alterStand?: Kuehlgut) {
    setFrage(undefined)
    arbeit.then(() => sage(danach, alterStand), () => sage('Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.'))
  }
  const entferne = (gut: Kuehlgut) => erledige(db.kuehlschrank.delete(gut.id), `Verbraucht: ${gut.name}`, gut)
  const lagereUm = (gut: Kuehlgut) => tk
    ? erledige(db.kuehlschrank.put(taueAuf(gut, aktuell)), `${gut.name} liegt jetzt im Kühlschrank, bis morgen aufbrauchen.`, gut)
    : erledige(db.kuehlschrank.put(friereEin(gut, aktuell)), `Eingefroren: ${gut.name}`, gut)

  /** Speichert noch nichts, sondern zeigt immer erst eine Rückfrage. */
  function bearbeite(satz: string) {
    sage('')
    setText(satz)
    const s = verstehe(satz, aktuell)
    if (!s) return sage('Das habe ich nicht verstanden. Sag zum Beispiel „Tomatensoße in den Kühlschrank“.')
    if (s.art === 'rein') return setFrage({ art: 'eintrag', vorschlag: { ...s, gefroren: s.gefroren ?? tk } })
    const artikel = findeNamen(s.name, vorrat)
    const treffer = findeNamen(s.name, alles)
    if (s.art === 'weg' && treffer.length > 0) return setFrage({ art: 'weg', treffer })
    if (s.art === 'weg' && artikel.length === 0) return sage(`${s.name} finde ich weder im Kühlschrank noch im TK-Schrank.`)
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
        <p>„Tomatensoße in den Kühlschrank“, „Brot in den TK-Schrank“, „Chili eingefroren“, „Reste Chili, zwei Portionen“, „500 Gramm Tofu bis Samstag“, „Müsli ist fast leer“, „Tomatensoße ist weg“</p>
      </details>
      {(sprache.meldung || meldung) && (
        <p className="rueckmeldung" role="status">
          {sprache.meldung || meldung}
          {vorher && (
            <button type="button" className="zweit" onClick={() => erledige(db.kuehlschrank.put(vorher), `Wieder wie vorher: ${vorher.name}`)}>Rückgängig</button>
          )}
        </p>
      )}

      {inhalt.length === 0 && <p className="bald">Hier steht noch nichts. Sag oder tippe, was im {tk ? 'TK-Schrank' : 'Kühlschrank'} liegt.</p>}
      <ul className="kuehlliste">
        {inhalt.map((gut) => {
          return (
            <li key={gut.id} className={dringlichkeit(gut.bis, aktuell, gut.gefroren)}>
              <button
                type="button" className="name" aria-label={`${gut.name} bearbeiten`}
                onClick={() => setFrage({ art: 'eintrag', vorschlag: gut })}
              >
                <KuehlgutText gut={gut} heute={aktuell} />
              </button>
              <div className="taten">
                <button type="button" className="zweit" aria-label={`${gut.name} verbraucht`} onClick={() => entferne(gut)}>Verbraucht</button>
                {/* Abgelaufenes wird durch Einfrieren nicht wieder gut. */}
                {(tk || gut.bis >= aktuell) && (
                  <button type="button" className="zweit" aria-label={`${gut.name} ${tk ? 'auftauen' : 'einfrieren'}`} onClick={() => lagereUm(gut)}>
                    {tk ? 'Auftauen' : 'Einfrieren'}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {inhalt.length > 0 && (
        <p className="klein">{tk
          ? 'Bei durchgehend −18 °C verdirbt nichts, nach etwa drei Monaten leidet nur der Geschmack. Aufgetautes bald essen und nicht wieder einfrieren.'
          : 'Alle Daten sind Richtwerte. Prüfe vor dem Essen immer Aussehen und Geruch. Heikles wie Hack, Fisch und Geflügel gehört nach Ablauf in den Müll, auch wenn es noch gut riecht.'}</p>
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
                {frage.treffer.length === 1 ? 'Ja, verbraucht' : [gut.name, kuehlmenge(gut), gut.gefroren && 'TK-Schrank', bisText(gut.bis, aktuell, gut.gefroren)].filter(Boolean).join(', ')}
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
