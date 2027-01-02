import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { alsText, berechneEinkaufsliste, hakeAb, speichereVorliebe } from './einkauf'
import { ALLE_NAMEN, ANZAHL_RICHTWERTE, haltbarkeitsSchluessel, schaetzeHaltbarkeit } from './haltbarkeit'
import { bisText, dringlichkeit, ermittleHaltbarkeit, findeNamen, friereEin, kuehlmenge, seitText, speichereKuehlgut, taueAuf, type Kuehlgut } from './kuehlschrank'
import { aenderePortionen, planeGericht } from './plan'
import type { Einheit, Rezept } from './rezept'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'
import { verstehe } from './sprache'
import { erstelleZettel } from './zettel'

// Ein Freitag.
const HEUTE = '2026-12-25'
const MO = '2026-12-28'
const MO2 = '2027-01-04'

describe('Sätze verstehen', () => {
  const rein = (text: string) => verstehe(text, HEUTE)

  it('versteht die Beispielsätze aus dem Plan', () => {
    expect(rein('Tomatensoße in den Kühlschrank')).toEqual({ art: 'rein', name: 'Tomatensoße', rest: false, gefroren: false })
    expect(rein('Reste Chili, zwei Portionen')).toEqual({ art: 'rein', name: 'Chili', rest: true, menge: 2, einheit: 'Portion', zustand: 'gekocht' })
    expect(rein('Müsli ist fast leer')).toEqual({ art: 'fastLeer', name: 'Müsli' })
    expect(rein('Tomatensoße ist weg')).toEqual({ art: 'weg', name: 'Tomatensoße' })
  })
  it.each([
    ['2 Portionen Reste Chili', { name: 'Chili', rest: true, menge: 2, einheit: 'Portion' }],
    ['Reste vom Curry eine Portion', { name: 'Curry', rest: true, menge: 1, einheit: 'Portion' }],
    ['Linsensuppe ist noch übrig', { name: 'Linsensuppe', rest: true }],
    ['500 g Hackfleisch in den Kühlschrank', { name: 'Hackfleisch', menge: 500, einheit: 'g' }],
    ['500g Hackfleisch', { name: 'Hackfleisch', menge: 500, einheit: 'g' }],
    ['1,5 Liter Hafermilch im Kühlschrank', { name: 'Hafermilch', menge: 1.5, einheit: 'l' }],
    ['Eine halbe Packung Räuchertofu', { name: 'Räuchertofu', menge: 0.5, einheit: 'Packung' }],
    ['anderthalb Kilo Kartoffeln', { name: 'Kartoffeln', menge: 1.5, einheit: 'kg' }],
    ['drei Eier', { name: 'Eier', menge: 3, einheit: 'Stück' }],
    ['Ich habe noch eine Gurke im Kühlschrank.', { name: 'Gurke' }],
    ['geöffnete Kokosmilch in den Kühlschrank', { name: 'Kokosmilch', zustand: 'offen' }],
    ['Kokosmilch geöffnet', { name: 'Kokosmilch', zustand: 'offen' }],
    ['gekochter Schinken', { name: 'Gekochter Schinken' }],
    ['gekochte Kartoffeln', { name: 'Kartoffeln', zustand: 'gekocht' }],
    ['Joghurt bis Montag', { name: 'Joghurt', bis: '2026-12-28' }],
    ['Joghurt in den Kühlschrank, haltbar bis 5. Januar', { name: 'Joghurt', bis: '2027-01-05' }],
    ['Joghurt bis zum 30.12.', { name: 'Joghurt', bis: '2026-12-30' }],
    ['Brot in den TK-Schrank', { name: 'Brot', gefroren: true }],
    ['Reste Chili, zwei Portionen in den Tiefkühler', { name: 'Chili', rest: true, menge: 2, gefroren: true }],
    ['500 g Hackfleisch in die Tiefkühltruhe gelegt', { name: 'Hackfleisch', menge: 500, gefroren: true }],
    ['Beeren im TK Schrank', { name: 'Beeren', gefroren: true }],
    ['Ich habe Chili eingefroren', { name: 'Chili', gefroren: true }],
    ['Chili einfrieren', { name: 'Chili', gefroren: true }],
    ['Spinat ins Gefrierfach bis 5. Februar', { name: 'Spinat', bis: '2027-02-05', gefroren: true }],
    ['Fisch bis morgen in den Kühlschrank', { name: 'Fisch', bis: '2026-12-26' }],
  ])('%s', (text, erwartet) => {
    expect(rein(text)).toMatchObject({ art: 'rein', ...erwartet })
  })
  it.each([
    ['Das Müsli ist bald alle', 'fastLeer', 'Müsli'],
    ['Hafermilch geht zur Neige', 'fastLeer', 'Hafermilch'],
    ['Cereals fast leer', 'fastLeer', 'Cereals'],
    ['Die Tomatensoße ist jetzt leer', 'weg', 'Tomatensoße'],
    ['Ich habe den Joghurt aufgegessen', 'weg', 'Joghurt'],
    ['Reste vom Chili sind weg', 'weg', 'Chili'],
  ])('%s', (text, art, name) => {
    expect(rein(text)).toEqual({ art, name })
  })
  it('gibt bei leeren Sätzen nichts zurück', () => {
    expect(['', '  ', 'in den Kühlschrank', 'ist weg'].map(rein)).toEqual([undefined, undefined, undefined, undefined])
  })
})

