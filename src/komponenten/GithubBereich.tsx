import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { GithubFehler, holeStand, ladeStaende, ladeZugang, sichereAufGithub, trenne, verbinde, type Stand } from '../daten/github'
import { ImportFehler } from '../daten/pruefung'
import type { Sicherung } from '../daten/sicherung'
import { Dialog } from './Dialog'

const zeitpunkt = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })

/** onGeholt bekommt den geprüften Stand. Die Rückfrage vor dem Ersetzen stellt der Aufrufer. */
export function GithubBereich({ onGeholt }: { onGeholt: (s: Sicherung) => void }) {
  // null heißt: geladen, aber nicht eingerichtet. undefined heißt: noch nicht geladen.
  const zugang = useLiveQuery(async () => (await ladeZugang()) ?? null)
  const [repository, setRepository] = useState('')
  const [token, setToken] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState('')
  const [staende, setStaende] = useState<Stand[]>()
  const [gewaehlt, setGewaehlt] = useState('')
  const [neuerToken, setNeuerToken] = useState(false)

  async function fuehreAus(arbeit: () => Promise<void>) {
    setFehler('')
    setLaeuft(true)
    try {
      await arbeit()
    } catch (e) {
      setFehler(e instanceof GithubFehler ? e.message : e instanceof ImportFehler ? e.meldungen.slice(0, 3).join(' ') : 'Das hat nicht geklappt. Bitte versuche es noch einmal.')
    } finally {
      setLaeuft(false)
    }
  }

  function verbindeJetzt(e: FormEvent) {
    e.preventDefault()
    void fuehreAus(async () => {
      await verbinde(repository, token)
      setToken('')
      setNeuerToken(false)
    })
  }

  const zeigeStaende = () => fuehreAus(async () => {
    const liste = await ladeStaende()
    if (!liste[0]) throw new GithubFehler('In diesem Repository liegt noch keine Sicherung.')
    setGewaehlt(liste[0].sha)
    setStaende(liste)
  })

  const hole = () => fuehreAus(async () => {
    setStaende(undefined)
    onGeholt(await holeStand(gewaehlt))
  })

  if (zugang === undefined) return null
  // Ein Fehler steht auch am Zugang, damit er nach einem automatischen Versuch zu sehen ist.
  const meldung = fehler || zugang?.fehler

  return (
    <>
      <h3>Sicherung auf GitHub</h3>
      {zugang && !neuerToken ? (
        <>
          <p>
            Verbunden mit {zugang.repository}.{' '}
            {zugang.letzteSicherung
              ? `Zuletzt gesichert: ${zeitpunkt(zugang.letzteSicherung)}.`
              : 'Sichere jetzt einmal von Hand. Danach sichert die App von selbst. Ist die App hier neu und noch leer, hole zuerst deine Daten von GitHub.'}
          </p>
          <div className="knopfzeile">
            <button type="button" disabled={laeuft} onClick={() => void fuehreAus(() => sichereAufGithub())}>
              {laeuft ? 'Bitte warten …' : 'Auf GitHub sichern'}
            </button>
            <button type="button" className="zweit" disabled={laeuft} onClick={() => void zeigeStaende()}>Von GitHub holen</button>
            <button type="button" className="zweit" disabled={laeuft} onClick={() => { setRepository(zugang.repository); setFehler(''); setNeuerToken(true) }}>Neuer Token</button>
            <button type="button" className="zweit" disabled={laeuft} onClick={() => void fuehreAus(() => trenne())}>Trennen</button>
          </div>
        </>
      ) : (
        <form onSubmit={verbindeJetzt}>
          <p className="klein">Die App sichert dann beim Öffnen von selbst in dein privates Repository. Der Token bleibt auf diesem Gerät und steht in keiner Sicherung.</p>
          <label className="feld">
            Repository
            <input type="text" placeholder="besitzer/name" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={repository} onChange={(e) => setRepository(e.target.value)} />
          </label>
          <label className="feld">
            Token
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
          <div className="knopfzeile">
            <button type="submit" disabled={laeuft || !repository.trim() || !token.trim()}>{laeuft ? 'Prüft …' : 'Verbinden'}</button>
            {zugang && <button type="button" className="zweit" disabled={laeuft} onClick={() => { setToken(''); setNeuerToken(false) }}>Abbrechen</button>}
          </div>
        </form>
      )}
      {staende && (
        <Dialog titel="Von GitHub holen" onSchliessen={() => setStaende(undefined)}>
          <label className="feld">
            Sicherung vom
            <select value={gewaehlt} onChange={(e) => setGewaehlt(e.target.value)}>
              {staende.map((s) => <option key={s.sha} value={s.sha}>{zeitpunkt(s.zeit)}</option>)}
            </select>
          </label>
          <p className="klein">Es wird noch nichts ersetzt. Zuerst siehst du, was darin steht.</p>
          <div className="knopfzeile">
            <button type="button" className="zweit" onClick={() => setStaende(undefined)}>Abbrechen</button>
            <button type="button" onClick={() => void hole()}>Weiter</button>
          </div>
        </Dialog>
      )}
      {meldung && !laeuft && <p role="alert">{meldung}</p>}
    </>
  )
}
