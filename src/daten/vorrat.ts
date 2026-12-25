import { db, type AppDatenbank } from './db'
import { ladeEinstellungen } from './einstellungen'
import type { Bereich } from './rezept'

/** Etwas, das ohne Rezept im Haus sein soll. */
export interface Vorratsartikel {
  id: string
  name: string
  bereich: Bereich
  /** Fehlt, solange genug da ist. „erledigt“ heißt: auf der Einkaufsliste abgehakt. */
  einkauf?: 'offen' | 'erledigt'
}

const STANDARDVORRAT: [name: string, bereich: Bereich][] = [
  ['Müsli', 'Trockenwaren'], ['Cereals', 'Trockenwaren'], ['Milch', 'Kühlregal'], ['Hafermilch', 'Trockenwaren'],
  ['Brot', 'Brot und Backwaren'], ['Aufschnitt', 'Kühlregal'], ['Käse', 'Kühlregal'], ['Vegane Aufstriche', 'Trockenwaren'],
]

export const standardvorrat = (): Vorratsartikel[] =>
  STANDARDVORRAT.map(([name, bereich], i) => ({ id: `vorrat-${i + 1}`, name, bereich }))

/** Legt den Standardvorrat genau einmal an, damit Gelöschtes nicht wiederkommt. */
export async function ladeStandardvorrat(datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.einstellungen, datenbank.vorrat, async () => {
    const e = await ladeEinstellungen(datenbank)
    if (e.vorratGeladen) return
    await datenbank.vorrat.bulkPut(standardvorrat())
    await datenbank.einstellungen.put({ ...e, vorratGeladen: true })
  })
}

export async function speichereVorrat(
  angaben: Pick<Vorratsartikel, 'name' | 'bereich'>, id?: string, datenbank: AppDatenbank = db,
): Promise<void> {
  if (id) await datenbank.vorrat.update(id, angaben)
  else await datenbank.vorrat.add({ id: crypto.randomUUID(), ...angaben })
}

export async function setzeFastLeer(id: string, fastLeer: boolean, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.vorrat.update(id, { einkauf: fastLeer ? 'offen' : undefined })
}
