import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { ladeGrundstock } from './grundstock'
import { heute, istTag, montagVon, plusTage, tageAb, wochenName } from './kalender'
import { STANDARD, aendereEinstellungen } from './einstellungen'
import { abweichung, aendereGericht, aenderePortionen, naechstesFuer, planeGericht, portionenVon, setzeFrei, stoesstZusammen, streicheGericht, tauscheTage, verschiebeGerichte, verschiebeZiele, type FuerWen } from './plan'
import { loescheRezept } from './rezepte'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'

const MO = '2026-12-28'
const DI = '2026-12-29'
const MI = '2026-12-30'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test-plan') })
afterEach(async () => { await datenbank.delete() })

const plane = (tag: string, rezeptId: string, fuer: FuerWen = 'alle') => planeGericht(tag, rezeptId, fuer, datenbank)
/** Alle Gerichte eines Tages als „rezept:fuer“. */
const am = async (tag: string) =>
  (await datenbank.gerichte.where('tag').equals(tag).toArray()).map((g) => `${g.rezeptId}:${g.fuer}`).sort()
const idVon = async (rezeptId: string) => (await datenbank.gerichte.filter((g) => g.rezeptId === rezeptId).first())!.id
const verschiebe = async (rezeptId: string, ziel: string) => verschiebeGerichte([await idVon(rezeptId)], ziel, datenbank)

