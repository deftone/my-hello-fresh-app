import 'fake-indexeddb/auto'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Ausschnitt } from './ausschnitt'
import { AppDatenbank } from './db'
import { aendereEinstellungen, ladeEinstellungen } from './einstellungen'
import { gitSumme, holeStand, ladeStaende, ladeZugang, leseRepository, sichereAufGithub, sichereWennFaellig, trenne, verbinde } from './github'
import type { ImportFehler } from './pruefung'
import { GRUNDSTOCK } from './grundstock'
import { loescheRezept, speichereRezept } from './rezepte'
import { erstelleSicherung, leseSicherung, stelleWiederHer } from './sicherung'

const START = new Date('2026-12-24T12:00:00Z')
const nach = (tage: number) => new Date(START.getTime() + tage * 86_400_000)
const summe = (b: Buffer) => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')

/** Ein nachgebautes GitHub im Speicher, das sich wie die echte Schnittstelle an die Prüfsummen hält. */
class Nachbau {
  privat = true
  /** Antwortet auf passende Aufrufe mit diesem Status. */
  stoerung?: { bei: RegExp; status: number }
  offline = false
  aufrufe: string[] = []
  blobs = new Map<string, Buffer>()
  baeume = new Map<string, Map<string, string>>()
  commits = new Map<string, { baum: string; eltern: string[] }>()
  kopf = 'c0'

  constructor() {
    this.baeume.set('b0', new Map([['README.md', this.lege(Buffer.from('Hallo'))]]))
    this.commits.set('c0', { baum: 'b0', eltern: [] })
  }
  lege(inhalt: Buffer) { const s = summe(inhalt); this.blobs.set(s, inhalt); return s }
  get dateien() { return this.baeume.get(this.commits.get(this.kopf)!.baum)! }
  get daten() { return JSON.parse(this.blobs.get(this.dateien.get('sicherung/daten.json')!)!.toString()) }
  get fotos() { return [...this.dateien.keys()].filter((p) => p.startsWith('sicherung/fotos/')) }
  anzahl(teil: string) { return this.aufrufe.filter((a) => a.includes(teil)).length }

  holen = (async (adresse: string, o: RequestInit) => {
    if (this.offline) throw new TypeError('Failed to fetch')
    const pfad = adresse.replace('https://api.github.com/repos/ich/geheim', '')
    const aufruf = `${o.method} ${pfad}`
    this.aufrufe.push(aufruf)
    if ((o.headers as Record<string, string>).Authorization !== 'Bearer github_pat_1') return new Response('{}', { status: 401 })
    if (this.stoerung?.bei.test(aufruf)) return new Response('{}', { status: this.stoerung.status })
    return Response.json(this.antworte(aufruf, o.body ? JSON.parse(o.body as string) : undefined))
  }) as typeof fetch

  private antworte(aufruf: string, i: any): unknown {
    const letzter = aufruf.split('/').at(-1)!.replace('?recursive=1', '')
    if (aufruf === 'GET ') return { private: this.privat, default_branch: 'main' }
    if (aufruf === 'GET /git/ref/heads/main') return { object: { sha: this.kopf } }
    if (aufruf.startsWith('GET /git/commits/')) return { tree: { sha: this.commits.get(letzter)!.baum } }
    if (aufruf.startsWith('GET /git/trees/')) {
      return { truncated: false, tree: [...this.baeume.get(this.commits.get(letzter)?.baum ?? letzter)!].map(([path, sha]) => ({ path, sha })) }
    }
    if (aufruf.startsWith('GET /commits?path=sicherung/daten.json')) {
      return [...this.commits.keys()].slice(1).reverse().map((sha) => ({ sha, commit: { committer: { date: START.toISOString() } } }))
    }
    // Wie das echte GitHub mit Zeilenumbrüchen im Base64.
    if (aufruf.startsWith('GET /git/blobs/')) return { content: this.blobs.get(letzter)!.toString('base64').replace(/.{60}/g, '$&\n') }
    if (aufruf === 'POST /git/blobs') return { sha: this.lege(Buffer.from(i.content, 'base64')) }
    if (aufruf === 'POST /git/trees') {
      const neu = new Map(this.baeume.get(i.base_tree)!)
      for (const d of i.tree) {
        if (d.sha === null) neu.delete(d.path)
        else neu.set(d.path, d.sha ?? this.lege(Buffer.from(d.content)))
      }
      this.baeume.set(`b${this.baeume.size}`, neu)
      return { sha: `b${this.baeume.size - 1}` }
    }
    if (aufruf === 'POST /git/commits') {
      this.commits.set(`c${this.commits.size}`, { baum: i.tree, eltern: i.parents })
      return { sha: `c${this.commits.size - 1}` }
    }
    if (aufruf === 'PATCH /git/refs/heads/main') { this.kopf = i.sha; return {} }
    throw new Error(`Unerwarteter Aufruf: ${aufruf}`)
  }
}

let datenbank: AppDatenbank
let hub: Nachbau
beforeEach(() => { datenbank = new AppDatenbank('test-github'); hub = new Nachbau() })
afterEach(async () => { await datenbank.delete() })

