import { useEffect, useId, useRef, useState } from 'react'
import { Symbol } from './Symbol'

/** Der Teil der Web Speech API, den wir brauchen. TypeScript kennt sie nicht vollständig. */
interface Erkennung {
  lang: string
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type ErkennungKlasse = new () => Erkennung

const fenster = window as unknown as { SpeechRecognition?: ErkennungKlasse; webkitSpeechRecognition?: ErkennungKlasse }
const ErkennungImBrowser = fenster.SpeechRecognition ?? fenster.webkitSpeechRecognition

const FEHLER: Record<string, string> = {
  'not-allowed': 'Das Mikrofon ist nicht erlaubt. Du kannst es in den Website-Einstellungen von Chrome freigeben.',
  'network': 'Diktieren braucht eine Internetverbindung.',
  'no-speech': 'Ich habe nichts gehört.',
}

interface Eigenschaften {
  name: string
  wert: string
  onAendern: (wert: string) => void
  mehrzeilig?: boolean
  /** Zeigt den Namen nur als Platzhalter, wenn der Zusammenhang klar ist. */
  kompakt?: boolean
}

/** Textfeld mit Mikrofon-Knopf. Diktiertes wird hinten angehängt. */
export function Textfeld({ name, wert, onAendern, mehrzeilig, kompakt }: Eigenschaften) {
  const id = useId()
  const [hoert, setHoert] = useState(false)
  const [meldung, setMeldung] = useState('')
  const erkennung = useRef<Erkennung>(null)
  // Die Erkennung antwortet erst später und braucht dann den aktuellen Stand.
  const aktuell = useRef({ wert, onAendern })
  useEffect(() => { aktuell.current = { wert, onAendern } })
  useEffect(() => () => erkennung.current?.abort(), [])

  function diktiere() {
    if (!ErkennungImBrowser) return
    if (hoert) return erkennung.current?.stop()
    const neu = new ErkennungImBrowser()
    neu.lang = 'de-DE'
    neu.onresult = (e) => {
      const text = Array.from(e.results, (r) => r[0]?.transcript ?? '').join(' ').trim()
      const { wert: bisher, onAendern: melde } = aktuell.current
      if (text) melde(bisher.trim() ? `${bisher.trimEnd()} ${text}` : text)
    }
    neu.onerror = (e) => {
      if (e.error !== 'aborted') setMeldung(FEHLER[e.error] ?? 'Das Diktieren hat nicht geklappt.')
    }
    neu.onend = () => setHoert(false)
    erkennung.current = neu
    setMeldung('')
    try {
      neu.start()
      setHoert(true)
    } catch {
      setMeldung('Das Diktieren hat nicht geklappt.')
    }
  }

  const feld = {
    id, value: wert, placeholder: kompakt ? name : undefined, 'aria-label': kompakt ? name : undefined,
    onChange: (e: { target: { value: string } }) => onAendern(e.target.value),
  }
  return (
    <div className="feld">
      {!kompakt && <label htmlFor={id}>{name}</label>}
      <div className="mitMikro">
        {mehrzeilig ? <textarea rows={3} {...feld} /> : <input type="text" {...feld} />}
        {ErkennungImBrowser && (
          <button type="button" className="mikro" aria-label={`${name} diktieren`} aria-pressed={hoert} onClick={diktiere}>
            <Symbol name="mikrofon" />
          </button>
        )}
      </div>
      {meldung && <p className="klein" role="status">{meldung}</p>}
    </div>
  )
}
