import { describe, expect, it } from 'vitest'
import { ALLE_NAMEN } from './haltbarkeit'
import { GLEICHWERTIG, erstelleErkennung, vereinheitliche } from './zutaten'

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
