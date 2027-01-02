import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import {
  alsText, berechneEinkaufsliste, ergaenzeEintrag, hakeAb, listentitel, loescheErledigte, namensSchluessel, speichereVorliebe, type Posten,
} from './einkauf'
import { GRUNDSTOCK } from './grundstock'
import { aendereGericht, planeGericht, streicheGericht, verschiebeGerichte, type FuerWen } from './plan'
import type { Bereich, Einheit, Rezept, Variante, ZutatOhneId } from './rezept'
import { loescheRezept } from './rezepte'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'
import { erstelleZettel } from './zettel'
import { VORRATSREGAL, gleicheVorratAb, gruppiere, setzeFastLeer, speichereVorrat } from './vorrat'

const MO = '2026-12-28'
const DI = '2026-12-29'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test-einkauf') })
afterEach(async () => { await datenbank.delete() })

const zutat = (name: string, menge?: number, einheit: Einheit = '', bereich: Bereich = 'Trockenwaren'): ZutatOhneId =>
  ({ name, einheit, bereich, ...(menge === undefined ? {} : { menge }) })

/** Ein Rezept für 2,5 Portionen. Für alle gekocht, bleiben die Mengen also gleich. */
async function rezept(id: string, zutaten: ZutatOhneId[], varianten: Partial<Variante>[] = []) {
  const zeit = '2026-12-25T12:00:00.000Z'
  const r: Rezept = {
    id, titel: id, ernaehrung: 'vegan', portionen: 2.5, tags: [], schritte: [], erstelltAm: zeit, geaendertAm: zeit,
    zutaten: zutaten.map((z, i) => ({ id: `z${i + 1}`, ...z })),
    varianten: varianten.map((v) => ({ name: 'Kinder', hinzufuegen: [], weglassen: [], ersetzen: [], hinweise: '', ...v })),
  }
  await datenbank.rezepte.put(r)
}
const plane = (tag: string, id: string, fuer: FuerWen = 'alle') => planeGericht(tag, id, fuer, datenbank)
const gerichtId = async (rezeptId: string) => (await datenbank.gerichte.filter((g) => g.rezeptId === rezeptId).first())!.id
/** Der Zettel, wie er gerade ist. */
const zettel = async () => berechneEinkaufsliste({
  zettel: await datenbank.zettel.toArray(), vorlieben: await datenbank.vorlieben.toArray(),
  vorrat: await datenbank.vorrat.toArray(), eintraege: await datenbank.eintraege.toArray(),
})
/** Der Zettel, nachdem im Wochenplan auf den Knopf getippt wurde. */
const liste = async (woche = MO) => {
  await erstelleZettel(woche, MO, datenbank)
  return zettel()
}
const zeilen = (posten: Posten[]) => alsText(posten).split('\n').filter(Boolean)
const offen = async () => zeilen((await liste()).offen)

