import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { alsText, berechneEinkaufsliste, ergaenzeEintrag, hakeAb, loescheErledigte } from './einkauf'
import { speichereKuehlgut, type Kuehlgut } from './kuehlschrank'
import { aendereGericht, planeGericht, streicheGericht, verschiebeGerichte } from './plan'
import type { Einheit, Rezept } from './rezept'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'
import { aktualisiereVerlauf } from './verlauf'
import { erstelleZettel, ladeZettelstand } from './zettel'

const MO = '2026-12-28', DI = '2026-12-29', MI = '2026-12-30'
const MO2 = '2027-01-04', DI2 = '2027-01-05'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test-zettel') })
afterEach(async () => { await datenbank.delete() })

/** Für 2,5 Portionen, die Mengen bleiben also gleich. */
function rezept(id: string, ...zutaten: [string, number?, Einheit?][]): Rezept {
  const zeit = '2026-12-25T12:00:00.000Z'
  return {
    id, titel: id, ernaehrung: 'vegan', portionen: 2.5, tags: [], schritte: [], varianten: [], erstelltAm: zeit, geaendertAm: zeit,
    zutaten: zutaten.map(([name, menge, einheit = 'g'], i) => ({ id: `z${i}`, name, einheit, bereich: 'Trockenwaren', ...(menge ? { menge } : {}) })),
  }
}
const lege = (name: string, extra: Partial<Kuehlgut> = {}) =>
  speichereKuehlgut({ name, zustand: 'frisch', rest: false, seit: MO, bis: '2027-01-31', ...extra }, undefined, undefined, datenbank)
async function plane(tag: string, id: string) {
  await planeGericht(tag, id, 'alle', datenbank)
  return (await datenbank.gerichte.where('tag').equals(tag).last())!.id
}
const erstelle = (woche = MO, heute = MO) => erstelleZettel(woche, heute, datenbank)
const stand = async (woche = MO, heute = MO) => (await ladeZettelstand(woche, heute, datenbank)).stand
const liste = async () => berechneEinkaufsliste({
  zettel: await datenbank.zettel.toArray(), vorlieben: await datenbank.vorlieben.toArray(), vorrat: await datenbank.vorrat.toArray(),
  eintraege: await datenbank.eintraege.toArray(), zuordnungen: await datenbank.zuordnungen.toArray(),
})
const zeigt = async (teil: 'offen' | 'erledigt' | 'vorhanden' = 'offen') => alsText((await liste())[teil]).split('\n').filter(Boolean)
const kaufeAlles = async () => hakeAb((await liste()).offen, true, datenbank)

beforeEach(async () => {
  await datenbank.rezepte.bulkPut([rezept('reis', ['Reis', 200]), rezept('mehrreis', ['Reis', 300]), rezept('tofu', ['Tofu', 300]), rezept('salz', ['Salz'])])
})

describe('Einkaufszettel erstellen', () => {
  it('ändert den Zettel erst auf Knopfdruck und nur mit Tagen ab heute', async () => {
    await plane(MO, 'reis')
    await plane(MI, 'mehrreis')
    expect([await zeigt(), await stand()]).toEqual([[], 'fehlt'])
    await erstelle(MO, DI)
    expect([await zeigt(), await stand(MO, DI)]).toEqual([['Reis, 300 g'], 'aktuell'])
    await plane(DI, 'tofu')
    expect([await zeigt(), await stand(MO, DI)]).toEqual([['Reis, 300 g'], 'veraltet'])
    await erstelle(MO, DI)
    expect([await zeigt(), await stand(MO, DI)]).toEqual([['Reis, 300 g', 'Tofu, 300 g'], 'aktuell'])
  })
  it('hält den Stand nicht für veraltet, nur weil Tage vergehen oder dasselbe neu geplant wird', async () => {
    const id = await plane(MI, 'reis')
    await plane(MO, 'tofu')
    await erstelle()
    expect(await stand(MO, DI)).toBe('aktuell')
    await streicheGericht(id, datenbank)
    expect(await stand()).toBe('veraltet')
    await plane(MI, 'reis')
    expect(await stand()).toBe('aktuell')
  })
  it('bemerkt auch geänderte Portionen und Rezepte', async () => {
    const id = await plane(MO, 'reis')
    await erstelle()
    await aendereGericht(id, { portionen: { erwachsene: 2 } }, datenbank)
    expect(await stand()).toBe('veraltet')
    await erstelle()
    await datenbank.rezepte.put(rezept('reis', ['Reis', 250]))
    expect(await stand()).toBe('veraltet')
  })
})

