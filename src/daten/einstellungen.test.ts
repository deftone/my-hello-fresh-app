import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import {
  STANDARD, aendereEinstellungen, begrenzePortionen, formatiereZahl, gesamtPortionen, ladeEinstellungen,
} from './einstellungen'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test') })
afterEach(async () => { await datenbank.delete() })

describe('Einstellungen', () => {
  it('liefert beim ersten Start die Standardwerte', async () => {
    const e = await ladeEinstellungen(datenbank)
    expect(e).toEqual(STANDARD)
    expect(gesamtPortionen(e)).toBe(2.5)
  })

  it('behält Änderungen nach dem Schließen und erneuten Öffnen', async () => {
    await aendereEinstellungen((alt) => ({ ...alt, eigenePortionen: 1.5 }), datenbank)
    datenbank.close()
    datenbank = new AppDatenbank('test')
    expect((await ladeEinstellungen(datenbank)).eigenePortionen).toBe(1.5)
  })

  it('verliert bei schnellen Änderungen nichts', async () => {
    const plus = () =>
      aendereEinstellungen((alt) => ({ ...alt, eigenePortionen: alt.eigenePortionen + 0.25 }), datenbank)
    await Promise.all([plus(), plus(), plus(), plus()])
    expect((await ladeEinstellungen(datenbank)).eigenePortionen).toBe(2)
  })
})

describe('Portionen', () => {
  it('rundet auf Viertel und bleibt im erlaubten Bereich', () => {
    expect(begrenzePortionen(0.8)).toBe(0.75)
    expect(begrenzePortionen(-1)).toBe(0)
    expect(begrenzePortionen(99)).toBe(5)
  })

  it('schreibt Zahlen deutsch', () => {
    expect(formatiereZahl(0.75)).toBe('0,75')
  })
})
