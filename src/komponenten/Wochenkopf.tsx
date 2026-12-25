import { formatiereTag, plusTage, wochenName, type Tag } from '../daten/kalender'
import { Symbol } from './Symbol'

/** Überschrift mit Pfeilen zum Blättern. Vor `fruehester` geht es nicht zurück. */
export function Wochenkopf({ montag, heute, fruehester, onWechsel }: {
  montag: Tag
  heute: Tag
  fruehester?: Tag
  onWechsel: (montag: Tag) => void
}) {
  const kurz = (tag: Tag) => formatiereTag(tag, { day: 'numeric', month: 'short' })
  return (
    <div className="wochenkopf">
      <button
        type="button" className="zweit" aria-label="Vorige Woche" disabled={fruehester !== undefined && montag <= fruehester}
        onClick={() => onWechsel(plusTage(montag, -7))}
      >
        <Symbol name="zurueck" />
      </button>
      <div>
        <h1>{wochenName(montag, heute)}</h1>
        <span className="klein">{kurz(montag)} bis {kurz(plusTage(montag, 6))}</span>
      </div>
      <button type="button" className="zweit" aria-label="Folgende Woche" onClick={() => onWechsel(plusTage(montag, 7))}>
        <Symbol name="vor" />
      </button>
    </div>
  )
}
