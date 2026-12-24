import { db, type AppDatenbank } from './db'
import { ladeEinstellungen } from './einstellungen'
import { erinnereSpaeter } from './sicherung'
import type { Bereich, Einheit, RezeptInhalt, Zutat, ZutatOhneId } from './rezept'

const OG = 'Obst und Gemüse', KR = 'Kühlregal', TK = 'Tiefkühlung', TW = 'Trockenwaren', GO = 'Gewürze und Öle', BB = 'Brot und Backwaren'

function dazu(name: string, menge: number | undefined, einheit: Einheit, bereich: Bereich): ZutatOhneId {
  return menge === undefined ? { name, einheit, bereich } : { name, menge, einheit, bereich }
}
function z(nr: number, ...angaben: Parameters<typeof dazu>): Zutat {
  return { id: `z${nr}`, ...dazu(...angaben) }
}

/** Selbst formulierte Startrezepte. Sie lassen sich wie alle anderen ändern und löschen. */
export const GRUNDSTOCK: RezeptInhalt[] = [
  {
    titel: 'Linsenbolognese', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 35, tags: ['Nudeln', 'schnell'],
    zutaten: [
      z(1, 'Nudeln', 400, 'g', TW), z(2, 'Rote Linsen', 200, 'g', TW), z(3, 'Passierte Tomaten', 500, 'ml', TW),
      z(4, 'Karotten', 2, 'Stück', OG), z(5, 'Zwiebeln', 1, 'Stück', OG), z(6, 'Olivenöl', 2, 'EL', GO),
      z(7, 'Oregano', 1, 'TL', GO), z(8, 'Salz', undefined, '', GO),
    ],
    schritte: [
      'Zwiebel und Karotten fein würfeln und im Öl etwa 5 Minuten anbraten.',
      'Linsen, Tomaten, Oregano und etwas Wasser zugeben. Etwa 15 Minuten köcheln, bis die Linsen weich sind.',
      'Inzwischen die Nudeln kochen. Die Soße mit Salz abschmecken und dazu servieren.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Hackfleisch', 200, 'g', KR)], weglassen: [], ersetzen: [],
      hinweise: 'Soße für die Kinder abnehmen und pürieren. Hack separat gut durchbraten und nur dort untermischen.',
    }],
  },
  {
    titel: 'Kichererbsen-Curry', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 30, tags: ['Reis', 'schnell'],
    zutaten: [
      z(1, 'Reis', 300, 'g', TW), z(2, 'Kichererbsen', 2, 'Dose', TW), z(3, 'Kokosmilch', 400, 'ml', TW),
      z(4, 'Süßkartoffeln', 400, 'g', OG), z(5, 'Blattspinat', 150, 'g', OG), z(6, 'Zwiebeln', 1, 'Stück', OG),
      z(7, 'Currypulver, mild', 1, 'EL', GO), z(8, 'Rapsöl', 1, 'EL', GO), z(9, 'Salz', undefined, '', GO),
    ],
    schritte: [
      'Reis nach Packung kochen. Zwiebel und Süßkartoffeln würfeln.',
      'Zwiebel im Öl glasig braten, Currypulver kurz mitrösten. Süßkartoffeln und Kokosmilch zugeben und 12 Minuten köcheln.',
      'Kichererbsen abgießen und mit dem Spinat unterrühren. 3 Minuten ziehen lassen und salzen.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Hähnchenbrust', 250, 'g', KR)], weglassen: ['z5'], ersetzen: [],
      hinweise: 'Die Kinderportion abnehmen, bevor der Spinat hineinkommt. Hähnchen in Streifen vollständig durchbraten und dazugeben.',
    }],
  },
  {
    titel: 'Chili sin Carne', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 40, tags: ['Eintopf', 'zum Einfrieren'],
    zutaten: [
      z(1, 'Kidneybohnen', 2, 'Dose', TW), z(2, 'Mais', 1, 'Dose', TW), z(3, 'Gehackte Tomaten', 2, 'Dose', TW),
      z(4, 'Paprika', 2, 'Stück', OG), z(5, 'Zwiebeln', 1, 'Stück', OG), z(6, 'Tomatenmark', 2, 'EL', TW),
      z(7, 'Paprikapulver, edelsüß', 1, 'EL', GO), z(8, 'Kreuzkümmel', 1, 'TL', GO), z(9, 'Rapsöl', 2, 'EL', GO),
      z(10, 'Reis', 250, 'g', TW),
    ],
    schritte: [
      'Zwiebel und Paprika würfeln und im Öl anbraten. Tomatenmark und Gewürze kurz mitrösten.',
      'Tomaten zugeben und 15 Minuten offen köcheln. Den Reis kochen.',
      'Bohnen und Mais abgießen, unterrühren und 5 Minuten heiß werden lassen.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Geriebener Käse', 80, 'g', KR)], weglassen: [], ersetzen: [],
      hinweise: 'Einen Teil der Soße vor den Bohnen pürieren. Schärfe erst am Schluss nur in den eigenen Teller geben.',
    }],
  },
  {
    titel: 'Ofenkartoffeln mit Kräuterdip', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 45, tags: ['Kartoffeln', 'Ofen'],
    zutaten: [
      z(1, 'Kartoffeln', 1.2, 'kg', OG), z(2, 'Brokkoli', 500, 'g', OG), z(3, 'Sojajoghurt, ungesüßt', 400, 'g', KR),
      z(4, 'Schnittlauch', 1, 'Bund', OG), z(5, 'Zitronen', 0.5, 'Stück', OG), z(6, 'Olivenöl', 3, 'EL', GO),
      z(7, 'Salz', undefined, '', GO),
    ],
    schritte: [
      'Ofen auf 200 °C Umluft vorheizen. Kartoffeln in Spalten schneiden, mit zwei Dritteln des Öls und Salz mischen und 20 Minuten backen.',
      'Brokkoli in Röschen teilen, mit dem übrigen Öl mischen, dazulegen und weitere 15 Minuten backen.',
      'Joghurt mit Schnittlauch, Zitronensaft und Salz verrühren und dazu servieren.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [], weglassen: ['z4'],
      ersetzen: [{ id: 'z3', durch: dazu('Kräuterquark', 400, 'g', KR) }],
      hinweise: 'Den Brokkoli knusprig rösten und als kleine Bäumchen zum Dippen anbieten.',
    }],
  },
  {
    titel: 'Bunte Reispfanne mit Räuchertofu', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 30, tags: ['Reis', 'Resteküche'],
    zutaten: [
      z(1, 'Reis', 300, 'g', TW), z(2, 'Räuchertofu', 300, 'g', KR), z(3, 'Erbsen', 200, 'g', TK),
      z(4, 'Karotten', 3, 'Stück', OG), z(5, 'Lauchzwiebeln', 1, 'Bund', OG), z(6, 'Sojasoße', 4, 'EL', TW),
      z(7, 'Rapsöl', 2, 'EL', GO),
    ],
    schritte: [
      'Reis kochen oder gut gekühlten Reis vom Vortag nehmen.',
      'Tofu und Karotten klein würfeln und im Öl knusprig braten. Erbsen 4 Minuten mitbraten.',
      'Reis und Lauchzwiebeln zugeben, gut durcherhitzen und mit Sojasoße würzen.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Eier', 4, 'Stück', KR)], weglassen: ['z5'], ersetzen: [],
      hinweise: 'Die Eier in einer zweiten Pfanne stocken lassen und unter die Kinderportion heben.',
    }],
  },
  {
    titel: 'Kartoffel-Lauch-Suppe', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 35, tags: ['Suppe', 'zum Einfrieren'],
    zutaten: [
      z(1, 'Kartoffeln', 800, 'g', OG), z(2, 'Lauch', 2, 'Stück', OG), z(3, 'Karotten', 2, 'Stück', OG),
      z(4, 'Gemüsebrühe', 1, 'l', TW), z(5, 'Hafersahne', 200, 'ml', KR), z(6, 'Rapsöl', 1, 'EL', GO),
      z(7, 'Brot', 4, 'Scheibe', BB),
    ],
    schritte: [
      'Gemüse waschen, klein schneiden und im Öl 5 Minuten andünsten.',
      'Brühe zugießen und etwa 20 Minuten köcheln, bis die Kartoffeln weich sind.',
      'Hafersahne zugeben, fein pürieren und mit Brot servieren.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Wiener Würstchen', 4, 'Stück', KR)], weglassen: [], ersetzen: [],
      hinweise: 'Würstchen klein schneiden, für kleine Kinder zuerst längs vierteln, und in der Kinderportion erwärmen.',
    }],
  },
  {
    titel: 'Wraps mit schwarzen Bohnen', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 25, tags: ['schnell', 'aus der Hand'],
    zutaten: [
      z(1, 'Weizentortillas', 8, 'Stück', BB), z(2, 'Schwarze Bohnen', 2, 'Dose', TW), z(3, 'Mais', 1, 'Dose', TW),
      z(4, 'Avocados', 2, 'Stück', OG), z(5, 'Tomaten', 3, 'Stück', OG), z(6, 'Salat', 1, 'Stück', OG),
      z(7, 'Limetten', 1, 'Stück', OG), z(8, 'Paprikapulver, edelsüß', 1, 'TL', GO),
    ],
    schritte: [
      'Bohnen und Mais abgießen und mit Paprikapulver in der Pfanne erwärmen.',
      'Avocados mit Limettensaft zerdrücken. Tomaten und Salat klein schneiden.',
      'Tortillas kurz erwärmen, alles auf den Tisch stellen und jeder füllt selbst.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [dazu('Geriebener Käse', 150, 'g', KR)], weglassen: ['z6'], ersetzen: [],
      hinweise: 'Wraps mit Käse zusammenklappen und in der Pfanne rösten, bis der Käse schmilzt.',
    }],
  },
  {
    titel: 'Nudeln mit Paprika-Cashew-Soße', ernaehrung: 'vegan', portionen: 4, dauerMinuten: 30, tags: ['Nudeln', 'schnell'],
    zutaten: [
      z(1, 'Nudeln', 400, 'g', TW), z(2, 'Rote Paprika', 3, 'Stück', OG), z(3, 'Cashewkerne', 100, 'g', TW),
      z(4, 'Knoblauch', 1, 'Zehe', OG), z(5, 'Tomatenmark', 2, 'EL', TW), z(6, 'Zucchini', 1, 'Stück', OG),
      z(7, 'Olivenöl', 2, 'EL', GO), z(8, 'Salz', undefined, '', GO),
    ],
    schritte: [
      'Paprika grob schneiden und mit Knoblauch in der Hälfte des Öls weich braten. Nudeln kochen.',
      'Paprika, Cashewkerne, Tomatenmark und etwas Nudelwasser sehr fein pürieren und salzen.',
      'Zucchini in Scheiben im übrigen Öl braten und mit Soße und Nudeln servieren.',
    ],
    varianten: [{
      name: 'Kinder', hinzufuegen: [], weglassen: ['z6'], ersetzen: [],
      hinweise: 'Die Soße ist schon ganz glatt. Die gebratene Zucchini nur auf den eigenen Teller geben.',
    }],
  },
  {
    titel: 'Pfannkuchen mit Apfelmus', ernaehrung: 'vegetarisch', portionen: 4, dauerMinuten: 30, tags: ['süß', 'Lieblingsessen'],
    zutaten: [
      z(1, 'Mehl', 300, 'g', TW), z(2, 'Milch', 500, 'ml', KR), z(3, 'Eier', 3, 'Stück', KR),
      z(4, 'Apfelmus', 1, 'Glas', TW), z(5, 'Rapsöl', 3, 'EL', GO), z(6, 'Salz', 1, 'Prise', GO),
    ],
    schritte: [
      'Mehl, Milch, Eier und Salz glatt rühren und 10 Minuten quellen lassen.',
      'Pfannkuchen nacheinander in wenig Öl goldbraun backen.',
      'Mit Apfelmus servieren.',
    ],
    varianten: [],
  },
  {
    titel: 'Fischstäbchen mit Kartoffelpüree', ernaehrung: 'omni', portionen: 4, dauerMinuten: 35, tags: ['Kartoffeln', 'Lieblingsessen'],
    zutaten: [
      z(1, 'Fischstäbchen', 20, 'Stück', TK), z(2, 'Kartoffeln', 1, 'kg', OG), z(3, 'Erbsen', 300, 'g', TK),
      z(4, 'Milch', 200, 'ml', KR), z(5, 'Butter', 30, 'g', KR), z(6, 'Salz', undefined, '', GO),
    ],
    schritte: [
      'Kartoffeln schälen, würfeln und in Salzwasser etwa 20 Minuten weich kochen.',
      'Fischstäbchen nach Packung im Ofen backen. Erbsen 5 Minuten kochen.',
      'Kartoffeln abgießen, mit warmer Milch und Butter zerstampfen und salzen.',
    ],
    varianten: [],
  },
]

/** Legt die Startrezepte genau einmal an, auch wenn die App schon vor Etappe 2 installiert war. */
export async function ladeGrundstock(datenbank: AppDatenbank = db, jetzt = new Date()): Promise<void> {
  await datenbank.transaction('rw', datenbank.einstellungen, datenbank.rezepte, async () => {
    const e = await ladeEinstellungen(datenbank)
    if (e.grundstockGeladen) return
    const zeit = jetzt.toISOString()
    await datenbank.rezepte.bulkPut(
      GRUNDSTOCK.map((r, i) => ({ ...r, id: `grundstock-${i + 1}`, erstelltAm: zeit, geaendertAm: zeit })))
    await datenbank.einstellungen.put({ ...e, grundstockGeladen: true })
    await erinnereSpaeter(14, datenbank, jetzt)
  })
}