describe('Zusammenrechnen', () => {
  it('addiert über verträgliche Einheiten und Schreibweisen', async () => {
    await rezept('a', [zutat('Kartoffeln', 1.2, 'kg'), zutat('Milch', 200, 'ml'), zutat('Zwiebel', 1, 'Stück')])
    await rezept('b', [zutat('kartoffeln ', 300, 'g'), zutat('Milch', 1, 'l'), zutat('Zwiebeln', 1, 'Stück')])
    await plane(MO, 'a')
    await plane(DI, 'b')
    expect(await offen()).toEqual(['Kartoffeln, 1,5 kg', 'Milch, 1,2 l', 'Zwiebel, 2 Stück'])
  })
  it('lässt Unverträgliches in einer Zeile nebeneinander stehen', async () => {
    await rezept('a', [zutat('Karotten', 2, 'Stück'), zutat('Salz')])
    await rezept('b', [zutat('Karotten', 500, 'g'), zutat('Salz')])
    await plane(MO, 'a')
    await plane(DI, 'b')
    expect(await offen()).toEqual(['Karotten, 2 Stück + 500 g', 'Salz'])
  })
  it('rundet ganze Dinge erst nach dem Zusammenrechnen auf', async () => {
    await rezept('a', [zutat('Mais', 0.6, 'Dose'), zutat('Öl', 1.5, 'EL')])
    await rezept('b', [zutat('Mais', 0.6, 'Dose')])
    await plane(MO, 'a')
    await plane(DI, 'b')
    expect(await offen()).toEqual(['Mais, 2 Dose', 'Öl, 1½ EL'])
  })
  it('sortiert nach Bereichen im Laden', async () => {
    await rezept('a', [zutat('Reis', 1, 'kg'), zutat('Tofu', 1, 'Stück', 'Kühlregal'), zutat('Lauch', 1, 'Stück', 'Obst und Gemüse')])
    await plane(MO, 'a')
    expect((await liste()).offen.map((p) => p.name)).toEqual(['Lauch', 'Tofu', 'Reis'])
  })
  it('hält verschiedene Zutaten auseinander', () => {
    const namen = [...new Set(GRUNDSTOCK.flatMap((r) => r.zutaten.map((z) => z.name)))]
    expect(new Set(namen.map(namensSchluessel)).size).toBe(namen.length)
    expect(namensSchluessel('Milch')).not.toBe(namensSchluessel('Hafermilch'))
  })
})

describe('Varianten und Esser', () => {
  beforeEach(() => rezept('a', [zutat('Nudeln', 250, 'g'), zutat('Spinat', 100, 'g')], [
    { hinzufuegen: [zutat('Hack', 100, 'g'), zutat('Nudeln', 50, 'g')], weglassen: ['z2'] },
  ]))
  it('nimmt die Kinder-Variante mit', async () => {
    await plane(MO, 'a')
    // Die Kinder essen 1,5 von 2,5 Portionen, den Spinat gibt es nur für mich.
    expect(await offen()).toEqual(['Hack, 60 g', 'Nudeln, 280 g', 'Spinat, 40 g'])
  })
  it('kann die Variante abwählen', async () => {
    await plane(MO, 'a')
    await aendereGericht(await gerichtId('a'), { variante: '' }, datenbank)
    expect(await offen()).toEqual(['Nudeln, 250 g', 'Spinat, 100 g'])
  })
  it('rechnet nur für die, die mitessen', async () => {
    await plane(MO, 'a', 'ich')
    expect(await offen()).toEqual(['Nudeln, 100 g', 'Spinat, 40 g'])
  })
})

it('schreibt das Datum in den Titel', () => {
  expect([listentitel('2026-12-25'), listentitel('2027-01-04')]).toEqual(['Einkaufsliste 25.12.26', 'Einkaufsliste 04.01.27'])
})

it('ersetzt nach Vorliebe und rechnet danach zusammen', async () => {
  await rezept('a', [zutat('Nudeln', 250, 'g')])
  await rezept('b', [zutat('Vollkornnudeln', 250, 'g')])
  await plane(MO, 'a')
  await plane(DI, 'b')
  await speichereVorliebe(' nudeln ', 'Vollkornnudeln', datenbank)
  expect(await offen()).toEqual(['Vollkornnudeln, 500 g'])
})

