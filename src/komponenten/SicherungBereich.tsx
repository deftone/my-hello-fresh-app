import { useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Einstellungen } from '../daten/db'
import { SICHERUNG_FERTIG, sichereAlsDatei } from '../daten/datei'
import { aendereEinstellungen } from '../daten/einstellungen'
import { ladeZugang } from '../daten/github'
import { ImportFehler } from '../daten/pruefung'
import { ERINNERUNG_TAGE, erinnerungAlleTage, leseSicherung, stelleWiederHer, type Sicherung } from '../daten/sicherung'
import { Dialog, Fehlerliste } from './Dialog'
import { GithubBereich } from './GithubBereich'

const datum = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
const zeitpunkt = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })
const anzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`

export function SicherungBereich({ einstellungen }: { einstellungen: Einstellungen }) {
  const automatisch = useLiveQuery(async () => (await ladeZugang())?.letzteSicherung !== undefined)
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState<string[]>([])
  const [neu, setNeu] = useState<Sicherung>()
  const [laeuft, setLaeuft] = useState(false)

  async function fuehreAus(arbeit: () => Promise<void>, beiFehler: string) {
    setMeldung('')
    setFehler([])
    setLaeuft(true)
    try {
      await arbeit()
    } catch (e) {
      setFehler(e instanceof ImportFehler ? e.meldungen : [beiFehler])
    } finally {
      setLaeuft(false)
    }
  }

  const exportiere = () => fuehreAus(async () => {
    await sichereAlsDatei()
    setMeldung(SICHERUNG_FERTIG)
  }, 'Die Sicherung konnte nicht erstellt werden.')

  const aendereAbstand = (tage: number) => fuehreAus(
    () => aendereEinstellungen((alt) => ({ ...alt, sicherungAlleTage: tage })),
    'Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.')

  function waehleDatei(e: ChangeEvent<HTMLInputElement>) {
    const datei = e.target.files?.[0]
    e.target.value = ''
    if (datei) void fuehreAus(async () => setNeu(leseSicherung(await datei.text())), 'Die Datei konnte nicht gelesen werden.')
  }

  const ersetze = (s: Sicherung) => fuehreAus(async () => {
    setNeu(undefined)
    await stelleWiederHer(s)
    setMeldung('Alles ist wiederhergestellt.')
  }, 'Das Wiederherstellen hat nicht geklappt. Deine bisherigen Daten sind unverändert.')

  return (
    <>
      <h2>Sicherung</h2>
      <p>
        {einstellungen.letzterExport ? `Letzte Sicherung: ${datum(einstellungen.letzterExport)}.` : 'Noch keine Sicherung erstellt.'}{' '}
        Die Datei enthält alle Rezepte, Fotos, den Wochenplan, Einkaufsliste, Kühlschrank, Vorratsregal, gleichwertige Zutaten und Einstellungen.
      </p>
      <div className="knopfzeile">
        <button type="button" disabled={laeuft} onClick={() => void exportiere()}>Sicherung erstellen</button>
        <label className="knopf zweit">
          Wiederherstellen
          <input type="file" accept=".json,application/json" disabled={laeuft} onChange={waehleDatei} />
        </label>
      </div>
      <label className="feld">
        {automatisch ? 'Automatisch sichern' : 'An die Sicherung erinnern'}
        <select value={erinnerungAlleTage(einstellungen)} onChange={(e) => void aendereAbstand(Number(e.target.value))}>
          {ERINNERUNG_TAGE.map((tage) => <option key={tage} value={tage}>{automatisch ? 'alle' : 'nach'} {tage} {automatisch ? 'Tage' : 'Tagen'}</option>)}
        </select>
      </label>
      {meldung && <p role="status">{meldung}</p>}
      <Fehlerliste meldungen={fehler} />
      <GithubBereich onGeholt={(s) => { setMeldung(''); setFehler([]); setNeu(s) }} />
      {neu && (
        <Dialog titel="Alle Daten ersetzen?" onSchliessen={() => setNeu(undefined)}>
          <p>
            Die Sicherung vom {zeitpunkt(neu.erstelltAm)} enthält {anzahl(neu.rezepte.length, 'Rezept', 'Rezepte')},{' '}
            {anzahl(neu.fotos.length, 'Foto', 'Fotos')} und {anzahl(neu.gerichte.length, 'geplantes Mittagessen', 'geplante Mittagessen')}. Alles, was jetzt in der App steht, wird dadurch ersetzt.
          </p>
          <div className="knopfzeile">
            <button type="button" className="zweit" onClick={() => setNeu(undefined)}>Abbrechen</button>
            <button type="button" className="gefahr" onClick={() => void ersetze(neu)}>Ersetzen</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