describe('Kalender', () => {
  it('findet den Montag, auch am Sonntag und über den Jahreswechsel', () => {
    expect([MO, '2027-01-01', '2027-01-03'].map(montagVon)).toEqual([MO, MO, MO])
    expect(montagVon('2027-01-04')).toBe('2027-01-04')
  })
  it('rechnet über die Zeitumstellung und Schalttage', () => {
    expect(plusTage('2027-03-27', 2)).toBe('2027-03-29')
    expect(plusTage('2027-11-01', -1)).toBe('2027-10-31')
    expect(tageAb('2028-02-28', 3)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01'])
  })
  it('nimmt den Tag der Ortszeit', () => {
    expect(heute(new Date(2026, 11, 28, 0, 5))).toBe(MO)
    expect(heute(new Date(2026, 11, 28, 23, 55))).toBe(MO)
  })
  it('erkennt ungültige Tage', () => {
    expect([MO, '2027-02-29', '2027-13-01', 'heute', undefined].map(istTag)).toEqual([true, false, false, false, false])
  })
  it('benennt die Wochen', () => {
    expect([MO, '2027-01-04', '2026-12-21', '2027-01-11'].map((m) => wochenName(m, MI)))
      .toEqual(['Diese Woche', 'Nächste Woche', 'Letzte Woche', 'Woche ab 11. Januar'])
  })
})

describe('Planen', () => {
  it('teilt „für alle“ auf, wenn die Kinder etwas Eigenes bekommen', async () => {
    await plane(MO, 'a')
    expect(naechstesFuer(await datenbank.gerichte.toArray())).toBe('kinder')
    await plane(MO, 'b', 'kinder')
    expect(await am(MO)).toEqual(['a:ich', 'b:kinder'])
  })
  it('lässt mehrere Gerichte für alle zu', async () => {
    await plane(MO, 'suppe')
    await plane(MO, 'kuchen')
    expect(await am(MO)).toEqual(['kuchen:alle', 'suppe:alle'])
  })
  it('tauscht das Rezept aus und streicht', async () => {
    await plane(MO, 'a', 'kinder')
    await aendereGericht(await idVon('a'), { rezeptId: 'b' }, datenbank)
    expect(await am(MO)).toEqual(['b:kinder'])
    await streicheGericht(await idVon('b'), datenbank)
    expect(await am(MO)).toEqual([])
  })
  it('hebt „kein Kochen“ auf, sobald etwas geplant oder dorthin verschoben wird', async () => {
    await setzeFrei(MO, true, datenbank)
    await setzeFrei(DI, true, datenbank)
    await plane(MO, 'a')
    await setzeFrei(MO, true, datenbank)
    expect(await datenbank.freieTage.toCollection().primaryKeys()).toEqual([DI])
    await verschiebe('a', DI)
    expect(await datenbank.freieTage.count()).toBe(0)
  })
})

describe('Verschieben', () => {
  it('geht in die Vorwoche, aber nie vor heute', () => {
    const grenzen = (montag: string, heute: string) => {
      const ziele = verschiebeZiele(montag, heute)
      return [ziele[0], ziele.at(-1)]
    }
    // Aktuelle, nächste, übernächste und vergangene Woche, gesehen am Mittwoch.
    expect(grenzen(MO, MI)).toEqual([MI, '2027-01-10'])
    expect(grenzen('2027-01-04', MI)).toEqual([MI, '2027-01-17'])
    expect(grenzen('2027-01-11', MI)).toEqual(['2027-01-04', '2027-01-24'])
    expect(grenzen('2026-12-14', MI)).toEqual([MI, '2027-01-10'])
  })
  it('zieht auf einen leeren Tag um, auch in die nächste Woche', async () => {
    await plane(MO, 'a')
    await verschiebe('a', '2027-01-04')
    expect([await am(MO), await am('2027-01-04')]).toEqual([[], ['a:alle']])
  })
  it('tauscht mit einem belegten Tag', async () => {
    await plane(MO, 'a')
    await plane(DI, 'b')
    await plane(MI, 'c')
    await tauscheTage(MO, MI, datenbank)
    expect([await am(MO), await am(DI), await am(MI)]).toEqual([['c:alle'], ['b:alle'], ['a:alle']])
  })
  it('stellt ein Kindergericht neben ein Gericht nur für mich', async () => {
    await plane(MO, 'a', 'kinder')
    await plane(DI, 'b', 'ich')
    await verschiebe('a', DI)
    expect([await am(MO), await am(DI)]).toEqual([[], ['a:kinder', 'b:ich']])
  })
  it('tauscht ganze Tage, damit niemand zwei Mittagessen hat', async () => {
    await plane(MO, 'a', 'ich')
    await plane(MO, 'b', 'kinder')
    await plane(DI, 'c')
    await tauscheTage(MO, DI, datenbank)
    expect([await am(MO), await am(DI)]).toEqual([['c:alle'], ['a:ich', 'b:kinder']])
  })
  it('stellt einzelne oder alle Gerichte eines Tages zu einem belegten Tag dazu', async () => {
    for (const r of ['a', 'b', 'c']) await plane(MO, r)
    await plane(DI, 'd')
    await verschiebe('a', DI)
    expect([await am(MO), await am(DI)]).toEqual([['b:alle', 'c:alle'], ['a:alle', 'd:alle']])
    await verschiebeGerichte([await idVon('b'), await idVon('c')], DI, datenbank)
    expect([await am(MO), await am(DI)]).toEqual([[], ['a:alle', 'b:alle', 'c:alle', 'd:alle']])
  })
  it('fragt nur nach, wenn sonst jemand zwei Mittagessen hätte', () => {
    const g = (fuer: FuerWen) => ({ id: fuer, tag: MO, rezeptId: 'x', fuer })
    expect(stoesstZusammen([g('alle')], [g('ich')])).toBe(true)
    expect(stoesstZusammen([g('ich'), g('kinder')], [g('kinder')])).toBe(true)
    expect(stoesstZusammen([g('kinder')], [g('ich')])).toBe(false)
    expect(stoesstZusammen([g('alle')], [])).toBe(false)
  })
  it('lässt beim Verschieben auf denselben Tag alles stehen', async () => {
    await plane(MO, 'a')
    await verschiebe('a', MO)
    expect(await am(MO)).toEqual(['a:alle'])
  })
})

describe('Plan und übrige Daten', () => {
  beforeEach(async () => {
    await ladeGrundstock(datenbank)
    await plane(MO, 'grundstock-1')
    await plane(DI, 'grundstock-2', 'kinder')
    await setzeFrei(MI, true, datenbank)
  })
  it('entfernt gelöschte Rezepte aus dem Plan', async () => {
    await loescheRezept('grundstock-1', datenbank)
    expect((await datenbank.gerichte.toArray()).map((g) => g.rezeptId)).toEqual(['grundstock-2'])
  })
  it('sichert den Plan und stellt ihn wieder her', async () => {
    const gerichte = await datenbank.gerichte.toArray()
    const text = await erstelleSicherung(datenbank)
    await streicheGericht(gerichte[0]!.id, datenbank)
    await setzeFrei(MO, true, datenbank)
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect(await datenbank.gerichte.toArray()).toEqual(gerichte)
    expect(await datenbank.freieTage.toArray()).toEqual([{ tag: MI }])
  })
  it('liest Sicherungen aus der Zeit vor dem Wochenplan', async () => {
    const { gerichte: _, freieTage: __, ...alt } = JSON.parse(await erstelleSicherung(datenbank))
    const s = leseSicherung(JSON.stringify(alt))
    expect([s.gerichte, s.freieTage]).toEqual([[], []])
  })
  it('lehnt einen beschädigten Plan ab', async () => {
    const s = JSON.parse(await erstelleSicherung(datenbank))
    s.gerichte = [{ ...s.gerichte[0], rezeptId: 'fehlt' }, { ...s.gerichte[0], tag: '2027-02-30' }]
    s.freieTage = [{ tag: 'morgen' }]
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Mittagessen 1 .*\nMittagessen 2 .*\nFreier Tag 1 /)
  })
})

