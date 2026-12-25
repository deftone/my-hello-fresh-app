import { useEffect, useRef, useState } from 'react'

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

/** Hört einmal zu und übergibt den erkannten Text. Ein zweiter Tipp beendet das Zuhören. */
export function useSpracherkennung(onText: (text: string) => void) {
  const [hoert, setHoert] = useState(false)
  const [meldung, setMeldung] = useState('')
  const erkennung = useRef<Erkennung>(null)
  // Die Erkennung antwortet erst später und braucht dann den aktuellen Stand.
  const aktuell = useRef(onText)
  useEffect(() => { aktuell.current = onText })
  useEffect(() => () => erkennung.current?.abort(), [])

  function hoere() {
    if (!ErkennungImBrowser) return
    if (hoert) return erkennung.current?.stop()
    const neu = new ErkennungImBrowser()
    neu.lang = 'de-DE'
    neu.onresult = (e) => {
      const text = Array.from(e.results, (r) => r[0]?.transcript ?? '').join(' ').trim()
      if (text) aktuell.current(text)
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

  return { moeglich: ErkennungImBrowser !== undefined, hoert, meldung, hoere }
}
