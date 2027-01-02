import { Bestand } from './bestand'
import type { Einstellungen } from './db'
import type { Vorliebe } from './einkauf'
import { tageZwischen, type Tag } from './kalender'
import { bisText, type Kuehlgut } from './kuehlschrank'
import { berechneZutaten, type Zutatenzeile } from './mengen'
import { portionenVon, varianteVon, type FuerWen, type Gericht } from './plan'
import type { Rezept } from './rezept'
import { erkennungMitVorlieben, type Erkennung, type Zuordnung } from './zutaten'

/** Punkte je Zutat danach, wie viele Tage sie am Kochtag noch hält. Die erste passende Zeile gilt. */
export const PUNKTE: { hoechstensTage: number; punkte: number }[] = [
  { hoechstensTage: 2, punkte: 3 },
  { hoechstensTage: 5, punkte: 2 },
  { hoechstensTage: Infinity, punkte: 1 },
]

export function punkteFuer(bis: Tag, kochtag: Tag): number {
  const tage = tageZwischen(kochtag, bis)
  return tage < 0 ? 0 : PUNKTE.find((p) => tage <= p.hoechstensTage)!.punkte
}

/** Abzug für kürzlich Gekochtes, damit es Abwechslung gibt. Die erste passende Zeile gilt. */
export const ABZUEGE: { hoechstensTage: number; abzug: number }[] = [
  { hoechstensTage: 14, abzug: 3 },
  { hoechstensTage: 28, abzug: 2 },
  { hoechstensTage: 56, abzug: 1 },
]

export function abzugFuer(zuletztGekocht: Tag | undefined, kochtag: Tag): number {
  if (zuletztGekocht === undefined) return 0
  const tage = tageZwischen(zuletztGekocht, kochtag)
  return ABZUEGE.find((a) => tage <= a.hoechstensTage)?.abzug ?? 0
}

export interface Planungsdaten {
  /** Frühere Tage sind gekocht und reservieren nichts mehr. */
  heute: Tag
  gerichte: Gericht[]
  rezepte: Rezept[]
  einstellungen: Einstellungen
  kuehlschrank: Kuehlgut[]
  vorlieben: Vorliebe[]
  zuordnungen?: Zuordnung[]
}

/** Eine Zutat des Rezepts, die im Kühlschrank oder TK-Schrank liegt. */
export interface Treffer {
  name: string
  bis: Tag
  gefroren?: boolean
  punkte: number
}

export interface Bewertung {
  rezept: Rezept
  punkte: number
  /** Das Dringendste zuerst. */
  treffer: Treffer[]
}

/** Mehr passt nicht auf eine Karte. */
const HOECHSTENS_GENANNT = 3

/** Begründet einen Vorschlag, z. B. „Nutzt Kartoffeln (bis Mittwoch) und Lauch (bis Freitag)“. */
export function nutztText(treffer: Treffer[], heute: Tag): string {
  const teile = treffer.map((t) => `${t.name} (${t.gefroren ? 'TK-Schrank' : bisText(t.bis, heute)})`)
  // Für eine einzelne weitere Zutat lohnt sich das Abkürzen nicht.
  if (teile.length > HOECHSTENS_GENANNT + 1) teile.splice(HOECHSTENS_GENANNT, Infinity, `${teile.length - HOECHSTENS_GENANNT} weitere`)
  return `Nutzt ${teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile.at(-1)}` : teile[0]}`
}

function zutatenVon(rezept: Rezept, gericht: Pick<Gericht, 'fuer' | 'variante' | 'portionen'>, d: Planungsdaten): Zutatenzeile[] {
  const { erwachsene, kinder } = portionenVon(gericht, d.einstellungen)
  return berechneZutaten(rezept, erwachsene, kinder, varianteVon(gericht, rezept))
}

/** Der Kühlschrank ohne das, was die geplanten Gerichte verbrauchen. Frühere Kochtage greifen zuerst zu. */
function freierBestand(d: Planungsdaten, erkenne: Erkennung, ausser?: string): Bestand {
  const bestand = new Bestand(d.kuehlschrank, erkenne)
  const rezepte = new Map(d.rezepte.map((r) => [r.id, r]))
  const geplant = d.gerichte.filter((g) => g.tag >= d.heute && g.id !== ausser)
    .sort((a, b) => a.tag.localeCompare(b.tag) || a.id.localeCompare(b.id))
  for (const gericht of geplant) {
    const rezept = rezepte.get(gericht.rezeptId)
    if (!rezept) continue
    for (const z of zutatenVon(rezept, gericht, d)) bestand.reserviere(z.zutat.name, z.mengeGesamt, z.zutat.einheit, gericht.tag)
  }
  return bestand
}

/**
 * Bewertet alle Rezepte für einen Kochtag, das beste zuerst. `ausser` ist das Gericht, das ersetzt werden soll:
 * Was es verbraucht, ist für seinen Nachfolger wieder frei.
 */
export function bewerteRezepte(d: Planungsdaten, tag: Tag, fuer: FuerWen = 'alle', ausser?: string): Bewertung[] {
  const erkenne = erkennungMitVorlieben(d.vorlieben, d.zuordnungen)
  const bestand = freierBestand(d, erkenne, ausser)
  return d.rezepte.map((rezept): Bewertung => {
    // Jede Zutat zählt höchstens einmal, auch wenn sie in Basis und Variante steht.
    const jeZutat = new Map<string, Treffer>()
    for (const { zutat } of zutatenVon(rezept, { fuer }, d)) {
      const dringendstes = bestand.frei(zutat.name, tag)[0]
      if (!dringendstes) continue
      const { name, bis, gefroren } = dringendstes.gut
      jeZutat.set(dringendstes.schluessel, {
        name, bis, ...(gefroren ? { gefroren } : {}),
        // Gefrorenes über seinem Datum soll weg, ist aber nicht verdorben.
        punkte: punkteFuer(gefroren && bis < tag ? tag : bis, tag),
      })
    }
    const treffer = [...jeZutat.values()].sort((a, b) => a.bis.localeCompare(b.bis) || a.name.localeCompare(b.name, 'de'))
    return { rezept, treffer, punkte: treffer.reduce((summe, t) => summe + t.punkte, 0) }
  }).sort((a, b) =>
    b.punkte - a.punkte
    || (a.treffer[0]?.bis ?? '').localeCompare(b.treffer[0]?.bis ?? '')
    // Nie Gekochtes hat kein Datum und steht damit vorn.
    || (a.rezept.zuletztGekocht ?? '').localeCompare(b.rezept.zuletztGekocht ?? '')
    || a.rezept.titel.localeCompare(b.rezept.titel, 'de'))
}
