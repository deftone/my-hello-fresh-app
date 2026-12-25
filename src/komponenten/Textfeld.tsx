import { useId } from 'react'
import { Symbol } from './Symbol'
import { useSpracherkennung } from './useSpracherkennung'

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
  const { moeglich, hoert, meldung, hoere } = useSpracherkennung((text) => onAendern(wert.trim() ? `${wert.trimEnd()} ${text}` : text))

  const feld = {
    id, value: wert, placeholder: kompakt ? name : undefined, 'aria-label': kompakt ? name : undefined,
    onChange: (e: { target: { value: string } }) => onAendern(e.target.value),
  }
  return (
    <div className="feld">
      {!kompakt && <label htmlFor={id}>{name}</label>}
      <div className="mitMikro">
        {mehrzeilig ? <textarea rows={3} {...feld} /> : <input type="text" {...feld} />}
        {moeglich && (
          <button type="button" className="mikro" aria-label={`${name} diktieren`} aria-pressed={hoert} onClick={hoere}>
            <Symbol name="mikrofon" />
          </button>
        )}
      </div>
      {meldung && <p className="klein" role="status">{meldung}</p>}
    </div>
  )
}