describe('Zwei Wochen auf einem Zettel', () => {
  it('rechnet zusammen und erneuert nur die eigene Woche', async () => {
    const id = await plane(MO, 'reis')
    await plane(MO2, 'mehrreis')
    await ergaenzeEintrag('Kerzen', 'Sonstiges', datenbank)
    await datenbank.vorrat.add({ id: 'v', name: 'Müsli', bereich: 'Trockenwaren', einkauf: 'offen' })
    await erstelle(MO)
    await erstelle(MO2)
    await erstelle(MO2)
    expect(await zeigt()).toEqual(['Müsli', 'Reis, 500 g', 'Kerzen'])
    await streicheGericht(id, datenbank)
    await erstelle(MO)
    expect(await zeigt()).toEqual(['Müsli', 'Reis, 300 g', 'Kerzen'])
  })
  it('zählt für die Folgewoche nicht mit, was diese Woche verbraucht oder was bis dahin abläuft', async () => {
    await plane(DI, 'tofu')
    await plane(MO2, 'tofu')
    await lege('Tofu', { menge: 400, einheit: 'g' })
    await lege('Tofu', { menge: 500, einheit: 'g', bis: '2027-01-03' })
    await erstelle(MO2)
    // Das bald Ablaufende reicht für Dienstag, die 400 g bleiben für die Folgewoche.
    expect([await zeigt(), await zeigt('vorhanden')]).toEqual([[], ['Tofu, 300 g']])
    await datenbank.kuehlschrank.filter((k) => k.bis === '2027-01-03').delete()
    await erstelle(MO2)
    expect(await zeigt()).toEqual(['Tofu, 200 g'])
  })
  it('meldet die Folgewoche als veraltet, wenn diese Woche ihr etwas aus dem Kühlschrank wegnimmt', async () => {
    await plane(MO2, 'tofu')
    await lege('Tofu', { menge: 300, einheit: 'g' })
    await erstelle(MO2)
    await plane(DI, 'reis')
    expect(await stand(MO2)).toBe('aktuell')
    await plane(MI, 'tofu')
    expect(await stand(MO2)).toBe('veraltet')
    await erstelle(MO2)
    expect(await zeigt()).toEqual(['Tofu, 300 g'])
  })
  it('verdoppelt ein in die Folgewoche verschobenes Gericht nicht', async () => {
    const id = await plane(MO, 'reis')
    await erstelle(MO)
    await verschiebeGerichte([id], DI2, datenbank)
    await erstelle(MO2)
    expect(await zeigt()).toEqual(['Reis, 200 g'])
    await erstelle(MO)
    expect(await zeigt()).toEqual(['Reis, 200 g'])
  })
  it('kauft für ein verschobenes Gericht nicht noch einmal ein', async () => {
    const id = await plane(MO, 'reis')
    await erstelle(MO)
    await kaufeAlles()
    await verschiebeGerichte([id], DI2, datenbank)
    await plane(DI, 'reis')
    await erstelle(MO)
    await erstelle(MO2)
    // Der gekaufte Reis gehört weiter zum verschobenen Gericht.
    expect([await zeigt(), await zeigt('erledigt')]).toEqual([['Reis, 200 g'], ['Reis, 200 g']])
  })
})

