import { db, type AppDatenbank } from './db'
import { namensSchluessel } from './einkauf'
import type { Bereich } from './rezept'

/** Etwas, das ohne Rezept im Haus sein soll. */
export interface Vorratsartikel {
  id: string
  name: string
  bereich: Bereich
  /** Fehlt, solange genug da ist. „erledigt“ heißt: auf der Einkaufsliste abgehakt. */
  einkauf?: 'offen' | 'erledigt'
}

const TW = 'Trockenwaren', GO = 'Gewürze und Öle', GE = 'Getränke'

/**
 * Die festen Artikel im Vorratsregal, nach Themen. Diese Liste ist maßgeblich:
 * Nach einer Änderung hier übernimmt die App sie beim nächsten Start. Selbst angelegte Artikel bleiben erhalten.
 */
export const VORRATSREGAL: { gruppe: string; artikel: [name: string, bereich: Bereich][] }[] = [
  { gruppe: 'Frühstück', artikel: [['Früchtemüsli', TW], ['Haferflocken', TW], ['Kindermüsli', TW]] },
  {
    gruppe: 'Nudeln, Reis und Getreide',
    artikel: [['Couscous', TW], ['Nudeln', TW], ['Quinoa', TW], ['Reis', TW], ['Spaghetteria', TW], ['Vollkornnudeln', TW]],
  },
  {
    gruppe: 'Hülsenfrüchte',
    artikel: [['Berglinsen', TW], ['Kichererbsen', TW], ['Kidneybohnen', TW], ['Rote Linsen', TW], ['Schwarze Bohnen', TW]],
  },
  {
    gruppe: 'Backen',
    artikel: [
      ['Hartweizengrieß', TW], ['Puderzucker', TW], ['Semmelbrösel', TW], ['Speisestärke', TW], ['Vollkornmehl', TW],
      ['Weizenmehl', TW], ['Zucker', TW],
    ],
  },
  { gruppe: 'Tomaten und Soßen', artikel: [['Pesto', TW], ['Stückige Tomaten', TW], ['Tomatenmark', TW], ['Tomatensoße', TW]] },
  {
    gruppe: 'Öl und Würze',
    artikel: [
      ['Hefeflocken', TW], ['Olivenöl', GO], ['Rapsöl', GO], ['Remoulade (vegan)', TW], ['Senf', TW], ['Sojasoße', TW],
    ],
  },
  { gruppe: 'Gläser und Dosen', artikel: [['Apfelmus', TW], ['Saure Gurken', TW], ['Thunfisch', TW]] },
  { gruppe: 'Getränke', artikel: [['H-Milch', TW], ['Orangentee', GE], ['Sojamilch', TW]] },
]

const FEST = 'regal-'
const festeId = (name: string) => FEST + namensSchluessel(name)

/** Feste Artikel stehen im Code und lassen sich in der App nicht ändern. */
export const istFest = (artikel: Vorratsartikel) => artikel.id.startsWith(FEST)

/** Ordnet Artikel nach Themen, darin alphabetisch. Selbst angelegte stehen am Schluss. */
export function gruppiere(vorrat: Vorratsartikel[]): { gruppe: string; artikel: Vorratsartikel[] }[] {
  const sortiert = [...vorrat].sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return [
    ...VORRATSREGAL.map(({ gruppe, artikel }) => {
      const ids = new Set(artikel.map(([name]) => festeId(name)))
      return { gruppe, artikel: sortiert.filter((v) => ids.has(v.id)) }
    }),
    { gruppe: 'Eigene Artikel', artikel: sortiert.filter((v) => !istFest(v)) },
  ].filter((g) => g.artikel.length > 0)
}

/** Bringt die festen Artikel auf den Stand der Liste im Code. Läuft bei jedem Start und ändert nur, was abweicht. */
export async function gleicheVorratAb(datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.vorrat, async () => {
    const vorhanden = await datenbank.vorrat.toArray()
    const soll = new Map(VORRATSREGAL.flatMap((g) => g.artikel).map(([name, bereich]) => [festeId(name), { name, bereich }]))
    const ueberholt = vorhanden.filter((v) =>
      // „vorrat-1“ bis „vorrat-8“ waren die Startartikel, bevor es die Liste gab.
      /^vorrat-\d+$/.test(v.id) || (istFest(v) ? !soll.has(v.id) : soll.has(festeId(v.name))))
    await datenbank.vorrat.bulkDelete(ueberholt.map((v) => v.id))
    for (const [id, { name, bereich }] of soll) {
      const alt = vorhanden.find((v) => v.id === id)
      if (alt && alt.name === name && alt.bereich === bereich) continue
      // War derselbe Artikel vorher selbst angelegt, bleibt er auf der Einkaufsliste.
      const einkauf = (alt ?? ueberholt.find((v) => festeId(v.name) === id))?.einkauf
      await datenbank.vorrat.put({ id, name, bereich, ...(einkauf ? { einkauf } : {}) })
    }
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
