import { useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { Fehlerliste } from '../komponenten/Dialog'
import { db } from '../daten/db'
import { ImportFehler, leseRezeptdatei } from '../daten/pruefung'
import type { RezeptInhalt } from '../daten/rezept'
import { ergaenzeRezepte, findeDoppelte } from '../daten/rezepte'

interface Kandidat { rezept: RezeptInhalt; doppelt: boolean; nehmen: boolean }

export function RezeptImportSeite() {
  const navigiere = useNavigate()
  const [text, setText] = useState('')
  const [fehler, setFehler] = useState<string[]>([])
  const [kandidaten, setKandidaten] = useState<Kandidat[]>()
  const [laeuft, setLaeuft] = useState(false)

  async function pruefe(inhalt: string) {
    setFehler([])
    try {
      const rezepte = leseRezeptdatei(inhalt)
      const doppelt = findeDoppelte(rezepte, (await db.rezepte.toArray()).map((r) => r.titel))
      setKandidaten(rezepte.map((rezept, i) => ({ rezept, doppelt: doppelt[i]!, nehmen: !doppelt[i] })))
    } catch (e) {
      setFehler(e instanceof ImportFehler ? e.meldungen : ['Die Rezepte konnten nicht gelesen werden.'])
    }
  }

  async function waehleDatei(e: ChangeEvent<HTMLInputElement>) {
    const datei = e.target.files?.[0]
    e.target.value = ''
    if (datei) await pruefe(await datei.text().catch(() => ''))
  }

  async function importiere(auswahl: RezeptInhalt[]) {
    setLaeuft(true)
    try {
      await ergaenzeRezepte(auswahl)
      navigiere('/rezepte', { replace: true })
    } catch {
      setFehler(['Die Rezepte konnten nicht gespeichert werden. Es wurde nichts importiert.'])
      setLaeuft(false)
    }
  }

  if (kandidaten) {
    const auswahl = kandidaten.filter((k) => k.nehmen).map((k) => k.rezept)
    return (
      <>
        <h1>Rezepte importieren</h1>
        <p>Vorhandene Rezepte bleiben unverändert.</p>
        {kandidaten.map((k, i) => (
          <label key={i} className="auswahl">
            <input
              type="checkbox" checked={k.nehmen}
              onChange={(e) => setKandidaten(kandidaten.map((x, j) => (j === i ? { ...x, nehmen: e.target.checked } : x)))}
            />
            <span>
              {k.rezept.titel}
              {k.doppelt && <small>Diesen Titel gibt es schon. Trotzdem zusätzlich anlegen?</small>}
            </span>
          </label>
        ))}
        <Fehlerliste meldungen={fehler} />
        <div className="knopfzeile unten">
          <button type="button" disabled={auswahl.length === 0 || laeuft} onClick={() => void importiere(auswahl)}>
            {auswahl.length === 1 ? '1 Rezept importieren' : `${auswahl.length} Rezepte importieren`}
          </button>
          <button type="button" className="zweit" onClick={() => { setKandidaten(undefined); setFehler([]) }}>Zurück</button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1>Rezepte importieren</h1>
      <p>
        Lass ein fotografiertes Rezept im Claude-Chat umwandeln und füge die Antwort hier ein. Die{' '}
        <a href="https://github.com/deftone/my-hello-fresh-app/blob/main/REZEPTFORMAT.md" target="_blank" rel="noreferrer">
          Anweisung für den Chat
        </a>{' '}
        kannst du dort kopieren.
      </p>
      <label className="feld">Antwort aus dem Chat
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <Fehlerliste meldungen={fehler} />
      <div className="knopfzeile">
        <button type="button" disabled={!text.trim()} onClick={() => void pruefe(text)}>Prüfen</button>
        <label className="knopf zweit">
          Datei auswählen
          <input type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => void waehleDatei(e)} />
        </label>
      </div>
    </>
  )
}
