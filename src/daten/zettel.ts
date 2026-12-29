import { Bestand, inGrundeinheit } from './bestand'
import { db, type AppDatenbank, type Einstellungen } from './db'
import { alleZutaten, namensSchluessel, type Vorliebe } from './einkauf'
import { ladeEinstellungen } from './einstellungen'
import { heute, montagVon, plusTage, type Tag } from './kalender'
import type { Kuehlgut } from './kuehlschrank'
import { berechneZutaten } from './mengen'
import { portionenVon, varianteVon, type Gericht } from './plan'
import type { Bereich, Einheit, Rezept } from './rezept'
import { erkennungMitVorlieben, erstelleVorlieben, vereinheitliche, type Zuordnung } from './zutaten'

/**
 * Was eine Woche auf den gemeinsamen Einkaufszettel bringt. Das wird gespeichert und nicht laufend berechnet,
 * damit sich der Zettel nur ändert, wenn im Wochenplan jemand auf den Knopf tippt.
 */
export interface Zettelposten {
  id: string
  /** Montag der Woche, zu der die Menge gehört. */
  woche: Tag
  gerichtId: string
  /** Titel des Gerichts. */
  titel: string
  /** Wie im Rezept. Vorlieben wendet erst die Anzeige an. */
  name: string
  bereich: Bereich
  /** In g, ml oder der eigenen Einheit. */
  einheit: Einheit
  menge?: number
  /** „geloescht“ heißt: gekauft und von der Liste geräumt. „vorhanden“ heißt: liegt schon im Kühlschrank. */
  status: 'offen' | 'erledigt' | 'geloescht' | 'vorhanden'
  /** Davon ist etwas da, aber die Menge ist unbekannt. */
  nochDa?: boolean
  /** Was dafür im Kühlschrank reserviert wurde. */
  genutzt?: string[]
  /** IDs passender Lebensmittel, die beim Erstellen schon im Kühlschrank lagen. Was später dazukommt, ist wohl der Einkauf. */
  lagSchonDa?: string[]
}

/** Merkt sich, für welchen Plan der Zettel einer Woche erstellt wurde. */
export interface Zettelwoche {
  /** Der Montag der Woche. */
  id: Tag
  /** Je Zutat eine Zeile, die mit dem Kochtag beginnt. */
  plan: string[]
  /** Zutaten, für die der Kühlschrank gebraucht wurde. Bei ihnen zählt auch, was die Tage davor verbrauchen. */
  ausKuehlschrank: string[]
}

export interface Zetteldaten {
  heute: Tag
  gerichte: Gericht[]
  rezepte: Rezept[]
  einstellungen: Einstellungen
  kuehlschrank: Kuehlgut[]
  vorlieben: Vorliebe[]
  zuordnungen: Zuordnung[]
}

interface Bedarf {
  gericht: Gericht
  titel: string
  name: string
  bereich: Bereich
  einheit: Einheit
  menge?: number
}

/** Kleiner Rest vom Rechnen mit Kommazahlen, der nichts bedeutet. */
const KRUEMEL = 1e-6

const istGekauft = (p: Zettelposten) => p.status === 'erledigt' || p.status === 'geloescht'

/** Alles, was von heute bis zum Ende der Woche gekocht wird, in der Reihenfolge der Kochtage. */
function bedarfBis(woche: Tag, d: Zetteldaten): Bedarf[] {
  const rezepte = new Map(d.rezepte.map((r) => [r.id, r]))
  const ende = plusTage(woche, 7)
  return d.gerichte.filter((g) => g.tag >= d.heute && g.tag < ende)
    .sort((a, b) => a.tag.localeCompare(b.tag) || a.id.localeCompare(b.id))
    .flatMap((gericht) => {
      const rezept = rezepte.get(gericht.rezeptId)
      if (!rezept) return []
      const { erwachsene, kinder } = portionenVon(gericht, d.einstellungen)
      // Eine Zutat kann im selben Gericht mehrfach vorkommen, z. B. in der Basis und in der Variante.
      const imGericht = new Map<string, Bedarf>()
      for (const z of berechneZutaten(rezept, erwachsene, kinder, varianteVon(gericht, rezept))) {
        const { menge, einheit } = inGrundeinheit(z.mengeGesamt, z.zutat.einheit)
        const schluessel = `${namensSchluessel(z.zutat.name)}|${einheit}`
        const bisher = imGericht.get(schluessel)?.menge
        imGericht.set(schluessel, {
          gericht, titel: rezept.titel, name: z.zutat.name, bereich: z.zutat.bereich, einheit,
          menge: menge === undefined ? bisher : menge + (bisher ?? 0),
        })
      }
      return [...imGericht.values()]
    })
}

