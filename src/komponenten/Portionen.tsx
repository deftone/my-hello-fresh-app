import { MAX_PORTIONEN, SCHRITT, formatiereZahl } from '../daten/einstellungen'

interface Eigenschaften {
  name: string
  wert: number
  aendere: (um: number) => void
  schritt?: number
  min?: number
  max?: number
}

/** Eine Zeile mit Minus und Plus. */
export function Portionen({ name, wert, aendere, schritt = SCHRITT, min = 0, max = MAX_PORTIONEN }: Eigenschaften) {
  return (
    <div className="zeile">
      <span>{name}</span>
      <div className="zaehler">
        <button type="button" aria-label={`${name}: weniger`} disabled={wert <= min} onClick={() => aendere(-schritt)}>−</button>
        <output aria-label={`${name}: Portionen`}>{formatiereZahl(wert)}</output>
        <button type="button" aria-label={`${name}: mehr`} disabled={wert >= max} onClick={() => aendere(schritt)}>+</button>
      </div>
    </div>
  )
}
