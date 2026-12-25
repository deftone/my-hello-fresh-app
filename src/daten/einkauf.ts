import { db, type AppDatenbank, type Einstellungen } from './db'
import { formatiereTag, plusTage, type Tag } from './kalender'
import type { Kuehlgut } from './kuehlschrank'
import { berechneZutaten, formatiereMenge } from './mengen'
import { varianteVon, type Gericht } from './plan'
import { BEREICHE, type Bereich, type Einheit, type Rezept } from './rezept'
import type { Vorratsartikel } from './vorrat'

/** Selbst dazugeschrieben, unabhängig vom Wochenplan. */
export interface EigenerEintrag {
  id: string
  name: string
  bereich: Bereich
  erledigt: boolean
}

/** Auf der Einkaufsliste wird aus „von“ immer „zu“. Die ID ist der Namensschlüssel von „von“. */
export interface Vorliebe {
  id: string
  von: string
  zu: string
}

/**
 * Merkt sich je Gericht und Zutat, wie viel schon eingekauft ist. So wandert das Häkchen beim Verschieben mit,
 * und ein später geplantes Gericht bringt nur seinen eigenen Bedarf auf die Liste.
 */
export interface ErledigteZutat {
  id: string
  gerichtId: string
  menge?: number
  /** Gekauft und von der Liste gelöscht. */
  geloescht?: boolean
}

export type Quelle =
  | { art: 'gericht'; id: string; gerichtId: string; menge?: number }
  | { art: 'vorrat' | 'eigen'; id: string }

/** Eine Zeile der Einkaufsliste. */
export interface Posten {
  schluessel: string
  name: string
  bereich: Bereich
  mengen: { menge: number; einheit: Einheit }[]
  /** Woher die Zeile kommt, z. B. die Titel der Gerichte. */
  wofuer: string[]
  quellen: Quelle[]
  /** Davon ist etwas da, aber die Menge ist unbekannt. */
  nochDa: boolean
}

export interface Einkaufsdaten {
  /** Montag der gezeigten Woche. Frühere Gerichte zählen nur mit, weil sie Vorhandenes verbrauchen. */
  woche?: Tag
  gerichte: Gericht[]
  rezepte: Rezept[]
  einstellungen: Einstellungen
  erledigt: ErledigteZutat[]
  vorlieben: Vorliebe[]
  vorrat: Vorratsartikel[]
  eintraege: EigenerEintrag[]
  kuehlschrank?: Kuehlgut[]
}

/** Macht Schreibweisen vergleichbar: „Zwiebel“ und „ zwiebeln“ gelten als gleich. */
export function namensSchluessel(name: string): string {
  const klein = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
  return klein.length > 4 ? klein.replace(/n$/, '') : klein
}

/** Bringt kg zu g und l zu ml, damit sich Verträgliches zusammenrechnen lässt. */
function inGrundeinheit(menge: number | undefined, einheit: Einheit): { menge?: number; einheit: Einheit } {
  const mal1000 = menge === undefined ? undefined : menge * 1000
  if (einheit === 'kg') return { menge: mal1000, einheit: 'g' }
  if (einheit === 'l') return { menge: mal1000, einheit: 'ml' }
  return { menge, einheit }
}

interface Bedarf {
  name: string
  bereich: Bereich
  einheit: Einheit
  menge?: number
  wofuer: string
  quelle: Quelle
  erledigt: boolean
  vorhanden?: boolean
  nochDa?: boolean
}

/** Verteilt den Inhalt des Kühlschranks auf die Gerichte, damit nichts doppelt verplant wird. */
function erstelleBestand(d: Einkaufsdaten, vorlieben: Map<string, string>) {
  const schluesselVon = (name: string) => namensSchluessel(vorlieben.get(namensSchluessel(name)) ?? name)
  const bestand = (d.kuehlschrank ?? []).filter((k) => !k.rest).map((k) => {
    // Von Gekochtem und Portionen weiß die App nicht, wie viel Zutat darin steckt.
    const messbar = k.zustand !== 'gekocht' && k.einheit !== undefined && k.einheit !== 'Portion'
    const { menge, einheit } = messbar ? inGrundeinheit(k.menge, k.einheit as Einheit) : { menge: undefined, einheit: undefined }
    return { schluessel: schluesselVon(k.name), bis: k.bis, menge, einheit }
  }).sort((a, b) => a.bis.localeCompare(b.bis))
  const imVorrat = new Set(d.vorrat.filter((v) => v.einkauf !== 'offen').map((v) => schluesselVon(v.name)))

  /** Nimmt den Bedarf eines Gerichts heraus. `fehlt` ist undefined, wenn keine Menge angegeben war. */
  return (name: string, menge: number | undefined, einheit: Einheit, tag: Tag): { fehlt?: number; nochDa: boolean } => {
    const schluessel = namensSchluessel(name)
    // Was bis zum Kochtag abläuft, hilft nicht.
    const passend = bestand.filter((b) => b.schluessel === schluessel && b.bis >= tag)
    let fehlt = menge
    let unklar = imVorrat.has(schluessel)
    for (const b of passend) {
      if (fehlt === undefined || b.menge === undefined || b.einheit !== einheit) {
        unklar ||= b.menge === undefined || b.menge > 0
        continue
      }
      const genommen = Math.min(fehlt, b.menge)
      b.menge -= genommen
      fehlt -= genommen
    }
    return { fehlt, nochDa: unklar }
  }
}