function planstand(bedarf: Bedarf[], woche: Tag, ausKuehlschrank: string[], erkenne: (name: string) => string): string[] {
  return bedarf.filter((b) => b.gericht.tag >= woche || ausKuehlschrank.includes(erkenne(b.name)))
    .map((b) => [b.gericht.tag, namensSchluessel(b.name), b.einheit, b.menge?.toFixed(3) ?? ''].join('|'))
    .sort()
}

/** Hat sich seit dem Erstellen etwas geändert, das diese Woche betrifft? Vergangene Tage zählen nicht mehr. */
export function istVeraltet(stand: Zettelwoche, d: Zetteldaten): boolean {
  const erkenne = erkennungMitVorlieben(d.vorlieben, d.zuordnungen)
  const jetzt = planstand(bedarfBis(stand.id, d), stand.id, stand.ausKuehlschrank, erkenne)
  const damals = stand.plan.filter((zeile) => zeile.slice(0, 10) >= d.heute)
  return jetzt.join('\n') !== damals.join('\n')
}

/** Rechnet aus, was eine Woche neu auf den Zettel bringt und welche ihrer alten Zeilen dafür wegfallen. */
export function berechneZettel(woche: Tag, d: Zetteldaten, alte: Zettelposten[]): { neu: Zettelposten[]; weg: string[]; stand: Zettelwoche } {
  const erkenne = erkennungMitVorlieben(d.vorlieben, d.zuordnungen)
  const bevorzugt = erstelleVorlieben(d.vorlieben)
  const zeile = (name: string) => vereinheitliche(bevorzugt(name))
  const bestand = new Bestand(d.kuehlschrank, erkenne)
  const tagVon = new Map(d.gerichte.map((g) => [g.id, g.tag]))

  // Schon Gekauftes deckt zuerst sein eigenes Gericht. Was übrig ist, hilft den anderen Gerichten dieser Woche.
  const kaeufe = alte.filter(istGekauft).flatMap((p) => {
    const tag = tagVon.get(p.gerichtId)
    // Für ein gekochtes Gericht ist es verbraucht.
    if (tag === undefined ? p.woche !== woche : tag < d.heute) return []
    return [{
      zeile: zeile(p.name), einheit: p.einheit, gerichtId: p.gerichtId, uebrig: tag === undefined || montagVon(tag) === woche,
      rest: p.menge === undefined ? undefined : bestand.verrechneKauf(p.name, p.menge, p.einheit, p.lagSchonDa ?? [], tag ?? d.heute),
    }]
  })

  const bedarf = bedarfBis(woche, d)
  const benutzt = new Set<string>()
  const offen = bedarf.flatMap((b) => {
    // Auch die Tage vor dieser Woche greifen zu, denn sie verbrauchen den Kühlschrank vorher.
    const { fehlt, unklar, genutzt } = bestand.reserviere(bevorzugt(b.name), b.menge, b.einheit, b.gericht.tag)
    if (genutzt.length > 0) benutzt.add(erkenne(b.name))
    return b.gericht.tag < woche ? [] : [{ b, fehlt, unklar, genutzt, gedeckt: false }]
  })
  for (const eigenes of [true, false]) {
    for (const o of offen) {
      for (const k of kaeufe) {
        if (k.zeile !== zeile(o.b.name) || (eigenes ? k.gerichtId !== o.b.gericht.id : !k.uebrig)) continue
        if (o.fehlt === undefined) o.gedeckt = true
        else if (k.rest !== undefined && k.einheit === o.b.einheit) {
          const genommen = Math.min(k.rest, o.fehlt)
          k.rest -= genommen
          o.fehlt -= genommen
          // Die abgehakte Zeile steht schon da und braucht keine zweite unter „Schon im Kühlschrank“.
          if (o.fehlt <= KRUEMEL && (eigenes || genommen > 0)) o.gedeckt = true
        }
      }
    }
  }

  const neu = offen.filter((o) => !o.gedeckt).map(({ b, fehlt, unklar, genutzt }, i): Zettelposten => {
    const vorhanden = fehlt !== undefined && fehlt <= KRUEMEL
    const menge = vorhanden ? b.menge : fehlt
    return {
      // Beginnt mit dem Kochtag, damit die Zeilen in der Reihenfolge der Gerichte gespeichert sind.
      id: `${b.gericht.tag}|${String(i).padStart(3, '0')}|${crypto.randomUUID()}`, woche, gerichtId: b.gericht.id, titel: b.titel, name: b.name, bereich: b.bereich, einheit: b.einheit,
      ...(menge === undefined ? {} : { menge }), status: vorhanden ? 'vorhanden' : 'offen',
      nochDa: !vorhanden && unklar, genutzt,
      lagSchonDa: d.kuehlschrank.filter((k) => !k.rest && erkenne(k.name) === erkenne(b.name)).map((k) => k.id),
    }
  })
  // Ein aus einer anderen Woche hierher verschobenes Gericht nimmt seine offenen Zeilen mit, sonst stünden sie doppelt da.
  const gehoertHierher = (p: Zettelposten) => {
    const tag = tagVon.get(p.gerichtId)
    return p.woche === woche || (tag !== undefined && montagVon(tag) === woche)
  }
  const ausKuehlschrank = [...new Set(offen.map((o) => erkenne(o.b.name)))].filter((s) => benutzt.has(s))
  return {
    neu, weg: alte.filter((p) => !istGekauft(p) && gehoertHierher(p)).map((p) => p.id),
    stand: { id: woche, plan: planstand(bedarf, woche, ausKuehlschrank, erkenne), ausKuehlschrank },
  }
}

