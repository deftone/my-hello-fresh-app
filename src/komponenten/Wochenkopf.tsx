import { formatiereTag, plusTage, wochenName, type Tag } from '../daten/kalender'
import { Symbol } from './Symbol'

/** Überschrift mit Pfeilen zum Blättern. */
export function Wochenkopf({ montag, heute, onWechsel }: {
  montag: Tag
  heute: Tag
  onWechsel: (montag: Tag) => void
}) {
  const kurz = (tag: Tag) => formatiereTag(tag, { day: 'numeric', month: 'short' })
  return (
    <div className="wochenkopf">
      <button
        type="button" className="zweit" aria-label="Vorige Woche"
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
