import { db, type AppDatenbank } from './db'

/**
 * Erkennt, ob zwei Namen dieselbe Zutat meinen, z. B. „Tomatensoße“ im Kühlschrank und „Passierte Tomaten“ im Rezept.
 * Verglichen werden immer ganze Namen, nie Wortteile. Im Zweifel gilt: lieber kein Treffer als ein falscher.
 */

/**
 * Gruppen gleichwertiger Zutaten, dazu Mehrzahlformen, die sich nicht aus einer Regel ergeben.
 * Jeder Name darf nur einmal vorkommen. Veganes und nicht Veganes nie in dieselbe Gruppe schreiben.
 */
export const GLEICHWERTIG: string[] = [
  // Tomaten
  'Tomatensoße, Passierte Tomaten, Passata, Tomatenpassata, Tomatensugo',
  'Gehackte Tomaten, Stückige Tomaten, Dosentomaten, Tomatenstücke',
  'Cherrytomaten, Kirschtomaten, Cocktailtomaten',
  // Gemüse
  'Karotten, Möhren, Mohrrüben',
  'Kartoffeln, Festkochende Kartoffeln, Vorwiegend festkochende Kartoffeln, Mehligkochende Kartoffeln',
  'Paprika, Paprikas, Paprikaschote, Rote Paprika, Gelbe Paprika, Grüne Paprika, Rote Paprikaschote, Gelbe Paprikaschote',
  'Zwiebeln, Rote Zwiebeln, Gemüsezwiebeln',
  'Frühlingszwiebeln, Lauchzwiebeln',
  'Lauch, Porree',
  'Gurke, Salatgurke',
  'Saure Gurken, Gewürzgurken, Essiggurken',
  'Rotkohl, Blaukraut',
  'Stangensellerie, Staudensellerie',
  'Sellerie, Knollensellerie',
  'Kürbis, Kürbisse',
  'Hokkaido, Hokkaidokürbis',
  'Butternut, Butternutkürbis',
  'Champignon, Champignons',
  'Pilz, Pilze',
  'Knoblauch, Knoblauchzehe',
  'Spinat, Blattspinat',
  'Grüne Bohnen, Buschbohnen',
  // Obst
  'Apfel, Äpfel',
  'Avocado, Avocados',
  'Mango, Mangos',
  'Kiwi, Kiwis',
  'Pfirsich, Pfirsiche',
  'Blaubeeren, Heidelbeeren',
  'Trauben, Weintrauben',
  'Pflaumen, Zwetschgen',
  'Apfelmus, Apfelmark',
  // Milchprodukte und Eier
  'Milch, Kuhmilch, Vollmilch, Frischmilch, Fettarme Milch, H-Milch, Laktosefreie Milch',
  'Sahne, Schlagsahne',
  'Joghurt, Naturjoghurt',
  'Quark, Magerquark, Speisequark',
  'Geriebener Käse, Reibekäse, Streukäse',
  'Feta, Schafskäse',
  'Ei, Eier, Hühnereier',
  // Pflanzliche Alternativen
  'Hafermilch, Haferdrink',
  'Sojamilch, Sojadrink',
  'Mandelmilch, Mandeldrink',
  'Reismilch, Reisdrink',
  'Hafersahne, Hafercuisine',
  'Sojasahne, Sojacuisine',
  'Tofu, Naturtofu',
  'Veganer Reibekäse, Veganer geriebener Käse, Veganer Streukäse',
  'Vegane Mayo, Vegane Mayonnaise',
  // Fleisch und Fisch
  'Hackfleisch, Hack, Gemischtes Hackfleisch, Rinderhackfleisch, Rinderhack',
  'Hähnchenbrust, Hähnchenbrustfilet, Hähnchenfilet',
  'Wiener, Wiener Würstchen',
  'Lachs, Lachsfilet',
  // Trockenwaren und Würze
  'Nudeln, Pasta, Spaghetti, Penne, Fusilli, Farfalle, Makkaroni, Rigatoni, Tagliatelle',
  'Reis, Basmatireis, Jasminreis, Langkornreis',
  'Mehl, Weizenmehl',
  'Semmelbrösel, Paniermehl',
  'Gemüsebrühe, Gemüsefond',
  'Mayonnaise, Mayo',
  'Tortillas, Weizentortillas, Wraps',
]

/** Weist auf Pflanzliches hin. So ein Zusatz in Klammern bleibt erhalten, damit „Milch (Hafer)“ nicht zu Milch wird. */
const PFLANZLICH = /vegan|vegetarisch|veggie|pflanz|soja|hafer|mandel|reis|kokos|cashew|erbsen/

/** Vereinheitlicht die Schreibweise: Groß und klein, Leerzeichen, Klammern, Einzahl und Mehrzahl. */
export function vereinheitliche(name: string): string {
  const klein = name.toLocaleLowerCase('de').replace(/ß/g, 'ss').replace(/sauce/g, 'sosse')
    .replace(/[èéê]/g, 'e').replace(/î/g, 'i')
    .replace(/\(([^)]*)\)/g, (_, zusatz: string) => (PFLANZLICH.test(zusatz) ? ` ${zusatz}` : ' '))
  // „Butter (vegan)“ und „Vegane Butter“ sind dasselbe, „Butter“ nicht.
  const ohne = klein.replace(/\bvegane?[mnrs]?\b/g, ' ')
  const kern = ohne.replace(/[\s,.-]+/g, '')
  return (ohne === klein ? '' : 'vegan ') + (kern.length > 4 ? kern.replace(/n$/, '') : kern)
}

