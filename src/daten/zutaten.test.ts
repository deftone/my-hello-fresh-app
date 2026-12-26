import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { ALLE_NAMEN } from './haltbarkeit'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'
import { GLEICHWERTIG, erstelleErkennung, speichereZuordnung, vereinheitliche } from './zutaten'

const erkenne = erstelleErkennung()
const gleich = (a: string, b: string) => erkenne(a) === erkenne(b)

describe('Zutaten erkennen', () => {
  it.each([
    ['Kartoffel', ' kartoffeln '], ['ZWIEBEL', 'Zwiebeln'], ['Kinder Müsli', 'Kindermüsli'], ['Räucher-Tofu', 'Räuchertofu'],
    ['Tomatensauce', 'Tomatensoße'], ['Kartoffeln (gekocht)', 'Kartoffel'], ['Apfel', 'Äpfel'], ['Ei', 'Eier'],
    ['Champignon', 'Champignons'], ['Butter (vegan)', 'Vegane Butter'], ['Veganer Joghurt', 'Joghurt, vegan'],
  ])('vereinheitlicht die Schreibweise: %s und %s', (a, b) => expect(gleich(a, b)).toBe(true))

  it.each([
    ['Tomatensoße', 'passierte Tomaten'], ['Möhre', 'Karotten'], ['H-Milch', 'Milch'], ['Haferdrink', 'Hafermilch'],
    ['Spaghetti', 'Nudeln'], ['Stückige Tomaten', 'Gehackte Tomaten'],
  ])('kennt Gleichwertiges: %s und %s', (a, b) => expect(gleich(a, b)).toBe(true))

  it.each([
    ['Kartoffeln', 'Süßkartoffeln'], ['Milch', 'Kokosmilch'], ['Tomaten', 'Tomatensoße'], ['Tomaten', 'Tomatenmark'],
    ['Reis', 'Milchreis'], ['Nudeln', 'Vollkornnudeln'], ['Rote Linsen', 'Berglinsen'], ['Käse', 'Frischkäse'], ['Lauch', 'Knoblauch'],
    ['Zwiebeln', 'Frühlingszwiebeln'], ['Paprika', 'Paprikapulver'],
  ])('verwechselt nicht: %s und %s', (a, b) => expect(gleich(a, b)).toBe(false))

  it.each([
    ['Hafermilch', 'Milch'], ['Milch (Hafer)', 'Milch'], ['Hafersahne', 'Sahne'], ['Vegane Butter', 'Butter'],
    ['Remoulade (vegan)', 'Remoulade'], ['Veganes Hack', 'Hack'], ['Sojajoghurt', 'Joghurt'], ['Veganer Käse', 'Käse'],
    ['Vegetarisches Hack', 'Hack'],
  ])('setzt Pflanzliches nie mit Tierischem gleich: %s und %s', (a, b) => expect(gleich(a, b)).toBe(false))

  it('hat keine Namen in zwei Gruppen', () => {
    const gesehen = new Map<string, string>()
    for (const gruppe of GLEICHWERTIG) {
      for (const schluessel of new Set(gruppe.split(', ').map(vereinheitliche))) {
        expect(gesehen.get(schluessel), schluessel).toBeUndefined()
        gesehen.set(schluessel, gruppe)
      }
    }
  })
  it('mischt in keiner Gruppe Pflanzliches und Tierisches', () => {
    const pflanzlich = /vegan|soja|hafer|mandel|reismilch|reisdrink|tofu/i
    for (const gruppe of GLEICHWERTIG) expect(new Set(gruppe.split(', ').map((n) => pflanzlich.test(n))).size, gruppe).toBe(1)
  })
  it('legt bei den bekannten Lebensmitteln nur verschiedene Schreibweisen zusammen', () => {
    const jeSchluessel = new Map<string, string[]>()
    for (const name of ALLE_NAMEN) jeSchluessel.set(vereinheitliche(name), [...(jeSchluessel.get(vereinheitliche(name)) ?? []), name])
    expect([...jeSchluessel.values()].filter((namen) => namen.length > 1)).toEqual([
      ['Vegane Schnitzel', 'Veganes Schnitzel'], ['Chili-Schoten', 'Chilischoten'],
    ])
  })
  it('nimmt eigene Zuordnungen an, auch über mehrere Schritte, und vergisst sie ohne Eintrag', () => {
    const eigene = erstelleErkennung([{ a: 'Knubbelnudeln', b: 'Hörnchen' }, { a: 'Hörnchen', b: 'Nudeln' }, { a: '', b: 'Salz' }])
    expect(eigene('Knubbelnudeln')).toBe(eigene('Spaghetti'))
    expect(eigene('Salz')).not.toBe(eigene(''))
    expect(gleich('Hörnchen', 'Nudeln')).toBe(false)
  })
  it('verträgt widersprüchliche und doppelte Zuordnungen', () => {
    const eigene = erstelleErkennung([{ a: 'A', b: 'B' }, { a: 'B', b: 'A' }, { a: 'A', b: 'A' }])
    expect(eigene('A')).toBe(eigene('B'))
  })
})

