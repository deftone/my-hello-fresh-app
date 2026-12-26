import { db, type AppDatenbank } from './db'
import type { Tag } from './kalender'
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
}

export function varianteVon(gericht: Pick<Gericht, 'variante'>, rezept: Rezept): Variante | undefined {
  if (gericht.variante === '') return undefined
  return rezept.varianten.find((v) => v.name === gericht.variante) ?? rezept.varianten[0]
}

/** Ein Tag, an dem bewusst nicht gekocht wird. */
export interface FreierTag {
  tag: Tag
}

/** Was beim Verschieben auf einen Tag passiert. */
export type Verschiebung = 'einziehen' | 'dazu' | 'tauschen'

const ueberschneidet = (a: FuerWen, b: FuerWen) => a === b || a === 'alle' || b === 'alle'

/** Schlägt vor, für wen das nächste Gericht eines Tages ist. */
export function naechstesFuer(amTag: Gericht[]): FuerWen {
  if (amTag.length === 0) return 'alle'
  return amTag.every((g) => g.fuer === 'kinder') ? 'ich' : 'kinder'
}

/** Getauscht wird nur, wenn sonst jemand zwei Mittagessen hätte. */
export function artDerVerschiebung(gericht: Gericht, amZiel: Gericht[]): Verschiebung {
  if (amZiel.length === 0) return 'einziehen'
  return amZiel.some((g) => ueberschneidet(g.fuer, gericht.fuer)) ? 'tauschen' : 'dazu'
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
  id: string, aenderung: Partial<Pick<Gericht, 'rezeptId' | 'fuer' | 'variante'>>, datenbank: AppDatenbank = db,
): Promise<void> {
  // Die gewählte Variante gehört zum alten Rezept.
  await datenbank.gerichte.update(id, aenderung.rezeptId ? { variante: undefined, ...aenderung } : aenderung)
}

export async function streicheGericht(id: string, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.erledigteZutaten, async () => {
    await datenbank.gerichte.delete(id)
    await datenbank.erledigteZutaten.where('gerichtId').equals(id).delete()
  })
}

/** Verschiebt ein Gericht. Beim Tauschen wechseln beide Tage vollständig, damit zusammenbleibt, was zusammengehört. */
export async function verschiebeGericht(id: string, ziel: Tag, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.freieTage, async () => {
    const gericht = await datenbank.gerichte.get(id)
    if (!gericht || gericht.tag === ziel) return
    const amStart = await datenbank.gerichte.where('tag').equals(gericht.tag).toArray()
    const amZiel = await datenbank.gerichte.where('tag').equals(ziel).toArray()
    const tauschen = artDerVerschiebung(gericht, amZiel) === 'tauschen'
    await datenbank.gerichte.bulkPut([
      ...(tauschen ? amStart : [gericht]).map((g) => ({ ...g, tag: ziel })),
      ...(tauschen ? amZiel : []).map((g) => ({ ...g, tag: gericht.tag })),
    ])
    await datenbank.freieTage.delete(ziel)
  })
}

/** Ein Tag mit geplantem Gericht kann nicht frei sein. */
export async function setzeFrei(tag: Tag, frei: boolean, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.gerichte, datenbank.freieTage, async () => {
    if (!frei) await datenbank.freieTage.delete(tag)
    else if ((await datenbank.gerichte.where('tag').equals(tag).count()) === 0) await datenbank.freieTage.put({ tag })
  })
}
