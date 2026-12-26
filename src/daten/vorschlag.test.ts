import { describe, expect, it } from 'vitest'
import { plusTage } from './kalender'
import type { Kuehlgut } from './kuehlschrank'
import type { Gericht } from './plan'
import type { Einheit, Rezept, Variante, ZutatOhneId } from './rezept'
import { abzugFuer, bewerteRezepte, nutztText, punkteFuer, type Planungsdaten } from './vorschlag'

// Ein Montag.
const MO = '2026-12-28'
const DI = plusTage(MO, 1), MI = plusTage(MO, 2), DO = plusTage(MO, 3), FR = plusTage(MO, 4)

const zutat = (name: string, menge?: number, einheit: Einheit = 'g'): ZutatOhneId => ({ name, menge, einheit, bereich: 'Sonstiges' })
const kinder = (hinzufuegen: ZutatOhneId[]): Variante => ({ name: 'Kinder', hinzufuegen, weglassen: [], ersetzen: [], hinweise: '' })
/** Mit 2,5 Portionen, damit die Mengen im Rezept genau dem Bedarf der Familie entsprechen. */
const rezept = (titel: string, zutaten: ZutatOhneId[], varianten: Variante[] = []): Rezept => ({
  id: titel, titel, ernaehrung: 'vegan', portionen: 2.5, tags: [], schritte: [], varianten, erstelltAm: '', geaendertAm: '',
  zutaten: zutaten.map((z, i) => ({ ...z, id: `z${i}` })),
})
const gut = (name: string, bis: string, menge?: number, einheit?: Kuehlgut['einheit'], mehr: Partial<Kuehlgut> = {}): Kuehlgut =>
  ({ id: `${name}-${bis}`, name, bis, menge, einheit, seit: '2026-12-20', zustand: 'frisch', rest: false, ...mehr })
const plan = (tag: string, rezeptId: string, mehr: Partial<Gericht> = {}): Gericht => ({ id: `${tag}-${rezeptId}`, tag, rezeptId, fuer: 'alle', ...mehr })

const AUFLAUF = rezept('Kartoffelauflauf mit Tomatensoße', [zutat('Kartoffeln', 600), zutat('Passierte Tomaten', 400, 'ml')])
const BOLOGNESE = rezept('Linsenbolognese', [zutat('Rote Linsen', 200), zutat('Tomatensoße', 500, 'ml')])
const CURRY = rezept('Kichererbsencurry', [zutat('Kichererbsen', 1, 'Dose'), zutat('Kokosmilch', 400, 'ml')])
const PUEREE = rezept('Püree', [zutat('Kartoffeln', 600)])

const daten = (mehr: Partial<Planungsdaten>): Planungsdaten => ({
  heute: MO, gerichte: [], rezepte: [CURRY, BOLOGNESE, AUFLAUF, PUEREE], kuehlschrank: [], vorlieben: [],
  einstellungen: { id: 'haupt', eigenePortionen: 1, kinder: [{ name: 'A', portionen: 0.75 }, { name: 'B', portionen: 0.75 }] }, ...mehr,
})
const punkte = (d: Planungsdaten, tag: string, titel: string, ...rest: [Gericht['fuer']?, string?]) =>
  bewerteRezepte(d, tag, ...rest).find((b) => b.rezept.titel === titel)!.punkte

