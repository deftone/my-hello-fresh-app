import { useState, type FormEvent } from 'react'
import { formatiereZahl } from '../daten/einstellungen'
import { ZUSTAENDE, ZUSTAND_TEXT, type Zustand } from '../daten/haltbarkeit'
import { heute, istTag, plusTage, tageZwischen, type Tag } from '../daten/kalender'
import {
  TK_TAGE, bisText, ermittleHaltbarkeit, kuehlmenge, speichereKuehlgut, type GelernteHaltbarkeit, type KuehlEinheit, type Kuehlgut,
} from '../daten/kuehlschrank'
import { leseZahl } from '../daten/mengen'
import { EINHEITEN } from '../daten/rezept'
import { Dialog } from './Dialog'
import { Textfeld } from './Textfeld'

/** Ein neuer Eintrag aus einem Satz oder, mit ID, ein vorhandener. */
export type KuehlgutVorschlag = Pick<Kuehlgut, 'name' | 'rest'> & Partial<Kuehlgut>

const SCHNELLWAHL: [string, number][] = [['1 Tag', 1], ['3 Tage', 3], ['1 Woche', 7], ['2 Wochen', 14]]

/** Fragt kurz nach, z. B. „Tomatensoße, bis Samstag, passt?“. Ein Tipp genügt, alles ist änderbar. */
export function KuehlgutDialog({ vorschlag, gelernt, onSchliessen, onGespeichert }: {
  vorschlag: KuehlgutVorschlag
  gelernt: GelernteHaltbarkeit[]
  onSchliessen: () => void
  onGespeichert: (name: string) => void
}) {
  const [name, setName] = useState(vorschlag.name)
  const [zustandWahl, setZustandWahl] = useState<Zustand | undefined>(vorschlag.zustand)
  const [seit, setSeit] = useState<Tag>(vorschlag.seit ?? heute())
  const [bisWahl, setBisWahl] = useState<Tag | undefined>(vorschlag.bis)
  const [menge, setMenge] = useState(vorschlag.menge === undefined ? '' : formatiereZahl(vorschlag.menge))
  const [einheit, setEinheit] = useState<KuehlEinheit>(vorschlag.einheit ?? (vorschlag.rest ? 'Portion' : ''))
  const [gefroren, setGefroren] = useState(vorschlag.gefroren ?? false)
  const [fehler, setFehler] = useState('')

  const gekuehlt = ermittleHaltbarkeit(name, zustandWahl, vorschlag.rest, gelernt)
  const h = gefroren ? { zustand: gekuehlt.zustand, tage: TK_TAGE, heikel: false } : gekuehlt
  const bis = bisWahl ?? (h.tage === undefined ? undefined : plusTage(seit, h.tage))
  const unbekannt = h.tage === undefined
  const zahl = leseZahl(menge)
  const titel = [vorschlag.rest ? `Reste ${name}` : name, zahl && kuehlmenge({ menge: zahl, einheit })].filter(Boolean).join(', ')

  async function speichere(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setFehler('Bitte gib einen Namen ein.')
    if (!bis) return setFehler('Bitte wähle, wie lange es hält.')
    if (zahl !== undefined && !(zahl > 0)) return setFehler('Die Menge verstehe ich nicht. Schreib zum Beispiel 2 oder 1,5.')
    const gut: Omit<Kuehlgut, 'id'> = { name: name.trim(), zustand: h.zustand, rest: vorschlag.rest, seit, bis }
    if (gefroren) gut.gefroren = true
    if (zahl !== undefined) Object.assign(gut, { menge: zahl, einheit })
    try {
      await speichereKuehlgut(gut, vorschlag.id, unbekannt ? Math.max(0, tageZwischen(seit, bis)) : undefined)
      onGespeichert(gut.name)
    } catch {
      setFehler('Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.')
    }
  }

  return (
    <Dialog
      titel={vorschlag.id ? `${vorschlag.name} ändern` : bis ? `${titel}, ${gefroren ? 'TK-Schrank, ' : ''}${bisText(bis, heute(), gefroren)}, passt?` : `Wie lange hält sich ${name}?`}
      onSchliessen={onSchliessen}
    >
      <form onSubmit={(e) => void speichere(e)}>
        {h.heikel && <p className="heikel"><strong>Heikles Lebensmittel.</strong> Das Datum ist bewusst knapp angesetzt. Im Zweifel wegwerfen.</p>}
        {unbekannt && !vorschlag.id && (
          <>
            <p>Das kenne ich noch nicht. Ich merke mir deine Antwort für das nächste Mal.</p>
            <div className="chips" role="group" aria-label="Haltbarkeit">
              {SCHNELLWAHL.map(([text, tage]) => (
                <button key={tage} type="button" aria-pressed={bis === plusTage(seit, tage)} onClick={() => setBisWahl(plusTage(seit, tage))}>{text}</button>
              ))}
            </div>
          </>
        )}
        {fehler && <p role="alert">{fehler}</p>}
        <div className="knopfzeile">
          <button type="submit" disabled={!bis}>Speichern</button>
          <button type="button" className="zweit" onClick={onSchliessen}>Abbrechen</button>
        </div>

        {!vorschlag.id && (
          <div className="chips abstand" role="group" aria-label="Wohin">
            {[false, true].map((tk) => (
              // Am anderen Ort gilt eine andere Haltbarkeit.
              <button key={String(tk)} type="button" aria-pressed={gefroren === tk} onClick={() => { if (gefroren !== tk) { setGefroren(tk); setBisWahl(undefined) } }}>
                {tk ? 'TK-Schrank' : 'Kühlschrank'}
              </button>
            ))}
          </div>
        )}
        <label className="feld">
          Verbrauchen bis
          <input type="date" value={bis ?? ''} onChange={(e) => setBisWahl(istTag(e.target.value) ? e.target.value : undefined)} />
        </label>
        <p className="klein">{gefroren ? 'Pauschal drei Monate. Gemüse, Obst und mageres Fleisch halten auch länger.' : 'Das ist ein Richtwert. Steht auf der Packung ein früheres Datum, nimm das.'}</p>
        <label className="feld">
          {gefroren ? 'Eingefroren am' : 'Im Kühlschrank seit'}
          <input
            type="date" required max={heute()} value={seit}
            onChange={(e) => { if (istTag(e.target.value)) setSeit(e.target.value) }}
          />
        </label>
        {!vorschlag.rest && (
          <div className="chips" role="group" aria-label="Zustand">
            {ZUSTAENDE.map((z) => (
              // Ein anderer Zustand hat ein anderes Datum, deshalb gilt dann wieder der Richtwert.
              <button key={z} type="button" aria-pressed={z === h.zustand} onClick={() => { setZustandWahl(z); setBisWahl(undefined) }}>{ZUSTAND_TEXT[z]}</button>
            ))}
          </div>
        )}
        <Textfeld name="Name" wert={name} onAendern={setName} />
        <div className="zweispaltig">
          <label className="feld">
            Menge, wenn bekannt
            <input type="text" inputMode="decimal" value={menge} onChange={(e) => setMenge(e.target.value)} />
          </label>
          <label className="feld">
            Einheit
            <select value={einheit} onChange={(e) => setEinheit(e.target.value as KuehlEinheit)}>
              {[...EINHEITEN, 'Portion'].map((x) => <option key={x} value={x}>{x || 'ohne'}</option>)}
            </select>
          </label>
        </div>
      </form>
    </Dialog>
  )
}
