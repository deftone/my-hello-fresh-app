import { formatiereZahl } from './einstellungen'
import type { Einheit, RezeptInhalt, Variante, ZutatOhneId } from './rezept'

export interface Zutatenzeile {
  schluessel: string
  zutat: ZutatOhneId
  /** Wer die Zutat bekommt. Mengen fehlen bei „nach Geschmack“. */
  fuerMich: boolean
  fuerKinder: boolean
  mengeIch?: number
  mengeKinder?: number
  mengeGesamt?: number
}

/** Rechnet ein Rezept auf meine Portionen (Basis) und die der Kinder (mit Variante) um. */
export function berechneZutaten(
  rezept: RezeptInhalt, eigenePortionen: number, kinderPortionen: number, variante?: Variante,
): Zutatenzeile[] {
  const zeile = (schluessel: string, zutat: ZutatOhneId, ich: boolean, kinder: boolean): Zutatenzeile | undefined => {
    const fuerMich = ich && eigenePortionen > 0
    const fuerKinder = kinder && kinderPortionen > 0
    if (!fuerMich && !fuerKinder) return undefined
    const z: Zutatenzeile = { schluessel, zutat, fuerMich, fuerKinder }
    if (zutat.menge === undefined) return z
    const jePortion = zutat.menge / rezept.portionen
    if (fuerMich) z.mengeIch = jePortion * eigenePortionen
    if (fuerKinder) z.mengeKinder = jePortion * kinderPortionen
    z.mengeGesamt = (z.mengeIch ?? 0) + (z.mengeKinder ?? 0)
    return z
  }

  const zeilen: (Zutatenzeile | undefined)[] = []
  for (const zutat of rezept.zutaten) {
    const ersatz = variante?.ersetzen.find((e) => e.id === zutat.id)
    const faelltWeg = ersatz !== undefined || (variante?.weglassen.includes(zutat.id) ?? false)
    zeilen.push(zeile(zutat.id, zutat, true, !faelltWeg))
    if (ersatz) zeilen.push(zeile(`${zutat.id}-ersatz`, ersatz.durch, false, true))
  }
  variante?.hinzufuegen.forEach((zutat, i) => zeilen.push(zeile(`dazu-${i}`, zutat, false, true)))
  return zeilen.filter((z) => z !== undefined)
}

const BRUECHE: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }

/** Schreibt eine Menge küchentauglich, z. B. „250 g“, „1½ EL“ oder „1,2 kg“. */
export function formatiereMenge(menge: number, einheit: Einheit): string {
  if (einheit === 'kg' || einheit === 'l') return formatiereMenge(menge * 1000, einheit === 'kg' ? 'g' : 'ml')
  if (einheit === 'g' || einheit === 'ml') {
    const gerundet = menge >= 100 ? Math.round(menge / 5) * 5 : menge >= 10 ? Math.round(menge) : Math.max(0.1, Math.round(menge * 10) / 10)
    return gerundet >= 1000
      ? `${formatiereZahl(gerundet / 1000)} ${einheit === 'g' ? 'kg' : 'l'}`
      : `${formatiereZahl(gerundet)} ${einheit}`
  }
  const viertel = Math.max(0.25, Math.round(menge * 4) / 4)
  const ganze = Math.floor(viertel)
  const zahl = `${ganze || ''}${BRUECHE[viertel - ganze] ?? ''}`
  return einheit ? `${zahl} ${einheit}` : zahl
}

/** Schreibt eine Menge so, wie sie im Rezept steht, ohne sie für die Küche zu runden. */
export function formatiereRezeptmenge(menge: number, einheit: Einheit): string {
  const gewogen = einheit === 'g' || einheit === 'kg' || einheit === 'ml' || einheit === 'l'
  if (!gewogen && Number.isInteger(menge * 4)) return formatiereMenge(menge, einheit)
  return [formatiereZahl(menge), einheit].filter(Boolean).join(' ')
}

/** Liest „1,5“, „1.5“ oder „1/2“. Leerer Text ergibt undefined, Unlesbares NaN. */
export function leseZahl(eingabe: string): number | undefined {
  const text = eingabe.trim()
  if (!text) return undefined
  const bruch = /^(\d+)\s*\/\s*(\d+)$/.exec(text)
  if (bruch) return Number(bruch[1]) / Number(bruch[2])
  return /^\d+([.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN
}