describe('Haltbarkeit', () => {
  const tage = (name: string, ...rest: [('frisch' | 'offen' | 'gekocht')?, boolean?]) => schaetzeHaltbarkeit(name, ...rest).tage

  it('kennt einige hundert Lebensmittel ohne doppelte Einträge', () => {
    expect(ANZAHL_RICHTWERTE).toBeGreaterThan(400)
    const gesehen = new Set<string>()
    const doppelt = ALLE_NAMEN.filter((n) => gesehen.has(haltbarkeitsSchluessel(n)) || !gesehen.add(haltbarkeitsSchluessel(n)))
    expect(doppelt).toEqual([])
  })
  it('unterscheidet frisch, geöffnet und gekocht', () => {
    expect([tage('Tofu'), tage('Tofu', 'frisch'), tage('Karotten'), tage('Karotten', 'gekocht')]).toEqual([3, 14, 21, 3])
  })
  it('versteht andere Schreibweisen und Zusammensetzungen', () => {
    expect(tage('tomatensauce')).toBe(tage('Tomatensoße'))
    expect(tage('Datteltomaten')).toBe(tage('Tomaten'))
    expect(tage('Kichererbsen-Curry', undefined, true)).toBe(3)
    expect(tage('Erdnussbutter')).not.toBe(tage('Butter'))
  })
  it('bleibt bei Heiklem vorsichtig', () => {
    for (const name of ['Hackfleisch', 'Hähnchenbrust', 'Lachs', 'Garnelen', 'Wildlachs', 'Hackfleischpfanne', 'Maishähnchen']) {
      const h = schaetzeHaltbarkeit(name, 'frisch')
      expect([name, h.heikel, h.tage! <= 1]).toEqual([name, true, true])
    }
    expect(schaetzeHaltbarkeit('Nudeln mit Lachs', undefined, true)).toMatchObject({ heikel: true, tage: 1 })
    expect(schaetzeHaltbarkeit('Hackfleischsoße', undefined, true)).toMatchObject({ heikel: true, tage: 2 })
  })
  it('hält Pflanzliches und Gehacktes nicht für heikel', () => {
    for (const name of ['Veganes Hack', 'Vegane Hackbällchen', 'Gehackte Tomaten', 'Tofu']) {
      expect([name, schaetzeHaltbarkeit(name).heikel]).toEqual([name, false])
    }
  })
  it('gibt Resten höchstens drei Tage und Unbekanntem keinen Wert', () => {
    expect(tage('Zauberauflauf Spezial', undefined, true)).toBe(2)
    expect(tage('Karotten', undefined, true)).toBe(3)
    expect(tage('Quittenzeug')).toBeUndefined()
  })
  it('stuft die Dringlichkeit ein', () => {
    expect(['2026-12-24', HEUTE, '2026-12-26', '2026-12-28', '2026-12-29'].map((t) => dringlichkeit(t, HEUTE)))
      .toEqual(['abgelaufen', 'eilt', 'eilt', 'bald-faellig', undefined])
  })
  it('beschreibt das Datum', () => {
    expect(['2026-12-24', HEUTE, '2026-12-26', '2026-12-31', '2027-01-01'].map((t) => bisText(t, HEUTE)))
      .toEqual(['abgelaufen am 24. Dezember', 'bis heute', 'bis morgen', 'bis Donnerstag', 'bis 1. Januar'])
  })
})