export function berechneEinkaufsliste(d: Einkaufsdaten): { offen: Posten[]; erledigt: Posten[]; vorhanden: Posten[] } {
  const rezepte = new Map(d.rezepte.map((r) => [r.id, r]))
  const erledigt = new Map(d.erledigt.map((e) => [e.id, e]))
  const vorlieben = new Map(d.vorlieben.map((v) => [v.id, v.zu]))
  const kinder = d.einstellungen.kinder.reduce((summe, k) => summe + k.portionen, 0)
  const bedarf: Bedarf[] = []
  const entnimm = erstelleBestand(d, vorlieben)

  const ende = d.woche && plusTage(d.woche, 7)
  for (const gericht of d.gerichte.filter((g) => !ende || g.tag < ende).sort((a, b) => a.tag.localeCompare(b.tag))) {
    const rezept = rezepte.get(gericht.rezeptId)
    if (!rezept) continue
    const zeilen = berechneZutaten(
      rezept, gericht.fuer === 'kinder' ? 0 : d.einstellungen.eigenePortionen, gericht.fuer === 'ich' ? 0 : kinder,
      varianteVon(gericht, rezept))
    // Eine Zutat kann im selben Gericht mehrfach vorkommen, z. B. in der Basis und in der Variante.
    const imGericht = new Map<string, Bedarf>()
    for (const z of zeilen) {
      const { menge, einheit } = inGrundeinheit(z.mengeGesamt, z.zutat.einheit)
      const schluessel = namensSchluessel(z.zutat.name)
      const id = [gericht.id, schluessel, einheit].join('|')
      const summe = plus(imGericht.get(id)?.menge, menge)
      imGericht.set(id, {
        name: vorlieben.get(schluessel) ?? z.zutat.name, bereich: z.zutat.bereich, einheit, menge: summe, wofuer: rezept.titel,
        quelle: { art: 'gericht', id, gerichtId: gericht.id, menge: summe }, erledigt: istGedeckt(erledigt.get(id), summe),
      })
    }
    for (const b of imGericht.values()) {
      const { fehlt, nochDa } = entnimm(b.name, b.menge, b.einheit, gericht.tag)
      if (d.woche !== undefined && gericht.tag < d.woche) continue
      if (b.erledigt && erledigt.get(b.quelle.id)?.geloescht) continue
      if (b.erledigt) bedarf.push(b)
      else if (fehlt !== undefined && fehlt <= 1e-6) bedarf.push({ ...b, vorhanden: true })
      else bedarf.push({ ...b, menge: fehlt, nochDa })
    }
  }
  for (const v of d.vorrat) {
    if (!v.einkauf) continue
    bedarf.push({
      name: v.name, bereich: v.bereich, einheit: '', wofuer: 'Vorrat', quelle: { art: 'vorrat', id: v.id }, erledigt: v.einkauf === 'erledigt',
    })
  }
  for (const e of d.eintraege) {
    bedarf.push({
      name: e.name, bereich: e.bereich, einheit: '', wofuer: 'Eigener Eintrag', quelle: { art: 'eigen', id: e.id }, erledigt: e.erledigt,
    })
  }
  return {
    offen: fasseZusammen(bedarf.filter((b) => !b.erledigt && !b.vorhanden)),
    erledigt: fasseZusammen(bedarf.filter((b) => b.erledigt)),
    vorhanden: fasseZusammen(bedarf.filter((b) => b.vorhanden)),
  }
}

function plus(a: number | undefined, b: number | undefined): number | undefined {
  return a === undefined ? b : a + (b ?? 0)
}

function istGedeckt(gekauft: ErledigteZutat | undefined, menge: number | undefined): boolean {
  if (!gekauft) return false
  return menge === undefined || (gekauft.menge ?? 0) >= menge - 1e-6
}

