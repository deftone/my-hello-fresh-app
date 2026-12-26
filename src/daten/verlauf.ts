import { db, type AppDatenbank } from './db'
import { heute, plusTage, type Tag } from './kalender'

/** So lange bleiben vergangene Wochenpläne erhalten, etwa drei Monate. */
export const PLAN_TAGE = 92

/**
 * Trägt bei allem, dessen Kochtag vorbei ist, „zuletzt gekocht“ ein und löscht danach die alten Wochenpläne.
 * Mehrfaches Ausführen schadet nicht.
 */
export async function aktualisiereVerlauf(aktuell: Tag = heute(), datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.rezepte, datenbank.gerichte, datenbank.freieTage, datenbank.erledigteZutaten, async () => {
    const zuletzt = new Map<string, Tag>()
    // Nach Tagen sortiert, deshalb gewinnt der jüngste.
    for (const g of await datenbank.gerichte.where('tag').below(aktuell).sortBy('tag')) zuletzt.set(g.rezeptId, g.tag)
    for (const rezept of await datenbank.rezepte.bulkGet([...zuletzt.keys()])) {
      const tag = rezept && zuletzt.get(rezept.id)
      if (tag && tag > (rezept.zuletztGekocht ?? '')) await datenbank.rezepte.update(rezept.id, { zuletztGekocht: tag })
    }
    const grenze = plusTage(aktuell, -PLAN_TAGE)
    const alte = await datenbank.gerichte.where('tag').below(grenze).primaryKeys()
    await datenbank.gerichte.bulkDelete(alte)
    await datenbank.erledigteZutaten.where('gerichtId').anyOf(alte).delete()
    await datenbank.freieTage.where('tag').below(grenze).delete()
  })
}

/** Beim Öffnen und an jedem neuen Tag, denn auf dem Handy bleibt die App oft tagelang im Hintergrund offen. */
export function pflegeVerlauf(): void {
  let erledigtAm: Tag | undefined
  const pflege = () => {
    const tag = heute()
    if (document.hidden || tag === erledigtAm) return
    erledigtAm = tag
    aktualisiereVerlauf(tag).catch((fehler: unknown) => {
      erledigtAm = undefined
      console.error('Verlauf nicht aktualisiert', fehler)
    })
  }
  pflege()
  document.addEventListener('visibilitychange', pflege)
}
