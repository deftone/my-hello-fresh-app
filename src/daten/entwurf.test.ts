import { describe, expect, it } from 'vitest'
import { alsEntwurf, ausEntwurf } from './entwurf'
import { GRUNDSTOCK } from './grundstock'

describe('Formular', () => {
  it.each(GRUNDSTOCK.map((r) => [r.titel, r] as const))('verändert %s beim Öffnen und Speichern nicht', (_, rezept) => {
    expect(ausEntwurf(alsEntwurf(rezept))).toEqual({ inhalt: rezept, fehler: [] })
  })
  it('entfernt Regeln, deren Zutat gelöscht wurde', () => {
    const e = alsEntwurf(GRUNDSTOCK[3])
    e.zutaten = e.zutaten.filter((z) => z.id !== 'z3' && z.id !== 'z4')
    const { inhalt, fehler } = ausEntwurf(e)
    expect(fehler).toEqual([])
    expect(inhalt.varianten[0]).toMatchObject({ weglassen: [], ersetzen: [] })
  })
  it('meldet Unlesbares und behält große Zahlen', () => {
    expect(ausEntwurf({ ...alsEntwurf(), titel: 'X', portionen: 'viele' }).fehler).toEqual([
      '„X“: Die Portionen müssen eine Zahl größer als 0 sein.',
    ])
    const r = { ...GRUNDSTOCK[0]!, zutaten: [{ ...GRUNDSTOCK[0]!.zutaten[0]!, menge: 1200 }] }
    expect(ausEntwurf(alsEntwurf(r)).inhalt.zutaten[0]!.menge).toBe(1200)
  })
})