describe('Eigene Zuordnungen', () => {
  let datenbank: AppDatenbank
  beforeEach(() => { datenbank = new AppDatenbank('test-zutaten') })
  afterEach(async () => { await datenbank.delete() })
  const lege = (a: string, b: string) => speichereZuordnung(a, b, datenbank)

  it('speichert neue und lehnt Bekanntes ab, auch andersherum', async () => {
    expect(await lege(' Schmand ', 'Crème fraîche')).toBeUndefined()
    expect(await lege('creme fraiche', 'Crème fraîche')).toMatch(/schon/)
    expect(await lege('Crème fraîche', 'Schmand')).toMatch(/schon/)
    expect(await lege('Tomatensauce', 'Tomatensoße')).toMatch(/schon/)
    expect(await lege('Salz', ' ')).toMatch(/zwei Zutaten/)
    expect((await datenbank.zuordnungen.toArray()).map((z) => [z.a, z.b])).toContainEqual(['Schmand', 'Crème fraîche'])
    expect(await datenbank.zuordnungen.count()).toBe(1)
  })
  it.each([['Hafermilch', 'Milch'], ['Vegane Butter', 'Butter'], ['Räuchertofu', 'Hack'], ['Veganer Käse', 'Käse']])(
    'setzt %s und %s nicht gleich', async (a, b) => {
      expect(await lege(a, b)).toMatch(/Pflanzliches/)
      expect(await datenbank.zuordnungen.count()).toBe(0)
    })
  it('erkennt die Mischung auch über Umwege, erlaubt aber Harmloses', async () => {
    expect(await lege('Oatly', 'Hafermilch')).toBeUndefined()
    expect(await lege('Oatly', 'Vollmilch')).toMatch(/Pflanzliches/)
    expect(await lege('Sojasoße', 'Tamari')).toBeUndefined()
    expect(await lege('Haferflocken', 'Flocken')).toBeUndefined()
    expect(await lege('Hafermilch', 'Sojamilch')).toBeUndefined()
  })
  it('kommt mit der Sicherung zurück, und ältere Sicherungen bleiben lesbar', async () => {
    await lege('Schmand', 'Crème fraîche')
    const vorher = await datenbank.zuordnungen.toArray()
    const text = await erstelleSicherung(datenbank)
    await datenbank.zuordnungen.clear()
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect(await datenbank.zuordnungen.toArray()).toEqual(vorher)
    const s = JSON.parse(text)
    delete s.zuordnungen
    expect(leseSicherung(JSON.stringify(s)).zuordnungen).toEqual([])
    s.zuordnungen = [{ id: 'x', a: 'Schmand' }]
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Gleichwertige Zutat 1/)
  })
})