const quellen = (d: AppDatenbank) => [d.gerichte, d.rezepte, d.einstellungen, d.kuehlschrank, d.vorlieben, d.zuordnungen]

async function ladeDaten(aktuell: Tag, datenbank: AppDatenbank): Promise<Zetteldaten> {
  return {
    heute: aktuell,
    gerichte: await datenbank.gerichte.toArray(),
    rezepte: await datenbank.rezepte.toArray(),
    einstellungen: await ladeEinstellungen(datenbank),
    kuehlschrank: await datenbank.kuehlschrank.toArray(),
    vorlieben: await datenbank.vorlieben.toArray(),
    zuordnungen: await datenbank.zuordnungen.toArray(),
  }
}

/** Bringt eine Woche auf den Einkaufszettel oder erneuert nur ihren Teil. Mehrfaches Ausführen verdoppelt nichts. */
export async function erstelleZettel(woche: Tag, aktuell: Tag = heute(), datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', [...quellen(datenbank), datenbank.zettel, datenbank.zettelwochen], async () => {
    const { neu, weg, stand } = berechneZettel(woche, await ladeDaten(aktuell, datenbank), await datenbank.zettel.toArray())
    await datenbank.zettel.bulkDelete(weg)
    await datenbank.zettel.bulkAdd(neu)
    await datenbank.zettelwochen.put(stand)
  })
}

export interface Zettelstand {
  /** So viele Gerichte sind in dieser Woche ab heute geplant. */
  geplant: number
  stand: 'fehlt' | 'aktuell' | 'veraltet'
}

export async function ladeZettelstand(woche: Tag, aktuell: Tag = heute(), datenbank: AppDatenbank = db): Promise<Zettelstand> {
  const [d, stand] = await Promise.all([ladeDaten(aktuell, datenbank), datenbank.zettelwochen.get(woche)])
  return {
    geplant: d.gerichte.filter((g) => g.tag >= aktuell && montagVon(g.tag) === woche).length,
    stand: !stand ? 'fehlt' : istVeraltet(stand, d) ? 'veraltet' : 'aktuell',
  }
}

/** Das Häkchen von früher, als die Einkaufsliste noch laufend aus dem Wochenplan entstand. */
export interface AltesHaekchen {
  /** Gericht, Namensschlüssel und Einheit, mit „|“ getrennt. */
  id: string
  gerichtId: string
  menge?: number
  geloescht?: boolean
}

/** Übernimmt frühere Häkchen, damit schon Gekauftes nicht noch einmal auf den Zettel kommt. */
export function ausHaekchen(haekchen: AltesHaekchen[], gerichte: Gericht[], rezepte: Rezept[], aktuell: Tag = heute()): Zettelposten[] {
  return haekchen.flatMap((h): Zettelposten[] => {
    const gericht = gerichte.find((g) => g.id === h.gerichtId)
    const rezept = rezepte.find((r) => r.id === gericht?.rezeptId)
    const [, schluessel, einheit] = h.id.split('|')
    const zutat = rezept && alleZutaten([rezept]).find((z) => namensSchluessel(z.name) === schluessel)
    if (!gericht || !rezept || !zutat) return []
    return [{
      id: h.id, woche: montagVon(gericht.tag), gerichtId: gericht.id, titel: rezept.titel, name: zutat.name, bereich: zutat.bereich,
      einheit: (einheit ?? '') as Einheit, ...(h.menge === undefined ? {} : { menge: h.menge }),
      // Was schon gekocht ist, stand bisher nicht mehr auf der Liste und soll auch jetzt nicht auftauchen.
      status: h.geloescht || gericht.tag < aktuell ? 'geloescht' : 'erledigt',
    }]
  })
}
