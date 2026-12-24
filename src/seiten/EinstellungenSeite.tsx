import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  MAX_PORTIONEN, SCHRITT, aendereEinstellungen, begrenzePortionen, formatiereZahl, gesamtPortionen, ladeEinstellungen,
} from '../daten/einstellungen'
import { SicherungBereich } from '../komponenten/SicherungBereich'
import { fordereDauerhaftenSpeicherAn, type SpeicherStatus } from '../daten/speicher'

const SPEICHER_TEXT: Record<SpeicherStatus, string> = {
  'dauerhaft': 'Dauerhaft: Chrome löscht deine Daten nicht von selbst.',
  'nicht-dauerhaft':
    'Noch nicht dauerhaft: Bei sehr wenig freiem Platz könnte Chrome die Daten löschen. Das ändert sich meist, wenn die App installiert ist und du sie öfter benutzt.',
  'nicht-unterstuetzt': 'Dieser Browser kann keinen dauerhaften Speicher zusagen.',
}

export function EinstellungenSeite() {
  // useLiveQuery liest aus der Datenbank und zeichnet die Seite nach jeder Änderung neu.
  const e = useLiveQuery(() => ladeEinstellungen())
  const [speicher, setSpeicher] = useState<SpeicherStatus>()
  const [fehler, setFehler] = useState(false)

  useEffect(() => {
    fordereDauerhaftenSpeicherAn().then(setSpeicher, () => setSpeicher('nicht-unterstuetzt'))
  }, [])

  if (!e) return <h1>Einstellungen</h1>

  function speichere(aenderung: Parameters<typeof aendereEinstellungen>[0]) {
    aendereEinstellungen(aenderung).then(() => setFehler(false), () => setFehler(true))
  }

  return (
    <>
      <h1>Einstellungen</h1>

      <h2>Portionen pro Essen</h2>
      <Portionen
        name="Ich"
        wert={e.eigenePortionen}
        aendere={(um) => speichere((alt) => ({ ...alt, eigenePortionen: begrenzePortionen(alt.eigenePortionen + um) }))}
      />
      {e.kinder.map((kind, nr) => (
        <Portionen
          key={nr}
          name={kind.name}
          wert={kind.portionen}
          aendere={(um) =>
            speichere((alt) => ({
              ...alt,
              kinder: alt.kinder.map((k, i) => (i === nr ? { ...k, portionen: begrenzePortionen(k.portionen + um) } : k)),
            }))
          }
        />
      ))}
      <p className="summe">Zusammen {formatiereZahl(gesamtPortionen(e))} Portionen</p>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}

      <SicherungBereich einstellungen={e} />

      <h2>Speicher</h2>
      <p>{speicher ? SPEICHER_TEXT[speicher] : 'Wird geprüft …'}</p>
    </>
  )
}

function Portionen({ name, wert, aendere }: { name: string; wert: number; aendere: (um: number) => void }) {
  return (
    <div className="zeile">
      <span>{name}</span>
      <div className="zaehler">
        <button type="button" aria-label={`${name}: weniger`} disabled={wert <= 0} onClick={() => aendere(-SCHRITT)}>−</button>
        <output aria-label={`${name}: Portionen`}>{formatiereZahl(wert)}</output>
        <button type="button" aria-label={`${name}: mehr`} disabled={wert >= MAX_PORTIONEN} onClick={() => aendere(SCHRITT)}>+</button>
      </div>
    </div>
  )
}