it('behält Rezepte und Fotos beim Update von Etappe 2', async () => {
  const alt = new Dexie('test-plan')
  alt.version(1).stores({ einstellungen: 'id' })
  alt.version(2).stores({ rezepte: 'id', fotos: 'rezeptId' })
  await alt.table('rezepte').add({ id: 'r1', titel: 'Meins' })
  await alt.table('fotos').add({ rezeptId: 'r1', bild: new Blob(['x']) })
  alt.close()
  expect(await datenbank.rezepte.get('r1')).toEqual({ id: 'r1', titel: 'Meins' })
  expect(await datenbank.fotos.count()).toBe(1)
  expect(await datenbank.gerichte.count()).toBe(0)
})

describe('Portionen pro Gericht', () => {
  const gericht = async (rezeptId = 'a') => (await datenbank.gerichte.get(await idVon(rezeptId)))!
  const aendere = async (wer: 'erwachsene' | 'kinder', um: number) => aenderePortionen(await idVon('a'), wer, um, datenbank)

  it('gelten nur für dieses Gericht, der Standard bleibt', async () => {
    await plane(MO, 'a')
    await plane(DI, 'b')
    await aendere('erwachsene', 1)
    expect(portionenVon(await gericht(), STANDARD)).toEqual({ erwachsene: 2, kinder: 1.5 })
    expect(portionenVon(await gericht('b'), STANDARD)).toEqual({ erwachsene: 1, kinder: 1.5 })
    expect(abweichung(await gericht(), STANDARD)).toBe('Portionen: Erwachsene 2, Kinder 1,5')
    expect(abweichung(await gericht('b'), STANDARD)).toBeUndefined()
    expect(await datenbank.einstellungen.count()).toBe(0)
  })
  it('folgen dem Standard, wo nichts geändert ist, auch nach dem Zurückstellen', async () => {
    await plane(MO, 'a')
    await aendere('erwachsene', 1)
    await aendereEinstellungen((alt) => ({ ...alt, kinder: [{ name: 'Kind', portionen: 1 }] }), datenbank)
    const e = (await datenbank.einstellungen.get('haupt'))!
    expect(portionenVon(await gericht(), e)).toEqual({ erwachsene: 2, kinder: 1 })
    await aendere('erwachsene', -1)
    expect((await gericht()).portionen).toBeUndefined()
  })
  it('bleiben beim Verschieben und bei „Für wen“ erhalten und gehen nie auf 0', async () => {
    await plane(MO, 'a')
    await aendere('kinder', -9)
    await aendere('erwachsene', 99)
    await verschiebe('a', MI)
    expect(portionenVon(await gericht(), STANDARD)).toEqual({ erwachsene: 20, kinder: 0.25 })
    await aendereGericht(await idVon('a'), { fuer: 'ich' }, datenbank)
    expect(portionenVon(await gericht(), STANDARD)).toEqual({ erwachsene: 20, kinder: 0 })
  })
  it('kommen mit der Sicherung zurück, Unsinn wird abgelehnt', async () => {
    await ladeGrundstock(datenbank)
    await plane(MO, 'grundstock-1')
    await aenderePortionen(await idVon('grundstock-1'), 'erwachsene', 1, datenbank)
    const text = await erstelleSicherung(datenbank)
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect((await gericht('grundstock-1')).portionen).toEqual({ erwachsene: 2 })
    const s = JSON.parse(text)
    s.gerichte[0].portionen = { erwachsene: 'viele' }
    expect(() => leseSicherung(JSON.stringify(s))).toThrow(/Mittagessen 1/)
  })
})