it('sagt, seit wann etwas im Kühlschrank steht', () => {
  expect([HEUTE, '2026-12-24', '2026-12-23'].map((t) => seitText(t, HEUTE))).toEqual(['seit heute', 'seit gestern', 'seit 23. Dezember'])
})

describe('Kühlschrank', () => {
  let datenbank: AppDatenbank
  beforeEach(() => { datenbank = new AppDatenbank('test-kuehlschrank') })
  afterEach(async () => { await datenbank.delete() })

  const lege = (name: string, extra: Partial<Kuehlgut> = {}, lerne?: number) =>
    speichereKuehlgut({ name, zustand: 'frisch', rest: false, seit: HEUTE, bis: '2027-01-31', ...extra }, undefined, lerne, datenbank)

  async function rezept(id: string, ...zutaten: [string, number?, Einheit?][]) {
    const zeit = '2026-12-25T12:00:00.000Z'
    const r: Rezept = {
      id, titel: id, ernaehrung: 'vegan', portionen: 2.5, tags: [], schritte: [], varianten: [], erstelltAm: zeit, geaendertAm: zeit,
      zutaten: zutaten.map(([name, menge, einheit = 'g'], i) => ({ id: `z${i}`, name, einheit, bereich: 'Kühlregal', ...(menge ? { menge } : {}) })),
    }
    await datenbank.rezepte.put(r)
  }
  /** Erstellt den Zettel der Woche und zeigt nur ihren Teil. */
  const liste = async (woche = MO) => {
    await erstelleZettel(woche, HEUTE, datenbank)
    return berechneEinkaufsliste({
      zettel: await datenbank.zettel.where('woche').equals(woche).toArray(), vorlieben: await datenbank.vorlieben.toArray(),
      vorrat: await datenbank.vorrat.toArray(), eintraege: [],
    })
  }
  const offen = async (woche?: string) => alsText((await liste(woche)).offen).split('\n').filter(Boolean)

  it('merkt sich erfragte Haltbarkeiten je Zustand', async () => {
    await lege('Quittenzeug', { zustand: 'offen' }, 6)
    const gelernt = await datenbank.haltbarkeiten.toArray()
    expect(ermittleHaltbarkeit('quittenzeug', 'offen', false, gelernt).tage).toBe(6)
    expect(ermittleHaltbarkeit('Quittenzeug', 'gekocht', false, gelernt).tage).toBeUndefined()
  })
  it('findet Einträge zum gesprochenen Namen', () => {
    const da = [{ name: 'Tomatensoße' }, { name: 'Tomaten' }, { name: 'Linsenbolognese' }]
    const namen = (n: string) => findeNamen(n, da).map((e) => e.name)
    expect(namen('Tomatensauce')).toEqual(['Tomatensoße'])
    expect(namen('Bolognese')).toEqual(['Linsenbolognese'])
    expect(namen('Käse')).toEqual([])
    const regal = [{ name: 'Früchtemüsli' }, { name: 'Kindermüsli' }, { name: 'H-Milch' }]
    expect(findeNamen('Müsli', regal)).toHaveLength(2)
    expect(findeNamen('Kinder Müsli', regal)).toEqual([{ name: 'Kindermüsli' }])
  })
  it('schreibt Mengen aus', () => {
    expect([{ menge: 2, einheit: 'Portion' as const }, { menge: 1500, einheit: 'g' as const }, {}].map(kuehlmenge)).toEqual(['2 Portionen', '1,5 kg', ''])
  })

  it('zieht Vorhandenes über verträgliche Einheiten ab', async () => {
    await rezept('a', ['Kartoffeln', 800], ['Tofu', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Kartoffeln', { menge: 0.5, einheit: 'kg' })
    await lege('Tofu', { menge: 400, einheit: 'g' })
    expect(await offen()).toEqual(['Kartoffeln, 300 g'])
    expect((await liste()).vorhanden.map((p) => p.name)).toEqual(['Tofu'])
  })
  it('fragt „noch da?“ bei unbekannter Menge, anderer Einheit und Vorrat', async () => {
    await rezept('a', ['Karotten', 2, 'Stück'], ['Milch', 200, 'ml'], ['Reis', 300], ['Tofu', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Karotten')
    await lege('Tofu', { menge: 1, einheit: 'Packung' })
    await datenbank.vorrat.add({ id: 'v', name: 'Milch', bereich: 'Kühlregal' })
    expect(await offen()).toEqual(['Karotten, 2 Stück (noch da?)', 'Milch, 200 ml (noch da?)', 'Reis, 300 g', 'Tofu, 200 g (noch da?)'])
  })
  it('zählt Reste und bis dahin Abgelaufenes nicht mit', async () => {
    await rezept('a', ['Nudeln', 250], ['Hackfleisch', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Nudeln', { rest: true, menge: 2, einheit: 'Portion', zustand: 'gekocht' })
    await lege('Hackfleisch', { menge: 500, einheit: 'g', bis: HEUTE })
    expect(await offen()).toEqual(['Hackfleisch, 200 g', 'Nudeln, 250 g'])
  })
  it('zählt Gefrorenes mit, auch nach seinem Datum, nimmt aber zuerst den Kühlschrank', async () => {
    await rezept('a', ['Hackfleisch', 500], ['Lauch', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Hackfleisch', { menge: 400, einheit: 'g', gefroren: true, bis: HEUTE })
    await lege('Lauch', { menge: 200, einheit: 'g', gefroren: true, bis: HEUTE })
    await lege('Lauch', { menge: 200, einheit: 'g' })
    const { offen: posten, vorhanden } = await liste()
    expect(alsText(posten)).toBe('Hackfleisch, 100 g')
    expect(posten[0]!.zuhause).toEqual(['Hackfleisch (aus dem TK-Schrank)'])
    expect(vorhanden.map((p) => [p.name, p.zuhause])).toEqual([['Lauch', []]])
  })
  it('friert ein, taut auf und sichert den Ort', async () => {
    await lege('Hackfleisch', { bis: HEUTE })
    const gut = (await datenbank.kuehlschrank.toArray())[0]!
    const gefroren = friereEin(gut, HEUTE)
    expect(gefroren).toEqual({ ...gut, gefroren: true, seit: HEUTE, bis: '2027-03-25' })
    expect(taueAuf(gefroren, MO)).toEqual({ ...gut, seit: MO, bis: '2026-12-29' })
    await datenbank.kuehlschrank.put(gefroren)
    expect(leseSicherung(await erstelleSicherung(datenbank)).kuehlschrank).toEqual([gefroren])
    expect([dringlichkeit('2026-12-01', HEUTE, true), bisText('2026-12-01', HEUTE, true)]).toEqual(['bald-faellig', 'bald aufbrauchen'])
  })
  it('verteilt den Bestand nur einmal, zuerst auf das frühere Gericht', async () => {
    await rezept('a', ['Tofu', 200])
    await planeGericht(MO2, 'a', 'alle', datenbank)
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Tofu', { menge: 300, einheit: 'g' })
    expect(await offen(MO)).toEqual([])
    expect(await offen(MO2)).toEqual(['Tofu, 100 g'])
  })
  it('erkennt Gleichwertiges und sagt, was stattdessen da ist', async () => {
    await rezept('a', ['Passierte Tomaten', 500, 'ml'], ['Basmatireis', 200], ['Süßkartoffeln', 300], ['Milch', 100, 'ml'], ['Möhren', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Tomatensoße', { menge: 200, einheit: 'ml' })
    await lege('Kartoffeln')
    await lege('Hafermilch')
    await lege('Karotten', { menge: 1, einheit: 'kg' })
    await datenbank.vorrat.add({ id: 'v', name: 'Reis', bereich: 'Trockenwaren' })
    expect(await offen()).toEqual(['Basmatireis, 200 g (noch da?)', 'Milch, 100 ml', 'Passierte Tomaten, 300 ml', 'Süßkartoffeln, 300 g'])
    const { offen: posten, vorhanden } = await liste()
    expect(posten.map((p) => p.zuhause)).toEqual([['Reis'], [], ['Tomatensoße'], []])
    expect(vorhanden.map((p) => [p.name, p.zuhause])).toEqual([['Möhren', ['Karotten']]])
  })
  it('rechnet „Tomatensauce“ und „Tomatensoße“ in einer Zeile zusammen', async () => {
    await rezept('a', ['Tomatensauce', 100, 'ml'])
    await rezept('b', ['Tomatensoße', 200, 'ml'])
    await planeGericht(MO, 'a', 'ich', datenbank)
    await planeGericht(MO, 'b', 'ich', datenbank)
    expect(await offen()).toHaveLength(1)
  })
  it('rechnet geänderte Portionen nur bei diesem Gericht ein', async () => {
    await rezept('a', ['Kartoffeln', 250])
    await rezept('b', ['Lauch', 250])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await planeGericht(MO2, 'b', 'alle', datenbank)
    await aenderePortionen((await datenbank.gerichte.where('tag').equals(MO).first())!.id, 'erwachsene', 1, datenbank)
    expect([await offen(MO), await offen(MO2)]).toEqual([['Kartoffeln, 350 g'], ['Lauch, 250 g']])
  })
  it('hält Vorhandenes mit unbekannter Menge nach dem ersten Gericht für verplant', async () => {
    await rezept('a', ['Kartoffeln', 600])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await planeGericht(MO2, 'a', 'alle', datenbank)
    await lege('Kartoffeln')
    expect(await offen(MO)).toEqual(['Kartoffeln, 600 g (noch da?)'])
    expect(await offen(MO2)).toEqual(['Kartoffeln, 600 g'])
  })
  it('sucht nach der Vorliebe statt nach der Zutat im Rezept', async () => {
    await rezept('a', ['Nudeln', 400], ['Spaghetti', 100])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await speichereVorliebe('Nudeln', 'Vollkornnudeln', datenbank)
    await lege('Vollkornnudeln', { menge: 150, einheit: 'g' })
    expect(await offen()).toEqual(['Spaghetti, 100 g', 'Vollkornnudeln, 250 g'])
  })
  it('behält das Häkchen, wenn der Kühlschrank danach leer ist, und ergänzt beim Aktualisieren nur das Fehlende', async () => {
    await rezept('a', ['Tofu', 200])
    await planeGericht(MO, 'a', 'alle', datenbank)
    await lege('Tofu', { menge: 50, einheit: 'g' })
    expect(await offen()).toEqual(['Tofu, 150 g'])
    await hakeAb((await liste()).offen, true, datenbank)
    await datenbank.kuehlschrank.clear()
    expect(await offen()).toEqual(['Tofu, 50 g'])
    expect(alsText((await liste()).erledigt)).toBe('Tofu, 150 g')
  })

  it('sichert Kühlschrank und Gelerntes', async () => {
    await lege('Quittenzeug', { menge: 2, einheit: 'Portion', rest: true }, 6)
    const vorher = [await datenbank.kuehlschrank.toArray(), await datenbank.haltbarkeiten.toArray()]
    const text = await erstelleSicherung(datenbank)
    await datenbank.delete()
    datenbank = new AppDatenbank('test-kuehlschrank')
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect([await datenbank.kuehlschrank.toArray(), await datenbank.haltbarkeiten.toArray()]).toEqual(vorher)
    const s = JSON.parse(text)
    s.kuehlschrank[0].bis = 'bald'
    s.haltbarkeiten[0].tage = 'viele'
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Kühlschrank-Eintrag 1.*\nHaltbarkeit 1/)
  })
})
