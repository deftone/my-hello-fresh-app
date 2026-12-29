import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { ladeGrundstock } from './grundstock'
import { montagVon, plusTage } from './kalender'
import { planeGericht, setzeFrei } from './plan'
import { speichereRezept } from './rezepte'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'
import { PLAN_TAGE, aktualisiereVerlauf } from './verlauf'

const HEUTE = '2026-12-28'
const vor = (tage: number) => plusTage(HEUTE, -tage)
const A = 'grundstock-1', B = 'grundstock-2'

let datenbank: AppDatenbank
beforeEach(async () => { datenbank = new AppDatenbank('test-verlauf'); await ladeGrundstock(datenbank) })
afterEach(async () => { await datenbank.delete() })

const plane = (tag: string, id = A) => planeGericht(tag, id, 'alle', datenbank)
const pflege = (tag = HEUTE) => aktualisiereVerlauf(tag, datenbank)
const zuletzt = async (id = A) => (await datenbank.rezepte.get(id))!.zuletztGekocht
const geplant = async () => (await datenbank.gerichte.orderBy('tag').toArray()).map((g) => g.tag)

describe('Zuletzt gekocht', () => {
  it('trägt den jüngsten vergangenen Tag ein, heute und später zählen noch nicht', async () => {
    for (const tag of [vor(3), vor(9), HEUTE, plusTage(HEUTE, 2)]) await plane(tag)
    await plane(HEUTE, B)
    await pflege()
    expect([await zuletzt(), await zuletzt(B)]).toEqual([vor(3), undefined])
    await pflege(plusTage(HEUTE, 1))
    expect([await zuletzt(), await zuletzt(B)]).toEqual([HEUTE, HEUTE])
  })
  it('überschreibt ein neueres Datum nie mit einem älteren', async () => {
    await datenbank.rezepte.update(A, { zuletztGekocht: vor(1) })
    await plane(vor(5))
    await pflege()
    expect(await zuletzt()).toBe(vor(1))
  })
  it('zählt mehrere Gerichte am selben Tag, aber keine Tage ohne Kochen', async () => {
    await plane(vor(1))
    await plane(vor(1), B)
    await setzeFrei(vor(2), true, datenbank)
    await pflege()
    expect([await zuletzt(), await zuletzt(B)]).toEqual([vor(1), vor(1)])
  })
  it('bleibt beim Bearbeiten des Rezepts erhalten', async () => {
    await plane(vor(1))
    await pflege()
    const { id, erstelltAm: _e, geaendertAm: _g, zuletztGekocht: _z, ...inhalt } = (await datenbank.rezepte.get(A))!
    await speichereRezept({ ...inhalt, titel: 'Neu' }, id, undefined, datenbank)
    expect(await datenbank.rezepte.get(A)).toMatchObject({ titel: 'Neu', zuletztGekocht: vor(1) })
  })
  it('kommt mit der Sicherung zurück, Unsinn wird abgelehnt', async () => {
    await plane(vor(1))
    await pflege()
    const text = await erstelleSicherung(datenbank)
    await datenbank.rezepte.clear()
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect([await zuletzt(), await zuletzt(B)]).toEqual([vor(1), undefined])
    const s = JSON.parse(text)
    s.rezepte[0].zuletztGekocht = 'neulich'
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Zuletzt gekocht/)
  })
})

describe('Alte Wochenpläne', () => {
  it('löscht nach drei Monaten Gerichte, Einkaufszettel und freie Tage, aber nicht das Datum am Rezept', async () => {
    for (const tag of [vor(120), vor(PLAN_TAGE), vor(1)]) await plane(tag)
    await setzeFrei(vor(121), true, datenbank)
    await setzeFrei(vor(2), true, datenbank)
    await plane(vor(122), B)
    for (const g of await datenbank.gerichte.toArray()) {
      await datenbank.zettel.add({
        id: g.id, woche: montagVon(g.tag), gerichtId: g.id, titel: 'x', name: 'Reis', bereich: 'Trockenwaren', einheit: 'g', status: 'offen',
      })
    }
    await pflege()
    expect(await geplant()).toEqual([vor(PLAN_TAGE), vor(1)])
    expect(await datenbank.zettel.count()).toBe(2)
    expect((await datenbank.freieTage.toArray()).map((f) => f.tag)).toEqual([vor(2)])
    expect([await zuletzt(), await zuletzt(B)]).toEqual([vor(1), vor(122)])
    expect(await datenbank.rezepte.count()).toBe(10)
  })
})
