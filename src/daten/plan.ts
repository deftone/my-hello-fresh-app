import { db, type AppDatenbank, type Einstellungen } from './db'
import { MAX_PRO_GERICHT, SCHRITT, begrenzePortionen, formatiereZahl, ladeEinstellungen } from './einstellungen'
import { montagVon, plusTage, tageAb, tageZwischen, type Tag } from './kalender'
import type { Rezept, Variante } from './rezept'

export const FUER_WEN = ['alle', 'ich', 'kinder'] as const
export type FuerWen = (typeof FUER_WEN)[number]

export const FUER_TEXT: Record<FuerWen, string> = { alle: 'Für alle', ich: 'Nur für mich', kinder: 'Nur für die Kinder' }

/** Ein geplantes Mittagessen. Ein Tag kann mehrere haben. */
export interface Gericht {
  id: string
  tag: Tag
  rezeptId: string
  fuer: FuerWen
  /** Name der Variante für die Kinder. Fehlt: die erste. Leer: alle essen gleich. */
  variante?: string
  /** Abweichend von den Einstellungen. Was fehlt, folgt weiter dem Standard. */
  portionen?: { erwachsene?: number; kinder?: number }
}

/** Wie viele Portionen ein Gericht hat. Wer nicht mitisst, hat 0. */
export function portionenVon(gericht: Pick<Gericht, 'fuer' | 'portionen'>, e: Einstellungen): { erwachsene: number; kinder: number } {
  return {
    erwachsene: gericht.fuer === 'kinder' ? 0 : gericht.portionen?.erwachsene ?? e.eigenePortionen,
    kinder: gericht.fuer === 'ich' ? 0 : gericht.portionen?.kinder ?? e.kinder.reduce((summe, k) => summe + k.portionen, 0),
  }
}

/** Beschreibt abweichende Portionen, z. B. „2 Erwachsene, 1,5 Kinder“. Fehlt, wenn der Standard gilt. */
export function abweichung(gericht: Pick<Gericht, 'fuer' | 'portionen'>, e: Einstellungen): string | undefined {
  const { erwachsene, kinder } = portionenVon(gericht, e)
  const standard = portionenVon({ fuer: gericht.fuer }, e)
  if (erwachsene === standard.erwachsene && kinder === standard.kinder) return undefined
  return `Portionen: ${[
    gericht.fuer !== 'kinder' && `Erwachsene ${formatiereZahl(erwachsene)}`, gericht.fuer !== 'ich' && `Kinder ${formatiereZahl(kinder)}`,
  ].filter(Boolean).join(', ')}`
}

export function varianteVon(gericht: Pick<Gericht, 'variante'>, rezept: Rezept): Variante | undefined {
  if (gericht.variante === '') return undefined
  return rezept.varianten.find((v) => v.name === gericht.variante) ?? rezept.varianten[0]
}

/** Ein Tag, an dem bewusst nicht gekocht wird. */
export interface FreierTag {
  tag: Tag
}

const ueberschneidet = (a: FuerWen, b: FuerWen) => a === b || a === 'alle' || b === 'alle'

/** Schlägt vor, für wen das nächste Gericht eines Tages ist. */
export function naechstesFuer(amTag: Gericht[]): FuerWen {
  if (amTag.length === 0) return 'alle'
  return amTag.every((g) => g.fuer === 'kinder') ? 'ich' : 'kinder'
}

/** Wohin sich aus einer Woche verschieben lässt: von der Vorwoche bis zur Folgewoche, aber nie vor heute. */
export function verschiebeZiele(montag: Tag, heute: Tag): Tag[] {
  const vorwoche = plusTage(montag, -7)
  const ab = vorwoche > heute ? vorwoche : heute
  // Aus einer vergangenen Woche geht es in die aktuelle und die nächste.
  const aktuelleWoche = montagVon(heute)
  const ende = plusTage(montag > aktuelleWoche ? montag : aktuelleWoche, 14)
  return tageAb(ab, tageZwischen(ab, ende))
}

