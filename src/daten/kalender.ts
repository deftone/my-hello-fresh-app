/** Ein Kalendertag als „2026-12-28“. So gibt es keinen Ärger mit Uhrzeiten, und Text sortiert sich richtig. */
export type Tag = string

const TAG_MS = 24 * 60 * 60 * 1000
// Gerechnet wird in UTC, weil dort jeder Tag genau 24 Stunden hat (keine Sommerzeit).
const alsZeit = (tag: Tag) => Date.parse(`${tag}T00:00:00Z`)

export function heute(jetzt = new Date()): Tag {
  return jetzt.toLocaleDateString('sv-SE')
}

export function istTag(wert: unknown): wert is Tag {
  if (typeof wert !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) return false
  const zeit = alsZeit(wert)
  return !Number.isNaN(zeit) && new Date(zeit).toISOString().startsWith(wert)
}

export function plusTage(tag: Tag, anzahl: number): Tag {
  return new Date(alsZeit(tag) + anzahl * TAG_MS).toISOString().slice(0, 10)
}

export function tageZwischen(von: Tag, bis: Tag): number {
  return Math.round((alsZeit(bis) - alsZeit(von)) / TAG_MS)
}

export function montagVon(tag: Tag): Tag {
  return plusTage(tag, -((new Date(alsZeit(tag)).getUTCDay() + 6) % 7))
}

export function tageAb(tag: Tag, anzahl: number): Tag[] {
  return Array.from({ length: anzahl }, (_, i) => plusTage(tag, i))
}

export function formatiereTag(tag: Tag, format: Intl.DateTimeFormatOptions): string {
  return new Date(alsZeit(tag)).toLocaleDateString('de-DE', { ...format, timeZone: 'UTC' })
}

export function wochenName(montag: Tag, aktuellerTag: Tag): string {
  const dieser = montagVon(aktuellerTag)
  if (montag === dieser) return 'Diese Woche'
  if (montag === plusTage(dieser, 7)) return 'Nächste Woche'
  if (montag === plusTage(dieser, -7)) return 'Letzte Woche'
  return `Woche ab ${formatiereTag(montag, { day: 'numeric', month: 'long' })}`
}
