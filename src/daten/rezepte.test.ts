import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { STANDARD, aendereEinstellungen, ladeEinstellungen } from './einstellungen'
import { GRUNDSTOCK, ladeGrundstock } from './grundstock'
import { ImportFehler, leseRezeptdatei } from './pruefung'
import type { RezeptInhalt } from './rezept'
import { ergaenzeRezepte, filtereRezepte, findeDoppelte, loescheRezept, speichereRezept } from './rezepte'
import { erinnereSpaeter, erstelleSicherung, leseSicherung, merkeExport, sollErinnern, stelleWiederHer } from './sicherung'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test-rezepte') })
afterEach(async () => { await datenbank.delete() })

const datei = (rezepte: unknown) => JSON.stringify({ formatVersion: 1, rezepte })
function meldungen(lies: () => unknown): string[] {
  try { lies() } catch (e) { if (e instanceof ImportFehler) return e.meldungen; throw e }
  return []
}
const bohnen: RezeptInhalt = { ...GRUNDSTOCK[2]!, titel: 'Bohnentopf', tags: ['Eintopf'] }

describe('Rezeptformat', () => {
  it('nimmt die Startrezepte unverändert an', () => {
    expect(GRUNDSTOCK).toHaveLength(10)
    expect(leseRezeptdatei(datei(GRUNDSTOCK))).toEqual(GRUNDSTOCK)
  })
  it('nimmt das Beispiel aus REZEPTFORMAT.md an', () => {
    const beispiel = readFileSync('REZEPTFORMAT.md', 'utf8').split('## Beispiel')[1]!
    expect(leseRezeptdatei(beispiel)[0]!.titel).toBe('Linsenbolognese')
  })
  it('vergibt fehlende Zutaten-IDs ohne Zusammenstoß', () => {
    const [r] = leseRezeptdatei(datei([{ ...bohnen, varianten: [], zutaten: [{ name: 'A' }, { id: 'z1', name: 'B' }] }]))
    expect(r!.zutaten.map((z) => z.id)).toEqual(['z2', 'z1'])
  })
  it('meldet alle Fehler mit Fundstelle', () => {
    const m = meldungen(() => leseRezeptdatei(datei([{
      titel: 'Kaputt', ernaehrung: 'veggie', portionen: 0, schritte: [],
      zutaten: [{ id: 'z1', name: 'Mehl', menge: '200', einheit: 'Tasse' }],
      varianten: [{ name: 'Kinder', weglassen: ['z9'] }],
    }])))
    expect(m).toHaveLength(5)
    expect(m.join('\n')).toContain('Rezept 1 „Kaputt“, Zutat 1 „Mehl“: Die Einheit „Tasse“ ist unbekannt')
    expect(m.join('\n')).toContain('keine Zutat mit der ID „z9“')
  })
  it('erklärt falsche Dateien', async () => {
    expect(meldungen(() => leseRezeptdatei('hallo'))[0]).toContain('kein gültiges JSON')
    expect(meldungen(() => leseRezeptdatei('{"formatVersion":2,"rezepte":[]}'))[0]).toContain('neueren Version')
    const sicherung = await erstelleSicherung(datenbank)
    expect(meldungen(() => leseRezeptdatei(sicherung))[0]).toContain('Einstellungen')
    expect(meldungen(() => leseSicherung(datei([bohnen])))[0]).toContain('Seite Rezepte')
  })
})

describe('Rezepte', () => {
  it('legt den Grundstock nur einmal an, auch nach dem Löschen', async () => {
    await Promise.all([ladeGrundstock(datenbank), ladeGrundstock(datenbank)])
    expect(await datenbank.rezepte.count()).toBe(10)
    await loescheRezept('grundstock-1', datenbank)
    await ladeGrundstock(datenbank)
    expect(await datenbank.rezepte.count()).toBe(9)
  })
  it('behält das Foto beim Bearbeiten und löscht es mit dem Rezept', async () => {
    const id = await speichereRezept(bohnen, undefined, { bild: new Blob(['x'], { type: 'image/jpeg' }), ausschnitt: { x: 0, y: 1, zoom: 2 } }, datenbank)
    await speichereRezept({ ...bohnen, titel: 'Neu' }, id, undefined, datenbank)
    expect((await datenbank.fotos.get(id))!.ausschnitt).toEqual({ x: 0, y: 1, zoom: 2 })
    await speichereRezept(bohnen, id, { bild: new Blob(['y']) }, datenbank)
    expect((await datenbank.fotos.get(id))!.ausschnitt).toBeUndefined()
    await loescheRezept(id, datenbank)
    expect(await datenbank.fotos.count()).toBe(0)
  })
  it('sucht in Titel und Zutaten und filtert nach Tags und Ernährung', async () => {
    await ladeGrundstock(datenbank)
    const alle = await datenbank.rezepte.toArray()
    const titel = (f: Partial<Parameters<typeof filtereRezepte>[1]>) =>
      filtereRezepte(alle, { suche: '', tags: [], ...f }).map((r) => r.titel)
    expect(titel({ suche: 'KOKOS' })).toEqual(['Kichererbsen-Curry'])
    expect(titel({ tags: ['Nudeln'] })).toEqual(['Linsenbolognese', 'Nudeln mit Paprika-Cashew-Soße'])
    expect(titel({ ernaehrung: 'omni' })).toEqual(['Fischstäbchen mit Kartoffelpüree'])
  })
  it('erkennt gleiche Titel und überschreibt nichts', async () => {
    const id = await speichereRezept(bohnen, undefined, undefined, datenbank)
    const neue = [{ ...bohnen, titel: ' bohnentopf ' }, { ...bohnen, titel: 'Neu' }, { ...bohnen, titel: 'NEU' }]
    expect(findeDoppelte(neue, ['Bohnentopf'])).toEqual([true, false, true])
    await ergaenzeRezepte(neue, datenbank)
    expect(await datenbank.rezepte.count()).toBe(4)
    expect((await datenbank.rezepte.get(id))!.titel).toBe('Bohnentopf')
  })
})

