import type { Ausschnitt } from './ausschnitt'
import type { Tag } from './kalender'

export const ERNAEHRUNGEN = ['vegan', 'vegetarisch', 'omni'] as const
export type Ernaehrung = (typeof ERNAEHRUNGEN)[number]

/** Leerer Text bedeutet: keine Einheit, z. B. bei „Salz“ ohne Menge. */
export const EINHEITEN = [
  '', 'g', 'kg', 'ml', 'l', 'Stück', 'EL', 'TL', 'Prise', 'Bund', 'Zehe', 'Dose', 'Glas', 'Packung', 'Scheibe',
] as const
export type Einheit = (typeof EINHEITEN)[number]

export const BEREICHE = [
  'Obst und Gemüse', 'Kühlregal', 'Tiefkühlung', 'Brot und Backwaren', 'Trockenwaren', 'Gewürze und Öle', 'Getränke', 'Sonstiges',
] as const
export type Bereich = (typeof BEREICHE)[number]

export interface ZutatOhneId {
  name: string
  /** Fehlt bei „nach Geschmack“. */
  menge?: number
  einheit: Einheit
  bereich: Bereich
}

export interface Zutat extends ZutatOhneId {
  /** Nur innerhalb des Rezepts eindeutig. Varianten verweisen darauf. */
  id: string
}

export interface Variante {
  name: string
  hinzufuegen: ZutatOhneId[]
  weglassen: string[]
  ersetzen: { id: string; durch: ZutatOhneId }[]
  hinweise: string
}

/** Das, was im Rezeptformat (REZEPTFORMAT.md) steht. */
export interface RezeptInhalt {
  titel: string
  /** Beschreibt die Basis, nicht die Varianten. */
  ernaehrung: Ernaehrung
  portionen: number
  dauerMinuten?: number
  tags: string[]
  zutaten: Zutat[]
  schritte: string[]
  varianten: Variante[]
}

export interface Rezept extends RezeptInhalt {
  id: string
  erstelltAm: string
  geaendertAm: string
  /** Der jüngste vergangene Tag, an dem es im Wochenplan stand. */
  zuletztGekocht?: Tag
}

export interface Foto {
  rezeptId: string
  /** Immer das ganze Foto, auch wenn nur ein Ausschnitt zu sehen ist. */
  bild: Blob
  /** Fehlt, solange keiner gewählt ist. Dann gilt die Mitte. */
  ausschnitt?: Ausschnitt
}

/** Ein Foto, das noch zu keinem gespeicherten Rezept gehört. */
export type Fotowahl = Omit<Foto, 'rezeptId'>