const bild = (text: string) => new Blob([text], { type: 'image/jpeg' })
const anlegen = (titel: string, foto?: Blob, ausschnitt?: Ausschnitt) =>
  speichereRezept({ ...GRUNDSTOCK[0]!, titel }, undefined, foto && { bild: foto, ...(ausschnitt && { ausschnitt }) }, datenbank)
const verbinden = () => verbinde('ich/geheim', 'github_pat_1', datenbank, hub.holen)
const sichern = (tag = 0) => sichereAufGithub(datenbank, nach(tag), hub.holen)
const faellig = (tag: number) => sichereWennFaellig(datenbank, nach(tag), hub.holen)

describe('Verbinden mit GitHub', () => {
  it('versteht Name und Adresse des Repositorys', () => {
    expect(leseRepository(' ich/geheim ')).toBe('ich/geheim')
    expect(leseRepository('https://github.com/ich/geheim.git')).toBe('ich/geheim')
    expect(leseRepository('https://github.com/ich/geheim/')).toBe('ich/geheim')
    expect(leseRepository('geheim')).toBeUndefined()
    expect(leseRepository('ich/geheim/../fremd')).toBeUndefined()
  })
  it('lehnt öffentliche und leere Repositorys und falsche Token ab, ohne etwas zu speichern', async () => {
    await expect(verbinde('ich/geheim', 'falsch', datenbank, hub.holen)).rejects.toThrow('abgelaufen')
    hub.stoerung = { bei: /ref/, status: 409 }
    await expect(verbinden()).rejects.toThrow('README')
    hub.stoerung = undefined
    hub.privat = false
    await expect(verbinden()).rejects.toThrow('öffentlich')
    expect(await ladeZugang(datenbank)).toBeUndefined()
  })
  it('lässt die Automatik beim Erneuern des Tokens weiterlaufen', async () => {
    await verbinden()
    await sichern()
    await verbinden()
    expect((await ladeZugang(datenbank))!.letzteSicherung).toBe(START.toISOString())
  })
})

