import { db, type AppDatenbank } from './db'
import { haltbarkeitsSchluessel, schaetzeHaltbarkeit, type Haltbarkeit, type Zustand } from './haltbarkeit'
import { formatiereTag, plusTage, type Tag } from './kalender'
import { formatiereMenge } from './mengen'
import type { Einheit } from './rezept'

export type KuehlEinheit = Einheit | 'Portion'

export interface Kuehlgut {
  id: string
  name: string
  zustand: Zustand
  /** Reste eines Gerichts. Sie zählen nicht als Zutat für die Einkaufsliste. */
  rest: boolean
  /** Fehlt, wenn die Menge unbekannt ist. */
  menge?: number
  einheit?: KuehlEinheit
  /** Seit wann es im Kühlschrank steht. */
  seit: Tag
  bis: Tag
  /** Liegt im TK-Schrank. `seit` ist dann der Tag des Einfrierens. */
  gefroren?: boolean
}

/** Pauschal etwa drei Monate. Eingefrorenes verdirbt danach nicht, es schmeckt nur nicht mehr so gut. */
export const TK_TAGE = 90
/** Aufgetautes soll am selben oder nächsten Tag gegessen werden. */
export const AUFGETAUT_TAGE = 1

export function friereEin(gut: Kuehlgut, heute: Tag): Kuehlgut {
  return { ...gut, gefroren: true, seit: heute, bis: plusTage(heute, TK_TAGE) }
}

export function taueAuf({ gefroren: _, ...gut }: Kuehlgut, heute: Tag): Kuehlgut {
  return { ...gut, seit: heute, bis: plusTage(heute, AUFGETAUT_TAGE) }
}

/** Eine Haltbarkeit, die die App bei einem unbekannten Lebensmittel erfragt hat. */
export interface GelernteHaltbarkeit {
  id: string
  tage: number
}

const lernSchluessel = (name: string, zustand: Zustand) => `${haltbarkeitsSchluessel(name)}|${zustand}`

/** Nimmt den Richtwert der Liste oder, bei Unbekanntem, was die App gelernt hat. */
export function ermittleHaltbarkeit(name: string, zustand: Zustand | undefined, rest: boolean, gelernt: GelernteHaltbarkeit[]): Haltbarkeit {
  const h = schaetzeHaltbarkeit(name, zustand, rest)
  if (h.tage !== undefined) return h
  return { ...h, tage: gelernt.find((g) => g.id === lernSchluessel(name, h.zustand))?.tage }
}

/** `lerneTage` wird gesetzt, wenn die App die Haltbarkeit nicht kannte und sie sich merken soll. */
export async function speichereKuehlgut(
  gut: Omit<Kuehlgut, 'id'>, id?: string, lerneTage?: number, datenbank: AppDatenbank = db,
): Promise<void> {
  await datenbank.transaction('rw', datenbank.kuehlschrank, datenbank.haltbarkeiten, async () => {
    await datenbank.kuehlschrank.put({ ...gut, id: id ?? crypto.randomUUID() })
    if (lerneTage !== undefined) await datenbank.haltbarkeiten.put({ id: lernSchluessel(gut.name, gut.zustand), tage: lerneTage })
  })
}

/** Findet Einträge zu einem gesprochenen Namen: erst genau, sonst als Teil des Namens. */
export function findeNamen<T extends { name: string }>(name: string, liste: T[]): T[] {
  // Ohne Leerzeichen, weil die Spracherkennung „Kinder Müsli“ statt „Kindermüsli“ schreibt.
  const schluesselVon = (n: string) => haltbarkeitsSchluessel(n).replace(/ /g, '')
  const gesucht = schluesselVon(name)
  const genau = liste.filter((e) => schluesselVon(e.name) === gesucht)
  if (genau.length > 0 || gesucht.length < 4) return genau
  return liste.filter((e) => {
    const schluessel = schluesselVon(e.name)
    return schluessel.includes(gesucht) || (schluessel.length >= 4 && gesucht.includes(schluessel))
  })
}

/** Beschreibt ein Datum so, wie man es sagt: „bis morgen“, „bis Samstag“, „bis 12. Januar“. */
export function bisText(bis: Tag, heute: Tag, gefroren = false): string {
  if (gefroren && bis < heute) return 'bald aufbrauchen'
  if (bis < heute) return `abgelaufen am ${formatiereTag(bis, { day: 'numeric', month: 'long' })}`
  if (bis === heute) return 'bis heute'
  if (bis === plusTage(heute, 1)) return 'bis morgen'
  if (bis < plusTage(heute, 7)) return `bis ${formatiereTag(bis, { weekday: 'long' })}`
  return `bis ${formatiereTag(bis, { day: 'numeric', month: 'long' })}`
}

/** Seit wann etwas im Kühlschrank steht: „seit heute“, „seit gestern“, „seit 27. Dezember“. */
export function seitText(seit: Tag, heute: Tag): string {
  if (seit === heute) return 'seit heute'
  if (seit === plusTage(heute, -1)) return 'seit gestern'
  // Kein Wochentag, der ließe sich mit der Frist daneben verwechseln.
  return `seit ${formatiereTag(seit, { day: 'numeric', month: 'long' })}`
}

/** Wie eilig etwas ist. Fehlt, wenn es noch länger als drei Tage hält. Die Namen sind zugleich die Farbklassen. */
export function dringlichkeit(bis: Tag, heute: Tag, gefroren = false): 'abgelaufen' | 'eilt' | 'bald-faellig' | undefined {
  // Gefroren wird nichts schlecht, deshalb nie rot.
  if (gefroren) return bis <= plusTage(heute, 3) ? 'bald-faellig' : undefined
  if (bis < heute) return 'abgelaufen'
  if (bis <= plusTage(heute, 1)) return 'eilt'
  return bis <= plusTage(heute, 3) ? 'bald-faellig' : undefined
}

export function kuehlmenge(gut: Pick<Kuehlgut, 'menge' | 'einheit'>): string {
  if (gut.menge === undefined) return ''
  if (gut.einheit === 'Portion') return `${formatiereMenge(gut.menge, '')} ${gut.menge === 1 ? 'Portion' : 'Portionen'}`
  return formatiereMenge(gut.menge, gut.einheit ?? '')
}
