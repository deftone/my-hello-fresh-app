import { expect, it } from 'vitest'
import { alsStil, gezoomt, istAusschnitt, MAX_ZOOM, MITTE, verschoben } from './ausschnitt'

const rahmen = { breite: 100, hoehe: 100 }
/** Doppelt so breit wie hoch: Im Rahmen stehen 100 Pixel über, nur waagerecht. */
const breit = { breite: 400, hoehe: 200 }

it('verschiebt mit dem Finger und höchstens bis zum Rand', () => {
  expect(verschoben(MITTE, 25, 30, rahmen, breit)).toEqual({ x: 0.25, y: 0.5, zoom: 1 })
  expect(verschoben(MITTE, -900, 0, rahmen, breit).x).toBe(1)
  expect(verschoben(MITTE, 900, 0, rahmen, breit).x).toBe(0)
})

it('hält beim Vergrößern die Stelle unter den Fingern fest', () => {
  // Links oben im Rahmen liegt Pixel 50 des gezeigten Bildes, bei doppelter Größe also Pixel 100 von 300 überstehenden.
  const a = gezoomt(MITTE, 2, { x: 0, y: 0 }, rahmen, breit)
  expect(a.x).toBeCloseTo(100 / 300)
  expect(a.y).toBe(0)
  expect(gezoomt(MITTE, 2, { x: 50, y: 50 }, rahmen, breit)).toEqual({ x: 0.5, y: 0.5, zoom: 2 })
})

it('bleibt zwischen ganz ausgefüllt und der größten Vergrößerung', () => {
  expect(gezoomt(MITTE, 0.2, { x: 50, y: 50 }, rahmen, breit)).toEqual(MITTE)
  expect(gezoomt(MITTE, 99, { x: 50, y: 50 }, rahmen, breit).zoom).toBe(MAX_ZOOM)
})

it('lässt im Rahmen nie eine Lücke', () => {
  const { width, left } = alsStil({ x: 1, y: 0, zoom: 2.5 })
  expect([width, left]).toEqual(['250%', '-150%'])
  expect(alsStil(MITTE)).toMatchObject({ width: '100%', left: '0%', top: '0%', objectPosition: '50% 50%' })
})

it('erkennt unbrauchbare Werte aus einer Sicherung', () => {
  expect([MITTE, { x: 0, y: 1, zoom: MAX_ZOOM }].every(istAusschnitt)).toBe(true)
  expect([null, undefined, 'x', {}, { x: 2, y: 0, zoom: 1 }, { x: 0, y: 0, zoom: 0.5 }, { x: '0', y: 0, zoom: 1 }].some(istAusschnitt)).toBe(false)
})