describe('Sicherung auf GitHub', () => {
  it('rechnet Prüfsummen wie Git', async () => {
    // Bekannter Wert von: printf 'hello\n' | git hash-object --stdin
    expect(await gitSumme(new TextEncoder().encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a')
  })
  it('legt Daten und Fotos in einem Commit ab und lässt andere Dateien in Ruhe', async () => {
    const id = await anlegen('Suppe', bild('eins'))
    await verbinden()
    await sichern()
    expect(hub.commits.get(hub.kopf)!.eltern).toEqual(['c0'])
    expect(hub.dateien.has('README.md')).toBe(true)
    expect(hub.daten.rezepte[0].titel).toBe('Suppe')
    expect(hub.daten.fotos).toEqual([{ rezeptId: id, datei: hub.fotos[0], typ: 'image/jpeg' }])
    expect(hub.blobs.get(hub.dateien.get(hub.fotos[0]!)!)!.toString()).toBe('eins')
    expect((await ladeEinstellungen(datenbank)).letzterExport).toBe(START.toISOString())
  })
  it('sichert alle Teile, die auch in der Datei stehen', async () => {
    await verbinden()
    await sichern()
    expect(Object.keys(hub.daten).sort()).toEqual(Object.keys(JSON.parse(await erstelleSicherung(datenbank))).sort())
  })
  it('lädt nur neue und geänderte Fotos hoch und entfernt gelöschte', async () => {
    const a = await anlegen('A', bild('a'))
    const b = await anlegen('B', bild('b'))
    await anlegen('C', bild('a'))
    await verbinden()
    await sichern()
    expect(hub.anzahl('blobs')).toBe(2)
    await sichern(1)
    expect(hub.anzahl('blobs')).toBe(2)
    await speichereRezept({ ...GRUNDSTOCK[0]!, titel: 'A' }, a, { bild: bild('a2') }, datenbank)
    await loescheRezept(b, datenbank)
    await sichern(2)
    expect(hub.anzahl('blobs')).toBe(3)
    expect(hub.fotos).toHaveLength(2)
  })
  it('schreibt den Token in keine Sicherung und behält ihn beim Wiederherstellen', async () => {
    await verbinden()
    await sichern()
    const text = await erstelleSicherung(datenbank)
    expect(text + JSON.stringify(hub.daten)).not.toContain('github_pat')
    await stelleWiederHer(leseSicherung(text), datenbank)
    expect((await ladeZugang(datenbank))!.token).toBe('github_pat_1')
  })
  it('lässt bei einem Abbruch die vorige Sicherung stehen und merkt sich den Grund', async () => {
    await verbinden()
    await sichern()
    const vorher = hub.kopf
    hub.stoerung = { bei: /PATCH/, status: 403 }
    await expect(sichern(1)).rejects.toThrow('Read and write')
    expect(hub.kopf).toBe(vorher)
    expect(await ladeZugang(datenbank)).toMatchObject({ letzteSicherung: START.toISOString(), fehler: expect.stringContaining('Contents') })
    hub.stoerung = undefined
    await sichern(1)
    expect((await ladeZugang(datenbank))!.fehler).toBeUndefined()
  })
  it('sichert nicht mehr, wenn das Repository öffentlich geworden ist', async () => {
    await verbinden()
    hub.privat = false
    await expect(sichern()).rejects.toThrow('öffentlich')
    expect(hub.anzahl('POST')).toBe(0)
  })
})

describe('Von GitHub holen', () => {
  it('stellt auf einem leeren Gerät alles samt Fotos und Umlauten wieder her', async () => {
    for (let i = 0; i < 7; i++) await anlegen(`Grünkohl & Klöße ${i}`, bild(`Foto ${i} `.repeat(50)))
    await verbinden()
    await sichern()
    const rezepte = await datenbank.rezepte.toArray()
    await datenbank.delete()
    datenbank = new AppDatenbank('test-github')
    await verbinden()
    const [stand] = await ladeStaende(datenbank, hub.holen)
    const s = await holeStand(stand!.sha, datenbank, hub.holen)
    expect(await datenbank.rezepte.count()).toBe(0)
    await stelleWiederHer(s, datenbank)
    expect(await datenbank.rezepte.toArray()).toEqual(rezepte)
    for (const [i, r] of rezepte.sort((a, b) => a.titel.localeCompare(b.titel)).entries()) {
      const foto = (await datenbank.fotos.get(r.id))!.bild
      expect([foto.type, await foto.text()]).toEqual(['image/jpeg', `Foto ${i} `.repeat(50)])
    }
  })
  it('bringt den Bildausschnitt mit zurück', async () => {
    await anlegen('A', bild('a'), { x: 0.2, y: 1, zoom: 2.5 })
    await anlegen('B', bild('b'))
    await verbinden()
    await sichern()
    const { fotos } = await holeStand(hub.kopf, datenbank, hub.holen)
    expect(fotos.map((f) => f.ausschnitt)).toEqual(expect.arrayContaining([{ x: 0.2, y: 1, zoom: 2.5 }, undefined]))
  })
  it('holt auch einen älteren Stand mit inzwischen gelöschtem Foto', async () => {
    const id = await anlegen('Alt', bild('alt'))
    await verbinden()
    await sichern()
    await loescheRezept(id, datenbank)
    await sichern(1)
    const staende = await ladeStaende(datenbank, hub.holen)
    expect(staende).toHaveLength(2)
    expect((await holeStand(staende[0]!.sha, datenbank, hub.holen)).rezepte).toHaveLength(0)
    const alt = await holeStand(staende[1]!.sha, datenbank, hub.holen)
    expect(alt.rezepte[0]!.titel).toBe('Alt')
    expect(await alt.fotos[0]!.bild.text()).toBe('alt')
  })
  it('bemerkt beschädigte und fehlende Dateien', async () => {
    await anlegen('A', bild('a'))
    await verbinden()
    await sichern()
    const pfad = hub.fotos[0]!
    const pruefsumme = hub.dateien.get(pfad)!
    hub.blobs.set(pruefsumme, Buffer.from('kaputt'))
    await expect(holeStand(hub.kopf, datenbank, hub.holen)).rejects.toThrow('beschädigt')
    hub.dateien.delete(pfad)
    await expect(holeStand(hub.kopf, datenbank, hub.holen)).rejects.toThrow('fehlt die Datei')
  })
  it('erklärt, warum daten.json allein nicht als Datei taugt', async () => {
    await anlegen('A', bild('a'))
    await verbinden()
    await sichern()
    try {
      leseSicherung(JSON.stringify(hub.daten))
      expect.unreachable()
    } catch (e) {
      expect((e as ImportFehler).meldungen[0]).toContain('Von GitHub holen')
    }
  })
})

describe('Automatik', () => {
  it('beginnt erst nach der ersten Sicherung von Hand', async () => {
    expect(await faellig(100)).toBe(false)
    await verbinden()
    expect(await faellig(100)).toBe(false)
    expect(hub.anzahl('POST')).toBe(0)
  })
  it('richtet sich nach dem gewählten Abstand und sichert am selben Tag nicht doppelt', async () => {
    await verbinden()
    await sichern()
    expect([await faellig(6), await faellig(7), await faellig(7)]).toEqual([false, true, false])
    await aendereEinstellungen((alt) => ({ ...alt, sicherungAlleTage: 30 }), datenbank)
    expect([await faellig(36), await faellig(37)]).toEqual([false, true])
  })
  it('versucht es ohne Netz später noch einmal', async () => {
    await verbinden()
    await sichern()
    hub.offline = true
    await expect(faellig(7)).rejects.toThrow('online')
    hub.offline = false
    expect(await faellig(7)).toBe(true)
  })
  it('startet bei gleichzeitigen Aufrufen nur eine Sicherung', async () => {
    await verbinden()
    await Promise.all([sichern(), sichern()])
    expect(hub.anzahl('PATCH')).toBe(1)
  })
  it('sichert nach dem Trennen nicht mehr', async () => {
    await verbinden()
    await sichern()
    await trenne(datenbank)
    expect(await faellig(100)).toBe(false)
  })
})