describe('Sicherung', () => {
  it('stellt nach dem Löschen aller Daten alles samt Fotos wieder her', async () => {
    await ladeGrundstock(datenbank)
    await aendereEinstellungen((alt) => ({ ...alt, eigenePortionen: 1.25 }), datenbank)
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256)
    const id = await speichereRezept(bohnen, undefined, { bild: new Blob([bytes], { type: 'image/jpeg' }), ausschnitt: { x: 0.3, y: 0.7, zoom: 1.5 } }, datenbank)
    const vorher = await datenbank.rezepte.toArray()
    const text = await erstelleSicherung(datenbank)

    await datenbank.delete()
    datenbank = new AppDatenbank('test-rezepte')
    await ladeGrundstock(datenbank)
    await stelleWiederHer(leseSicherung(text), datenbank)

    expect(await datenbank.rezepte.toArray()).toEqual(vorher)
    expect((await ladeEinstellungen(datenbank)).eigenePortionen).toBe(1.25)
    const { bild: foto, ausschnitt } = (await datenbank.fotos.get(id))!
    expect(ausschnitt).toEqual({ x: 0.3, y: 0.7, zoom: 1.5 })
    expect(foto.type).toBe('image/jpeg')
    expect(new Uint8Array(await foto.arrayBuffer())).toEqual(bytes)
  })
  it('lehnt beschädigte Sicherungen ab', async () => {
    await ladeGrundstock(datenbank)
    const s = JSON.parse(await erstelleSicherung(datenbank))
    s.rezepte[1].id = s.rezepte[0].id
    s.fotos = [{ rezeptId: 'fehlt', bild: 'data:image/jpeg;base64,AA==' }]
    s.einstellungen = {}
    expect(meldungen(() => leseSicherung(JSON.stringify(s)))).toHaveLength(3)
  })
  it('erinnert erst nach Ablauf der Frist', async () => {
    const start = new Date('2026-12-24T12:00:00Z')
    const nach = (tage: number) => new Date(start.getTime() + tage * 86_400_000)
    const faellig = async (tage: number) => sollErinnern(await ladeEinstellungen(datenbank), nach(tage))
    await ladeGrundstock(datenbank, start)
    expect([await faellig(13), await faellig(14)]).toEqual([false, true])
    await merkeExport(datenbank, start)
    expect([await faellig(6), await faellig(7)]).toEqual([false, true])
    await erinnereSpaeter(7, datenbank, nach(7))
    expect([await faellig(13), await faellig(14)]).toEqual([false, true])
  })
  it('richtet sich sofort nach dem gewählten Abstand', async () => {
    const start = new Date('2026-12-24T12:00:00Z')
    const faellig = async (tage: number) =>
      sollErinnern(await ladeEinstellungen(datenbank), new Date(start.getTime() + tage * 86_400_000))
    await merkeExport(datenbank, start)
    for (const tage of [30, 14, 7]) {
      await aendereEinstellungen((alt) => ({ ...alt, sicherungAlleTage: tage }), datenbank)
      expect([await faellig(tage - 1), await faellig(tage)]).toEqual([false, true])
    }
  })
  it('versteht den Stand älterer App-Versionen', () => {
    const alt = { ...STANDARD, sicherungErinnernAb: '2027-01-23T12:00:00Z' }
    expect(sollErinnern(alt, new Date('2027-01-22T12:00:00Z'))).toBe(false)
    expect(sollErinnern(alt, new Date('2027-01-24T12:00:00Z'))).toBe(true)
    // Mit Sicherung zählt der neue Abstand und nicht mehr der alte Termin nach 30 Tagen.
    expect(sollErinnern({ ...alt, letzterExport: '2026-12-24T12:00:00Z' }, new Date('2026-12-31T12:00:00Z'))).toBe(true)
  })
  it('erinnert nach dem Wiederherstellen einer alten Sicherung nicht sofort', async () => {
    const text = await erstelleSicherung(datenbank, new Date('2026-10-01T12:00:00Z'))
    await stelleWiederHer(leseSicherung(text), datenbank, new Date('2026-12-24T12:00:00Z'))
    const e = await ladeEinstellungen(datenbank)
    expect(sollErinnern(e, new Date('2026-12-30T12:00:00Z'))).toBe(false)
    expect(sollErinnern(e, new Date('2026-12-31T12:00:00Z'))).toBe(true)
  })
})
