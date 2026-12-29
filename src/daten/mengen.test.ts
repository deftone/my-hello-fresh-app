import { describe, expect, it } from 'vitest'
import { berechneZutaten, formatiereMenge, formatiereRezeptmenge, leseZahl } from './mengen'
import type { RezeptInhalt, Variante } from './rezept'

const variante: Variante = {
  name: 'Kinder', hinweise: '', weglassen: ['b'],
  hinzufuegen: [{ name: 'Hack', menge: 200, einheit: 'g', bereich: 'Kühlregal' }],
  ersetzen: [{ id: 'c', durch: { name: 'Käse', menge: 80, einheit: 'g', bereich: 'Kühlregal' } }],
}
const rezept: RezeptInhalt = {
  titel: 'Test', ernaehrung: 'vegan', portionen: 4, tags: [], schritte: [], varianten: [variante],
  zutaten: [
    { id: 'a', name: 'Nudeln', menge: 400, einheit: 'g', bereich: 'Trockenwaren' },
    { id: 'b', name: 'Spinat', menge: 100, einheit: 'g', bereich: 'Obst und Gemüse' },
    { id: 'c', name: 'Hefeflocken', menge: 40, einheit: 'g', bereich: 'Trockenwaren' },
    { id: 'd', name: 'Salz', einheit: '', bereich: 'Gewürze und Öle' },
  ],
}
const kurz = (v?: Variante, ich = 1, kinder = 1.5) =>
  berechneZutaten(rezept, ich, kinder, v).map((z) => [z.zutat.name, z.mengeIch, z.mengeKinder, z.mengeGesamt])

describe('Mengenumrechnung', () => {
  it('rechnet ohne Variante getrennt und zusammen um', () => {
    expect(kurz()).toEqual([
      ['Nudeln', 100, 150, 250], ['Spinat', 25, 37.5, 62.5], ['Hefeflocken', 10, 15, 25], ['Salz', undefined, undefined, undefined],
    ])
  })
  it('rechnet das Beispiel mit zwei Versionen aus REZEPTFORMAT.md', () => {
    const hack: Variante = {
      name: 'Kinder', hinweise: '', weglassen: [], hinzufuegen: [],
      ersetzen: [{ id: 'z2', durch: { name: 'Hack', menge: 200, einheit: 'g', bereich: 'Kühlregal' } }],
    }
    const bolognese: RezeptInhalt = {
      ...rezept, portionen: 2, varianten: [hack], zutaten: [
        { id: 'z1', name: 'Nudeln', menge: 200, einheit: 'g', bereich: 'Trockenwaren' },
        { id: 'z2', name: 'Linsen', menge: 200, einheit: 'g', bereich: 'Trockenwaren' },
      ],
    }
    expect(berechneZutaten(bolognese, 1, 1.5, hack).map((z) => [z.zutat.name, z.mengeGesamt]))
      .toEqual([['Nudeln', 250], ['Linsen', 100], ['Hack', 150]])
  })
  it('lässt weg, ersetzt und ergänzt nur für die Kinder', () => {
    expect(kurz(variante)).toEqual([
      ['Nudeln', 100, 150, 250], ['Spinat', 25, undefined, 25], ['Hefeflocken', 10, undefined, 10],
      ['Käse', undefined, 30, 30], ['Salz', undefined, undefined, undefined], ['Hack', undefined, 75, 75],
    ])
  })
  it('zeigt bei null eigenen Portionen nur das Essen der Kinder', () => {
    expect(kurz(variante, 0).map((z) => z[0])).toEqual(['Nudeln', 'Käse', 'Salz', 'Hack'])
  })
})

describe('Mengen schreiben und lesen', () => {
  it.each([
    [250, 'g', '250 g'], [1250, 'g', '1,25 kg'], [0.3, 'kg', '300 g'], [312.5, 'ml', '315 ml'], [998, 'g', '1 kg'],
    [1.5, 'EL', '1½ EL'], [0.05, 'TL', '¼ TL'], [2, 'Stück', '2 Stück'], [3, '', '3'],
  ] as const)('%s %s wird %s', (menge, einheit, text) => expect(formatiereMenge(menge, einheit)).toBe(text))

  it.each([
    [312, 'g', '312 g'], [1.2, 'kg', '1,2 kg'], [998, 'ml', '998 ml'], [1.5, 'EL', '1½ EL'], [0.3, 'Stück', '0,3 Stück'], [3, '', '3'],
  ] as const)('lässt %s %s im Rezept als %s stehen', (menge, einheit, text) => expect(formatiereRezeptmenge(menge, einheit)).toBe(text))

  it('versteht Komma, Punkt und Bruch', () => {
    expect(['1,5', '1.5', '1/2', '', 'viel'].map(leseZahl)).toEqual([1.5, 1.5, 0.5, undefined, NaN])
  })
})