describe('Schon Gekauftes', () => {
  it('ergänzt nur die fehlende Menge, auch nach dem Aufräumen', async () => {
    const id = await plane(MO, 'reis')
    await erstelle()
    await kaufeAlles()
    await loescheErledigte((await liste()).erledigt, datenbank)
    await aendereGericht(id, { rezeptId: 'mehrreis' }, datenbank)
    await erstelle()
    await erstelle()
    expect(await zeigt()).toEqual(['Reis, 100 g'])
  })
  it('nutzt Gekauftes eines gestrichenen Gerichts für ein anderes derselben Woche', async () => {
    const id = await plane(MO, 'mehrreis')
    await plane(DI, 'salz')
    await erstelle()
    await kaufeAlles()
    await streicheGericht(id, datenbank)
    await plane(MI, 'reis')
    await erstelle()
    expect([await zeigt(), await zeigt('erledigt')]).toEqual([[], ['Reis, 300 g', 'Salz']])
  })
  it('hält das für ein schon gekochtes Gericht Gekaufte für verbraucht', async () => {
    await plane(MO, 'reis')
    await erstelle()
    await kaufeAlles()
    await plane(MI, 'reis')
    await erstelle(MO, DI)
    expect(await zeigt()).toEqual(['Reis, 200 g'])
  })
  it('zählt den Einkauf nicht doppelt, wenn er danach im Kühlschrank eingetragen ist', async () => {
    await plane(MO, 'tofu')
    await lege('Tofu', { menge: 100, einheit: 'g' })
    await erstelle()
    expect(await zeigt()).toEqual(['Tofu, 200 g'])
    await kaufeAlles()
    await erstelle()
    expect(await zeigt()).toEqual([])
    await lege('Tofu', { menge: 200, einheit: 'g' })
    await erstelle()
    expect([await zeigt(), await zeigt('vorhanden')]).toEqual([[], []])
    await plane(DI, 'tofu')
    await erstelle()
    expect(await zeigt()).toEqual(['Tofu, 300 g'])
  })
  it('zählt ihn auch ohne eingetragene Menge nicht doppelt', async () => {
    await plane(MO, 'tofu')
    await erstelle()
    await kaufeAlles()
    await lege('Tofu')
    await plane(DI, 'tofu')
    await erstelle()
    expect(await zeigt()).toEqual(['Tofu, 300 g'])
  })
  it('räumt nach der Woche Abgehaktes weg und lässt Offenes stehen', async () => {
    await plane(MO, 'reis')
    await erstelle()
    await kaufeAlles()
    await plane(DI, 'tofu')
    await erstelle()
    await aktualisiereVerlauf(MO2, datenbank)
    expect([await zeigt(), await zeigt('erledigt')]).toEqual([['Tofu, 300 g'], []])
  })
})

describe('Umstellung von der automatischen Liste', () => {
  // Weit in der Zukunft, denn die Umstellung schaut auf das echte Datum.
  const SPAETER = '2099-01-05'
  const haekchen = { id: 'g1|reis|g', gerichtId: 'g1', menge: 200 }

  it('übernimmt Häkchen aus der alten Datenbank', async () => {
    await datenbank.delete()
    const alt = new Dexie('test-zettel')
    alt.version(6).stores({
      einstellungen: 'id', rezepte: 'id', fotos: 'rezeptId', gerichte: 'id, tag, rezeptId', freieTage: 'tag', vorrat: 'id', vorlieben: 'id',
      eintraege: 'id', erledigteZutaten: 'id, gerichtId', kuehlschrank: 'id, bis', haltbarkeiten: 'id', zuordnungen: 'id',
    })
    await alt.table('rezepte').add(rezept('reis', ['Reis', 200]))
    await alt.table('gerichte').add({ id: 'g1', tag: SPAETER, rezeptId: 'reis', fuer: 'alle' })
    await alt.table('erledigteZutaten').add(haekchen)
    alt.close()
    datenbank = new AppDatenbank('test-zettel')
    expect(await zeigt('erledigt')).toEqual(['Reis, 200 g'])
    await erstelle(SPAETER)
    expect(await zeigt()).toEqual([])
    expect(await datenbank.gerichte.count()).toBe(1)
  })
  it('liest Häkchen aus alten Sicherungen', async () => {
    await datenbank.gerichte.add({ id: 'g1', tag: SPAETER, rezeptId: 'reis', fuer: 'alle' })
    const alt = JSON.parse(await erstelleSicherung(datenbank))
    delete alt.zettel
    delete alt.zettelwochen
    alt.erledigteZutaten = [haekchen]
    await stelleWiederHer(leseSicherung(JSON.stringify(alt)), datenbank)
    expect(await zeigt('erledigt')).toEqual(['Reis, 200 g'])
  })
})
