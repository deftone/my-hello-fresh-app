import type { Tag } from './kalender'
import type { Kuehlgut } from './kuehlschrank'
import type { Einheit } from './rezept'
import type { Erkennung } from './zutaten'

/** Etwas im Kühlschrank mit dem, was davon noch nicht verplant ist. */
export interface Bestandsposten {
  gut: Kuehlgut
  schluessel: string
  /** In g, ml oder der eigenen Einheit. Fehlt, wenn sich die Menge nicht mit Rezepten verrechnen lässt. */
  menge?: number
  einheit?: Einheit
  /** Davon ist schon einem abgehakten Einkauf zugeordnet. */
  ausEinkauf?: number
}

/** Bringt kg zu g und l zu ml, damit sich Verträgliches zusammenrechnen lässt. */
export function inGrundeinheit(menge: number | undefined, einheit: Einheit): { menge?: number; einheit: Einheit } {
  const mal1000 = menge === undefined ? undefined : menge * 1000
  if (einheit === 'kg') return { menge: mal1000, einheit: 'g' }
  if (einheit === 'l') return { menge: mal1000, einheit: 'ml' }
  return { menge, einheit }
}

/** Gefrorenes bleibt auch nach seinem Datum essbar. */
const haelt = (gut: Kuehlgut, tag: Tag) => gut.gefroren === true || gut.bis >= tag

/** Steht hinter dem Namen, damit man rechtzeitig ans Auftauen denkt. */
export const AUS_TK = ' (aus dem TK-Schrank)'
const bezeichnung = (gut: Kuehlgut) => (gut.gefroren ? gut.name + AUS_TK : gut.name)

/** Kleiner Rest vom Rechnen mit Kommazahlen, der nichts bedeutet. */
const KRUEMEL = 1e-6

/**
 * Kühlschrank und TK-Schrank beim Planen. Reservieren verändert nur diese Kopie, nie den gespeicherten Inhalt.
 * Reste fertiger Gerichte zählen nicht als Zutat.
 */
export class Bestand {
  private posten: Bestandsposten[]

  constructor(kuehlschrank: Kuehlgut[], private erkenne: Erkennung) {
    this.posten = kuehlschrank.filter((k) => !k.rest).map((gut) => {
      // Von Gekochtem und Portionen weiß die App nicht, wie viel Zutat darin steckt.
      const messbar = gut.menge !== undefined && gut.zustand !== 'gekocht' && gut.einheit !== 'Portion'
      return {
        gut, schluessel: erkenne(gut.name),
        ...(messbar ? inGrundeinheit(gut.menge, (gut.einheit ?? '') as Einheit) : {}),
      }
    }).sort((a, b) => Number(a.gut.gefroren ?? false) - Number(b.gut.gefroren ?? false) || a.gut.bis.localeCompare(b.gut.bis))
  }

  /** Was von einer Zutat an einem Tag noch frei und haltbar ist, das Dringendste zuerst, Gefrorenes zuletzt. */
  frei(name: string, tag: Tag): Bestandsposten[] {
    const schluessel = this.erkenne(name)
    return this.posten.filter((p) => p.schluessel === schluessel && haelt(p.gut, tag) && (p.menge === undefined || p.menge > KRUEMEL))
  }

  /**
   * Gleicht einen abgehakten Einkauf mit dem ab, was seitdem in den Kühlschrank kam, damit es nicht doppelt zählt.
   * `lagSchonDa` sind die IDs von vor dem Einkauf. Ergibt, wie viel vom Gekauften noch nicht im Kühlschrank steht.
   */
  verrechneKauf(name: string, menge: number, einheit: Einheit, lagSchonDa: string[], tag: Tag): number {
    const schluessel = this.erkenne(name)
    let rest = menge
    for (const p of this.posten.filter((q) => q.schluessel === schluessel && !lagSchonDa.includes(q.gut.id))) {
      if (rest <= KRUEMEL) break
      if (p.menge !== undefined && p.einheit === einheit) {
        const davon = Math.min(rest, p.menge - (p.ausEinkauf ?? 0))
        p.ausEinkauf = (p.ausEinkauf ?? 0) + davon
        rest -= davon
      } else if (!haelt(p.gut, tag)) rest = 0
      // Hier sagt der Einkauf genauer, wie viel da ist.
      else this.posten = this.posten.filter((q) => q !== p)
    }
    return rest
  }

  /**
   * Reserviert den Bedarf eines Gerichts. Lässt sich die Menge nicht vergleichen, gilt das Lebensmittel als ganz verplant.
   * `fehlt` ist undefined, wenn das Rezept keine Menge nennt. `unklar` heißt: Es ist etwas da, aber vielleicht zu wenig.
   * `genutzt` nennt die Lebensmittel, die dafür reserviert wurden.
   */
  reserviere(name: string, menge: number | undefined, einheit: Einheit, tag: Tag): { fehlt?: number; unklar: boolean; genutzt: string[] } {
    const bedarf = inGrundeinheit(menge, einheit)
    const frei = this.frei(name, tag)
    let fehlt = bedarf.menge
    const genutzt: string[] = []
    if (fehlt !== undefined) {
      for (const p of frei) {
        if (p.menge === undefined || p.einheit !== bedarf.einheit) continue
        const genommen = Math.min(fehlt, p.menge)
        if (genommen > KRUEMEL) genutzt.push(bezeichnung(p.gut))
        p.menge -= genommen
        fehlt -= genommen
      }
      if (fehlt <= KRUEMEL) return { fehlt: 0, unklar: false, genutzt }
    }
    const unvergleichbar = frei.filter((p) => fehlt === undefined || p.menge === undefined || p.einheit !== bedarf.einheit)
    this.posten = this.posten.filter((p) => !unvergleichbar.includes(p))
    return { fehlt, unklar: unvergleichbar.length > 0, genutzt: [...genutzt, ...unvergleichbar.map((p) => bezeichnung(p.gut))] }
  }
}