function fasseZusammen(bedarf: Bedarf[]): Posten[] {
  const posten = new Map<string, Posten>()
  for (const b of bedarf) {
    const schluessel = namensSchluessel(b.name)
    let p = posten.get(schluessel)
    if (!p) {
      p = { schluessel, name: b.name, bereich: b.bereich, mengen: [], wofuer: [], quellen: [], nochDa: false }
      posten.set(schluessel, p)
    }
    if (p.bereich === 'Sonstiges') p.bereich = b.bereich
    if (!p.wofuer.includes(b.wofuer)) p.wofuer.push(b.wofuer)
    p.quellen.push(b.quelle)
    p.nochDa ||= b.nochDa ?? false
    if (b.menge === undefined) continue
    const gleiche = p.mengen.find((m) => m.einheit === b.einheit)
    if (gleiche) gleiche.menge += b.menge
    else p.mengen.push({ menge: b.menge, einheit: b.einheit })
  }
  return [...posten.values()].sort((a, b) =>
    BEREICHE.indexOf(a.bereich) - BEREICHE.indexOf(b.bereich) || a.name.localeCompare(b.name, 'de'))
}

const TEILBAR: Einheit[] = ['g', 'ml', 'EL', 'TL']

/** Mengen zum Einkaufen. Ganze Dinge wie Dosen oder Stücke werden aufgerundet, denn halbe gibt es nicht. */
export function einkaufsmenge(p: Posten): string {
  const mengen = p.mengen.map(({ menge, einheit }) =>
    formatiereMenge(TEILBAR.includes(einheit) ? menge : Math.ceil(menge - 1e-6), einheit))
  // Der Vorrat braucht mehr als nur die Menge aus den Rezepten.
  if (mengen.length > 0 && p.quellen.some((q) => q.art === 'vorrat')) mengen.push('Vorrat')
  return mengen.join(' + ')
}

/** Titel beim Teilen, z. B. „Einkaufsliste 25.12.26“. */
export function listentitel(tag: Tag): string {
  return `Einkaufsliste ${formatiereTag(tag, { day: '2-digit', month: '2-digit', year: '2-digit' })}`
}

/** Reiner Text mit einem Artikel pro Zeile. Google Notizen macht daraus eine Checkliste. */
export function alsText(posten: Posten[]): string {
  return posten.map((p) => [p.name, einkaufsmenge(p)].filter(Boolean).join(', ') + (p.nochDa ? ' (noch da?)' : '')).join('\n')
}

export async function hakeAb(posten: Posten[], erledigt: boolean, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.erledigteZutaten, datenbank.vorrat, datenbank.eintraege, async () => {
    for (const q of posten.flatMap((p) => p.quellen)) {
      if (q.art === 'gericht') {
        if (erledigt) await datenbank.erledigteZutaten.put({ id: q.id, gerichtId: q.gerichtId, menge: q.menge })
        else await datenbank.erledigteZutaten.delete(q.id)
      } else if (q.art === 'vorrat') await datenbank.vorrat.update(q.id, { einkauf: erledigt ? 'erledigt' : 'offen' })
      else await datenbank.eintraege.update(q.id, { erledigt })
    }
  })
}

/**
 * Löscht erledigte Zeilen von der Liste. Bei Zutaten bleibt gemerkt, dass sie gekauft sind,
 * sonst stünden sie sofort wieder offen da, solange das Gericht im Wochenplan steht.
 */
export async function loescheErledigte(posten: Posten[], datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.erledigteZutaten, datenbank.vorrat, datenbank.eintraege, async () => {
    for (const q of posten.flatMap((p) => p.quellen)) {
      if (q.art === 'gericht') await datenbank.erledigteZutaten.update(q.id, { geloescht: true })
      else if (q.art === 'vorrat') await datenbank.vorrat.update(q.id, { einkauf: undefined })
      else await datenbank.eintraege.delete(q.id)
    }
  })
}

/** Ohne Bereich sucht die App einen passenden bei bekannten Zutaten und im Vorrat. */
export async function ergaenzeEintrag(name: string, bereich?: Bereich, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.eintraege, datenbank.rezepte, datenbank.vorrat, async () => {
    const schluessel = namensSchluessel(name)
    const bekannte = [...await datenbank.vorrat.toArray(), ...alleZutaten(await datenbank.rezepte.toArray())]
    await datenbank.eintraege.add({
      id: crypto.randomUUID(), name: name.trim(), erledigt: false,
      bereich: bereich ?? bekannte.find((b) => namensSchluessel(b.name) === schluessel)?.bereich ?? 'Sonstiges',
    })
  })
}

export async function speichereVorliebe(von: string, zu: string, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.vorlieben.put({ id: namensSchluessel(von), von: von.trim(), zu: zu.trim() })
}

function alleZutaten(rezepte: Rezept[]): { name: string; bereich: Bereich }[] {
  return rezepte.flatMap((r) =>
    [...r.zutaten, ...r.varianten.flatMap((v) => [...v.hinzufuegen, ...v.ersetzen.map((e) => e.durch)])])
}