describe('Punkte', () => {
  it.each([[0, 3], [2, 3], [3, 2], [5, 2], [6, 1], [40, 1], [-1, 0]])('gibt bei %i Tagen Resthaltbarkeit %i Punkte', (tage, erwartet) => {
    expect(punkteFuer(plusTage(MO, tage), MO)).toBe(erwartet)
  })
  it.each([[1, 3], [14, 3], [15, 2], [28, 2], [29, 1], [56, 1], [57, 0]])('zieht für vor %i Tagen Gekochtes %i Punkte ab', (tage, erwartet) => {
    expect(abzugFuer(plusTage(MO, -tage), MO)).toBe(erwartet)
  })
  it('zieht für nie Gekochtes nichts ab', () => expect(abzugFuer(undefined, MO)).toBe(0))
  it('rechnet das Beispiel aus dem Plan: 4, 1 und 0', () => {
    const d = daten({ rezepte: [CURRY, BOLOGNESE, AUFLAUF], kuehlschrank: [gut('Tomatensoße', plusTage(MO, 7)), gut('Kartoffeln', MI)] })
    const ergebnis = bewerteRezepte(d, MO)
    expect(ergebnis.map((b) => [b.rezept.titel, b.punkte])).toEqual([
      ['Kartoffelauflauf mit Tomatensoße', 4], ['Linsenbolognese', 1], ['Kichererbsencurry', 0],
    ])
    expect(ergebnis[0]!.treffer.map((t) => t.name)).toEqual(['Kartoffeln', 'Tomatensoße'])
  })
  it('zählt Abgelaufenes und Reste nicht', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', MI)] })
    expect([punkte(d, MI, 'Püree'), punkte(d, DO, 'Püree')]).toEqual([3, 0])
    expect(punkte(daten({ kuehlschrank: [gut('Kartoffeln', MI, undefined, undefined, { rest: true })] }), MO, 'Püree')).toBe(0)
  })
  it('zählt jede Zutat nur einmal, auch bei zwei Packungen und doppelter Nennung', () => {
    const doppelt = rezept('Doppelt', [zutat('Kartoffeln', 100), zutat('Kartoffel', 100)], [kinder([zutat('Kartoffeln', 50)])])
    expect(punkte(daten({ rezepte: [doppelt], kuehlschrank: [gut('Kartoffeln', MI), gut('Kartoffeln', FR)] }), MO, 'Doppelt')).toBe(3)
  })
  it('zählt die Kinder-Variante nur, wenn die Kinder mitessen', () => {
    const d = daten({ rezepte: [rezept('Pfanne', [zutat('Reis', 200)], [kinder([zutat('Hackfleisch', 200)])])], kuehlschrank: [gut('Hackfleisch', MO)] })
    expect([punkte(d, MO, 'Pfanne', 'alle'), punkte(d, MO, 'Pfanne', 'kinder'), punkte(d, MO, 'Pfanne', 'ich')]).toEqual([3, 3, 0])
  })
  it('berücksichtigt Vorlieben und eigene Zuordnungen', () => {
    const d = daten({ rezepte: [rezept('Nudeln', [zutat('Nudeln', 400)])], kuehlschrank: [gut('Vollkornnudeln', MI)] })
    expect(punkte(d, MO, 'Nudeln')).toBe(0)
    expect(punkte({ ...d, vorlieben: [{ id: 'nudel', von: 'Nudeln', zu: 'Vollkornnudeln' }] }, MO, 'Nudeln')).toBe(3)
    expect(punkte({ ...d, zuordnungen: [{ id: 'z', a: 'Nudeln', b: 'Vollkornnudeln' }] }, MO, 'Nudeln')).toBe(3)
  })
  it('löst Gleichstand auf: früher Ablaufendes, länger nicht Gekochtes, Alphabet', () => {
    const titel = (d: Planungsdaten) => bewerteRezepte(d, MO).map((b) => b.rezept.titel)
    const [a, b, c] = [rezept('A', [zutat('Reis')]), rezept('B', [zutat('Lauch')]), rezept('C', [zutat('Lauch')])]
    const kuehlschrank = [gut('Reis', MI), gut('Lauch', DI)]
    expect(titel(daten({ rezepte: [c, a, b], kuehlschrank }))).toEqual(['B', 'C', 'A'])
    expect(titel(daten({ rezepte: [c, a, { ...b, zuletztGekocht: '2026-12-01' }], kuehlschrank }))).toEqual(['C', 'B', 'A'])
    expect(titel(daten({ rezepte: [{ ...c, zuletztGekocht: '2026-12-01' }, a, { ...b, zuletztGekocht: '2026-11-01' }], kuehlschrank }))).toEqual(['B', 'C', 'A'])
  })
  it('lässt bei leerem Kühlschrank alle Rezepte mit 0 Punkten stehen', () => {
    expect(bewerteRezepte(daten({}), MO).map((b) => b.punkte)).toEqual([0, 0, 0, 0])
  })
})

describe('Begründung', () => {
  const t = (name: string, bis: string) => ({ name, bis, punkte: 1 })
  it('nennt die Zutaten mit ihrer Frist', () => {
    expect(nutztText([t('Kartoffeln', MI)], MO)).toBe('Nutzt Kartoffeln (bis Mittwoch)')
    expect(nutztText([t('Lauch', MO), t('Tofu', DI), t('Reis', '2027-01-12')], MO)).toBe('Nutzt Lauch (bis heute), Tofu (bis morgen) und Reis (bis 12. Januar)')
  })
  it('kürzt lange Aufzählungen', () => {
    expect(nutztText(['A', 'B', 'C', 'D', 'E'].map((n) => t(n, DI)), MO)).toBe('Nutzt A (bis morgen), B (bis morgen), C (bis morgen) und 2 weitere')
  })
})