/** Hätte jemand nach dem Verschieben zwei Mittagessen? Dann fragt die App, ob getauscht werden soll. */
export function stoesstZusammen(gerichte: Gericht[], amZiel: Gericht[]): boolean {
  return gerichte.some((g) => amZiel.some((z) => ueberschneidet(g.fuer, z.fuer)))
}

export async function planeGericht(tag: Tag, rezeptId: string, fuer: FuerWen, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.freieTage, async () => {
    // Bekommen die Kinder etwas Eigenes, ist das bisherige Gericht „für alle“ nur noch für mich, und umgekehrt.
    if (fuer !== 'alle') {
      await datenbank.gerichte.where('tag').equals(tag).and((g) => g.fuer === 'alle')
        .modify({ fuer: fuer === 'kinder' ? 'ich' : 'kinder' })
    }
    await datenbank.gerichte.add({ id: crypto.randomUUID(), tag, rezeptId, fuer })
    await datenbank.freieTage.delete(tag)
  })
}

export async function aendereGericht(
  id: string, aenderung: Partial<Pick<Gericht, 'rezeptId' | 'fuer' | 'variante' | 'portionen'>>, datenbank: AppDatenbank = db,
): Promise<void> {
  // Die gewählte Variante gehört zum alten Rezept.
  await datenbank.gerichte.update(id, aenderung.rezeptId ? { variante: undefined, ...aenderung } : aenderung)
}

export async function streicheGericht(id: string, datenbank: AppDatenbank = db): Promise<void> {
  // Der Einkaufszettel bleibt, bis er im Wochenplan aktualisiert wird.
  await datenbank.gerichte.delete(id)
}

/** Verschiebt ein oder mehrere Gerichte. Was am Ziel schon geplant ist, bleibt dort stehen. */
export async function verschiebeGerichte(ids: string[], ziel: Tag, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.freieTage, async () => {
    const verschoben = await datenbank.gerichte.where('id').anyOf(ids).modify({ tag: ziel })
    if (verschoben > 0) await datenbank.freieTage.delete(ziel)
  })
}

/** Tauscht alle Gerichte zweier Tage, damit zusammenbleibt, was zusammengehört. */
export async function tauscheTage(a: Tag, b: Tag, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, async () => {
    const gerichte = await datenbank.gerichte.where('tag').anyOf([a, b]).toArray()
    await datenbank.gerichte.bulkPut(gerichte.map((g) => ({ ...g, tag: g.tag === a ? b : a })))
  })
}

/** Ein Tag mit geplantem Gericht kann nicht frei sein. */
export async function setzeFrei(tag: Tag, frei: boolean, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.freieTage, async () => {
    if (!frei) await datenbank.freieTage.delete(tag)
    else if ((await datenbank.gerichte.where('tag').equals(tag).count()) === 0) await datenbank.freieTage.put({ tag })
  })
}

/** Ändert die Portionen nur für dieses Gericht. Ist der Standard wieder erreicht, folgt es ihm auch künftig. */
export async function aenderePortionen(
  id: string, wer: 'erwachsene' | 'kinder', um: number, datenbank: AppDatenbank = db,
): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.einstellungen, async () => {
    const gericht = await datenbank.gerichte.get(id)
    if (!gericht) return
    const e = await ladeEinstellungen(datenbank)
    // Wer nicht mitisst, wird über „Für wen“ gewählt, deshalb geht es nicht bis 0.
    const neu = begrenzePortionen(portionenVon(gericht, e)[wer] + um, SCHRITT, MAX_PRO_GERICHT)
    const portionen = { ...gericht.portionen, [wer]: neu }
    if (neu === portionenVon({ fuer: 'alle' }, e)[wer]) delete portionen[wer]
    await datenbank.gerichte.update(id, { portionen: Object.keys(portionen).length > 0 ? portionen : undefined })
  })
}
