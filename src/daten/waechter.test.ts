import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { AppDatenbank } from './db'
import { pruefeDatenbank } from './waechter'

let datenbank: AppDatenbank
beforeEach(() => { datenbank = new AppDatenbank('test-waechter') })
afterEach(async () => { await datenbank.delete() })

it('meldet nichts, solange die Datenbank antwortet', async () => {
  expect(await pruefeDatenbank(datenbank, 1000)).toBeUndefined()
})

it('erkennt eine Sperre durch ein anderes Fenster und deren Ende', async () => {
  await datenbank.open()
  const anderes = await new Promise<IDBDatabase>((ok) => {
    const anfrage = indexedDB.open('test-waechter')
    anfrage.onsuccess = () => ok(anfrage.result)
  })
  let sperren = true
  const tabelle = anderes.transaction('vorrat', 'readwrite').objectStore('vorrat')
  const halte = () => { tabelle.count().onsuccess = () => { if (sperren) halte() } }
  halte()
  expect(await pruefeDatenbank(datenbank, 100)).toContain('keine Antwort nach 0.1 Sekunden, Verbindung offen')
  sperren = false
  expect(await pruefeDatenbank(datenbank, 1000)).toBeUndefined()
  anderes.close()
})

it('nennt den Fehler, wenn sich die Datenbank nicht öffnen lässt', async () => {
  datenbank.close()
  expect(await pruefeDatenbank(datenbank, 1000)).toContain('DatabaseClosedError')
})