describe('Reservierung', () => {
  it('gibt für verplante Kartoffeln keine Punkte mehr, nach dem Streichen wieder', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', FR, 600, 'g')], gerichte: [plan(MO, 'Püree')] })
    expect(punkte(d, DI, 'Püree')).toBe(0)
    expect(punkte({ ...d, gerichte: [] }, DI, 'Püree')).toBe(2)
  })
  it('zählt den Rest einer größeren Menge weiter', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', FR, 1, 'kg')], gerichte: [plan(MO, 'Püree')] })
    expect(punkte(d, DI, 'Püree')).toBe(2)
    expect(punkte({ ...d, gerichte: [plan(MO, 'Püree'), plan(MI, 'Püree')] }, DI, 'Püree')).toBe(0)
  })
  it.each([
    ['unbekannter Menge', undefined, undefined], ['anderer Einheit', 20, 'Stück'],
  ] as const)('hält bei %s alles für verplant', (_, menge, einheit) => {
    expect(punkte(daten({ kuehlschrank: [gut('Kartoffeln', FR, menge, einheit)], gerichte: [plan(MO, 'Püree')] }), DI, 'Püree')).toBe(0)
  })
  it('nimmt erst die passende Menge und lässt Unklares in Ruhe, wenn sie reicht', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', MI), gut('Kartoffeln', FR, 600, 'g')], gerichte: [plan(MO, 'Püree')] })
    expect(punkte(d, DI, 'Püree')).toBe(3)
  })
  it('hängt nicht davon ab, in welcher Reihenfolge die Tage gefüllt wurden', () => {
    const kuehlschrank = [gut('Kartoffeln', FR, 600, 'g')]
    expect(punkte(daten({ kuehlschrank, gerichte: [plan(DO, 'Püree')] }), DI, 'Püree')).toBe(0)
    const beide = [plan(DO, 'Püree'), plan(MO, 'Püree')]
    expect(bewerteRezepte(daten({ kuehlschrank, gerichte: beide }), DI)).toEqual(bewerteRezepte(daten({ kuehlschrank, gerichte: beide.toReversed() }), DI))
  })
  it('gibt beim Ersetzen frei, was das alte Gericht verbraucht', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', FR, 600, 'g')], gerichte: [plan(DI, 'Püree')] })
    expect([punkte(d, DI, 'Püree'), punkte(d, DI, 'Püree', 'alle', `${DI}-Püree`)]).toEqual([0, 2])
  })
  it('reserviert nichts für vergangene Tage, gelöschte Rezepte oder erst nach dem Ablauf', () => {
    const kuehlschrank = [gut('Kartoffeln', MI, 600, 'g')]
    for (const g of [plan('2026-12-27', 'Püree'), plan(MO, 'gibt es nicht'), plan(DO, 'Püree')]) {
      expect(punkte(daten({ kuehlschrank, gerichte: [g] }), DI, 'Püree')).toBe(3)
    }
  })
  it('zählt mehrere Gerichte am selben Tag und nur die Portionen, die mitessen', () => {
    const kuehlschrank = [gut('Kartoffeln', FR, 600, 'g')]
    // Nur für mich sind es 240 g, für die Kinder 360 g.
    const nurIch = [plan(MO, 'Püree', { fuer: 'ich' })]
    expect(punkte(daten({ kuehlschrank, gerichte: nurIch }), MO, 'Püree', 'kinder')).toBe(2)
    expect(punkte(daten({ kuehlschrank, gerichte: [...nurIch, plan(MO, 'Püree', { id: 'k', fuer: 'kinder' })] }), DI, 'Püree')).toBe(0)
  })
  it('reserviert mehr, wenn ein Gericht mehr Portionen hat', () => {
    const kuehlschrank = [gut('Kartoffeln', FR, 800, 'g')]
    // Zwei Erwachsene statt einem brauchen 840 g statt 600 g.
    const mit = (portionen?: Gericht['portionen']) => daten({ kuehlschrank, gerichte: [plan(MO, 'Püree', { portionen })] })
    expect([punkte(mit(), DI, 'Püree'), punkte(mit({ erwachsene: 2 }), DI, 'Püree')]).toEqual([2, 0])
  })
  it('verändert den gespeicherten Kühlschrank nicht', () => {
    const d = daten({ kuehlschrank: [gut('Kartoffeln', FR, 1, 'kg')], gerichte: [plan(MO, 'Püree')] })
    const vorher = structuredClone(d)
    bewerteRezepte(d, DI)
    expect(d).toEqual(vorher)
  })
})