describe('Abhaken', () => {
  beforeEach(async () => {
    await rezept('a', [zutat('Reis', 200, 'g')])
    await rezept('b', [zutat('Reis', 300, 'g')])
    await plane(MO, 'a')
    await hakeAb((await liste()).offen, true, datenbank)
  })
  it('bringt später Geplantes nur mit seinem eigenen Bedarf auf die Liste', async () => {
    expect(await offen()).toEqual([])
    await plane(DI, 'b')
    expect(await offen()).toEqual(['Reis, 300 g'])
    expect(zeilen((await liste()).erledigt)).toEqual(['Reis, 200 g'])
  })
  it('behält das Häkchen beim Verschieben und lässt es sich zurücknehmen', async () => {
    await verschiebeGerichte([await gerichtId('a')], '2027-01-04', datenbank)
    expect(zeilen((await liste('2027-01-04')).offen)).toEqual([])
    await hakeAb((await zettel()).erledigt, false, datenbank)
    expect(zeilen((await liste('2027-01-04')).offen)).toEqual(['Reis, 200 g'])
  })
  it('bringt nur die fehlende Menge, wenn mehr gebraucht wird', async () => {
    await aendereGericht(await gerichtId('a'), { rezeptId: 'b' }, datenbank)
    expect(await offen()).toEqual(['Reis, 100 g'])
    expect(zeilen((await liste()).erledigt)).toEqual(['Reis, 200 g'])
  })
  it('löscht Erledigtes von der Liste, ohne Rezept, Plan oder Offenes anzutasten', async () => {
    await plane(DI, 'b')
    await loescheErledigte((await liste()).erledigt, datenbank)
    expect((await liste()).erledigt).toEqual([])
    expect(await offen()).toEqual(['Reis, 300 g'])
    expect([await datenbank.rezepte.count(), await datenbank.gerichte.count()]).toEqual([2, 2])
    // Auch neu geplant ist die Zutat schon gekauft.
    await streicheGericht(await gerichtId('a'), datenbank)
    await plane(MO, 'a')
    expect(await offen()).toEqual(['Reis, 300 g'])
  })
  it('behält Abgehaktes, wenn Gericht oder Rezept weg sind', async () => {
    await loescheRezept('a', datenbank)
    expect(zeilen((await liste()).erledigt)).toEqual(['Reis, 200 g'])
    expect(await offen()).toEqual([])
  })
})

describe('Vorrat und eigene Einträge', () => {
  const vorratId = async (name: string) => (await datenbank.vorrat.filter((v) => v.name === name).first())!.id
  const ANZAHL = VORRATSREGAL.flatMap((g) => g.artikel).length

  it('hat im Regal keine doppelten Artikel und sortiert jedes Thema alphabetisch', () => {
    const namen = VORRATSREGAL.flatMap((g) => g.artikel.map(([name]) => name))
    expect(new Set(namen.map(namensSchluessel)).size).toBe(namen.length)
    for (const { artikel } of VORRATSREGAL) {
      const da = artikel.map(([name]) => name)
      expect(da).toEqual([...da].sort((a, b) => a.localeCompare(b, 'de')))
    }
  })
  it('übernimmt die Liste aus dem Code und behält eigene Artikel und Markierungen', async () => {
    await datenbank.vorrat.bulkAdd([
      { id: 'vorrat-1', name: 'Müsli', bereich: 'Trockenwaren' },
      { id: 'regal-altes', name: 'Altes', bereich: 'Trockenwaren' },
      { id: 'eigen-1', name: 'Kaffee', bereich: 'Getränke', einkauf: 'offen' },
      { id: 'eigen-2', name: 'nudeln', bereich: 'Sonstiges', einkauf: 'offen' },
    ])
    await Promise.all([gleicheVorratAb(datenbank), gleicheVorratAb(datenbank)])
    const vorrat = await datenbank.vorrat.toArray()
    expect(vorrat).toHaveLength(ANZAHL + 1)
    expect(vorrat.filter((v) => v.einkauf).map((v) => v.name).sort()).toEqual(['Kaffee', 'Nudeln'])
    expect(gruppiere(vorrat).at(-1)).toMatchObject({ gruppe: 'Eigene Artikel', artikel: [{ name: 'Kaffee' }] })
  })
  it('setzt fast Leeres auf die Liste, bis es gekauft und aufgeräumt ist', async () => {
    await gleicheVorratAb(datenbank)
    await rezept('a', [zutat('Apfelmus', 200, 'g')])
    await plane(MO, 'a')
    await setzeFastLeer(await vorratId('Haferflocken'), true, datenbank)
    await setzeFastLeer(await vorratId('Apfelmus'), true, datenbank)
    expect(await offen()).toEqual(['Apfelmus, 200 g + Vorrat', 'Haferflocken'])
    await hakeAb((await liste()).offen, true, datenbank)
    await loescheErledigte((await liste()).erledigt, datenbank)
    expect(zeilen((await liste()).erledigt)).toEqual([])
    expect(await offen()).toEqual([])
    expect((await datenbank.vorrat.get(await vorratId('Haferflocken')))!.einkauf).toBeUndefined()
  })
  it('findet den Bereich eigener Einträge und räumt nur Abgehaktes weg', async () => {
    await rezept('a', [zutat('Lauch', 1, 'Stück', 'Obst und Gemüse')])
    await speichereVorrat({ name: 'Kaffee', bereich: 'Getränke' }, undefined, datenbank)
    for (const n of ['Lauch', 'Kaffee', 'Kerzen']) await ergaenzeEintrag(n, undefined, datenbank)
    const { offen: alle } = await liste()
    expect(alle.map((p) => p.bereich)).toEqual(['Obst und Gemüse', 'Getränke', 'Sonstiges'])
    await hakeAb([alle[0]!], true, datenbank)
    await loescheErledigte((await liste()).erledigt, datenbank)
    expect(await datenbank.rezepte.count()).toBe(1)
    expect(await offen()).toEqual(['Kaffee', 'Kerzen'])
  })
})