/** Vom Benutzer festgelegt: Diese beiden Namen meinen dasselbe. */
export interface Zuordnung {
  /** Ergibt sich aus beiden Namen, damit es keine doppelt gibt. */
  id: string
  a: string
  b: string
}

/** Liefert zu einem Namen einen Schlüssel. Gleicher Schlüssel heißt gleiche Zutat. */
export type Erkennung = (name: string) => string

export function erstelleErkennung(eigene: Pick<Zuordnung, 'a' | 'b'>[] = []): Erkennung {
  // Jeder Name zeigt auf einen Vertreter seiner Gruppe. Wer auf niemanden zeigt, vertritt sich selbst.
  const vertreter = new Map<string, string>()
  const finde = (schluessel: string): string => {
    let s = schluessel
    for (let v = vertreter.get(s); v !== undefined; v = vertreter.get(s)) s = v
    return s
  }
  const verbinde = (a: string, b: string) => {
    const [x, y] = [finde(vereinheitliche(a)), finde(vereinheitliche(b))]
    if (x !== y) vertreter.set(y, x)
  }
  for (const gruppe of GLEICHWERTIG) {
    const [erster, ...weitere] = gruppe.split(', ')
    for (const name of weitere) verbinde(erster!, name)
  }
  for (const { a, b } of eigene) if (vereinheitliche(a) && vereinheitliche(b)) verbinde(a, b)
  return (name) => finde(vereinheitliche(name))
}

/** Ersetzt einen Namen durch die Vorliebe dafür. Sie gilt nur für genau diese Zutat, nicht für Gleichwertiges. */
export function erstelleVorlieben(vorlieben: { von: string; zu: string }[]): (name: string) => string {
  const ziele = new Map(vorlieben.map((v) => [vereinheitliche(v.von), v.zu]))
  return (name) => ziele.get(vereinheitliche(name)) ?? name
}

/** Die eine Erkennung für Vorschläge und Einkaufsliste: Werden Nudeln zu Vollkornnudeln, zählen die Vollkornnudeln. */
export function erkennungMitVorlieben(vorlieben: { von: string; zu: string }[], zuordnungen?: Zuordnung[]): Erkennung {
  const erkenne = erstelleErkennung(zuordnungen)
  const bevorzugt = erstelleVorlieben(vorlieben)
  return (name) => erkenne(bevorzugt(name))
}

/** Tierisches, das nie mit einem pflanzlichen Ersatz gleichgesetzt werden darf. */
const TIERISCH = [
  'Milch', 'Buttermilch', 'Sahne', 'Kochsahne', 'Saure Sahne', 'Schmand', 'Crème fraîche', 'Joghurt', 'Quark', 'Butter', 'Käse',
  'Geriebener Käse', 'Frischkäse', 'Mozzarella', 'Parmesan', 'Feta', 'Ei', 'Mayonnaise', 'Remoulade', 'Hackfleisch', 'Wurst',
  'Aufschnitt', 'Wiener', 'Bratwurst', 'Schnitzel', 'Hähnchenbrust', 'Lachs', 'Fischstäbchen',
]
const ERSATZ = /^(vegan |vegetarisch|veggie|pflanzen)|^(hafer|soja|mandel|reis|cashew|kokos)(milch|drink|sahne|cuisine|joghurt|quark)|tofu/

function mischtPflanzlichUndTierisch(eigene: Pick<Zuordnung, 'a' | 'b'>[]): boolean {
  const erkenne = erstelleErkennung(eigene)
  const tierisch = new Set(TIERISCH.map(erkenne))
  // Auch über Umwege: Ist Hafermilch = Oatly, darf Oatly nicht auch noch Milch sein.
  return [...GLEICHWERTIG.flatMap((g) => g.split(', ')), ...eigene.flatMap((z) => [z.a, z.b])]
    .some((name) => ERSATZ.test(vereinheitliche(name)) && tierisch.has(erkenne(name)))
}

/** Merkt sich, dass zwei Namen dasselbe meinen. Geht das nicht, kommt der Grund zurück. */
export async function speichereZuordnung(a: string, b: string, datenbank: AppDatenbank = db): Promise<string | undefined> {
  const neu: Zuordnung = { id: [a, b].map(vereinheitliche).sort().join('|'), a: a.trim(), b: b.trim() }
  if (!vereinheitliche(a) || !vereinheitliche(b)) return 'Bitte gib zwei Zutaten an.'
  return datenbank.transaction('rw', datenbank.zuordnungen, async () => {
    const eigene = await datenbank.zuordnungen.toArray()
    const erkenne = erstelleErkennung(eigene)
    if (erkenne(a) === erkenne(b)) return 'Das weiß die App schon.'
    if (mischtPflanzlichUndTierisch([...eigene, neu])) return 'Pflanzliches und Tierisches setzt die App nicht gleich.'
    await datenbank.zuordnungen.add(neu)
    return undefined
  })
}
