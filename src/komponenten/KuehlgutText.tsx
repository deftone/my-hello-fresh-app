import { schaetzeHaltbarkeit } from '../daten/haltbarkeit'
import type { Tag } from '../daten/kalender'
import { bisText, kuehlmenge, seitText, type Kuehlgut } from '../daten/kuehlschrank'

/** Name, Frist und Angaben eines Eintrags, gleich auf der Startseite und im Vorrat. */
export function KuehlgutText({ gut, heute }: { gut: Kuehlgut; heute: Tag }) {
  const heikel = schaetzeHaltbarkeit(gut.name, gut.zustand, gut.rest).heikel
  return (
    <>
      <strong>{gut.rest ? `Reste ${gut.name}` : gut.name}</strong>
      <span className="frist">{bisText(gut.bis, heute, gut.gefroren)}</span>
      <small>{[kuehlmenge(gut), `${gut.gefroren ? 'eingefroren ' : ''}${seitText(gut.seit, heute)}`, !gut.gefroren && gut.zustand === 'offen' && 'geöffnet', !gut.gefroren && heikel && 'heikel, im Zweifel wegwerfen'].filter(Boolean).join(', ')}</small>
    </>
  )
}