describe('Sicherung', () => {
  it('stellt Vorrat, Vorlieben, Einträge, Varianten und Häkchen wieder her', async () => {
    await gleicheVorratAb(datenbank)
    await setzeFastLeer('regal-haferflocke', true, datenbank)
    await rezept('a', [zutat('Reis', 200, 'g'), zutat('Nudeln', 100, 'g')], [{}])
    await plane(MO, 'a')
    await aendereGericht(await gerichtId('a'), { variante: '' }, datenbank)
    await speichereVorliebe('Nudeln', 'Vollkornnudeln', datenbank)
    await ergaenzeEintrag('Kerzen', undefined, datenbank)
    await hakeAb([(await liste()).offen.find((p) => p.name === 'Reis')!], true, datenbank)
    const vorher = await liste()
    const gerichte = await datenbank.gerichte.toArray()
    const text = await erstelleSicherung(datenbank)
    const wochen = await datenbank.zettelwochen.toArray()
    await datenbank.delete()
    datenbank = new AppDatenbank('test-einkauf')
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect(await zettel()).toEqual(vorher)
    expect(await datenbank.zettelwochen.toArray()).toEqual(wochen)
    expect(await datenbank.gerichte.toArray()).toEqual(gerichte)
    expect(await datenbank.vorrat.count()).toBe(VORRATSREGAL.flatMap((g) => g.artikel).length)
  })
  it('ergänzt bei älteren Sicherungen das Vorratsregal', async () => {
    const alt = JSON.parse(await erstelleSicherung(datenbank))
    for (const feld of ['vorrat', 'vorlieben', 'eintraege', 'zettel', 'zettelwochen']) delete alt[feld]
    await stelleWiederHer(leseSicherung(JSON.stringify(alt)), datenbank)
    await gleicheVorratAb(datenbank)
    expect(await datenbank.vorrat.count()).toBe(VORRATSREGAL.flatMap((g) => g.artikel).length)
  })
  it('lehnt beschädigte Teile ab', async () => {
    const s = JSON.parse(await erstelleSicherung(datenbank))
    s.vorrat = [{ id: 'v', name: 'X', bereich: 'Mond' }]
    s.vorlieben = [{ id: 'n' }]
    s.eintraege = [{ id: 'e', name: 'X', bereich: 'Sonstiges', erledigt: 'ja' }]
    s.erledigteZutaten = [{ id: 'z', gerichtId: 'fehlt' }]
    s.zettel = [{ id: 'z', name: 'X', bereich: 'Sonstiges' }]
    s.zettelwochen = [{ id: 'Montag' }]
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Vorrat 1.*\nVorliebe 1.*\nEigener Eintrag 1.*\nHäkchen 1.*\nZeile im Einkaufszettel 1.*\nWoche im Einkaufszettel 1/)
  })
})
