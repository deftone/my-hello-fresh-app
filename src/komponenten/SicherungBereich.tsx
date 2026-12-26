import { useState, type ChangeEvent } from 'react'
import type { Einstellungen } from '../daten/db'
import { ImportFehler } from '../daten/pruefung'
import { erstelleSicherung, leseSicherung, merkeExport, stelleWiederHer, type Sicherung } from '../daten/sicherung'
import { Dialog, Fehlerliste } from './Dialog'

const datum = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
const anzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`

export function SicherungBereich({ einstellungen }: { einstellungen: Einstellungen }) {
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
    const adresse = URL.createObjectURL(new Blob([await erstelleSicherung()], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = adresse
    // sv-SE schreibt das Datum als 2026-12-24, so sortieren sich die Dateien richtig.
    link.download = `kochapp-sicherung-${new Date().toLocaleDateString('sv-SE')}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(adresse), 60_000)
    await merkeExport()
    setMeldung('Die Sicherung liegt in deinen Downloads. Kopiere sie am besten auch an einen Ort außerhalb des Handys.')
  }, 'Die Sicherung konnte nicht erstellt werden.')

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
      {meldung && <p role="status">{meldung}</p>}
      <Fehlerliste meldungen={fehler} />
      {neu && (
        <Dialog titel="Alle Daten ersetzen?" onSchliessen={() => setNeu(undefined)}>
          <p>
            Die Sicherung vom {datum(neu.erstelltAm)} enthält {anzahl(neu.rezepte.length, 'Rezept', 'Rezepte')},{' '}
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
