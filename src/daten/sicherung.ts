import { istAusschnitt, type Ausschnitt } from './ausschnitt'
import { db, type AppDatenbank, type Einstellungen } from './db'
import { MAX_PORTIONEN, MAX_PRO_GERICHT, aendereEinstellungen, ladeEinstellungen } from './einstellungen'
import type { EigenerEintrag, Vorliebe } from './einkauf'
import { ZUSTAENDE } from './haltbarkeit'
import { istTag } from './kalender'
import type { GelernteHaltbarkeit, Kuehlgut } from './kuehlschrank'
import { FUER_WEN, type FreierTag, type Gericht } from './plan'
import { FORMAT_VERSION, ImportFehler, istObjekt, leseJson, pruefeRezept, pruefeVersion, type Objekt } from './pruefung'
import { BEREICHE, EINHEITEN, type Foto, type Rezept } from './rezept'
import { gleicheVorratAb, type Vorratsartikel } from './vorrat'
import { ausHaekchen, type AltesHaekchen, type Zettelposten, type Zettelwoche } from './zettel'
import type { Zuordnung } from './zutaten'

export interface Sicherung {
  erstelltAm: string
  einstellungen: Einstellungen
  rezepte: Rezept[]
  fotos: Foto[]
  gerichte: Gericht[]
  freieTage: FreierTag[]
  vorrat: Vorratsartikel[]
  vorlieben: Vorliebe[]
  eintraege: EigenerEintrag[]
  zettel: Zettelposten[]
  zettelwochen: Zettelwoche[]
  kuehlschrank: Kuehlgut[]
  haltbarkeiten: GelernteHaltbarkeit[]
  zuordnungen: Zuordnung[]
}

/** So steht ein Foto in der Sicherung auf GitHub: Das Bild liegt daneben als eigene Datei. */
export interface FotoVerweis { rezeptId: string; datei: string; typ: string; ausschnitt?: Ausschnitt }

const alleTabellen = (d: AppDatenbank) => [
  d.einstellungen, d.rezepte, d.fotos, d.gerichte, d.freieTage, d.vorrat, d.vorlieben, d.eintraege, d.zettel, d.zettelwochen,
  d.kuehlschrank, d.haltbarkeiten, d.zuordnungen,
]

const TAG = 24 * 60 * 60 * 1000
const inTagen = (tage: number, ab: Date) => new Date(ab.getTime() + tage * TAG).toISOString()

/** Liest alles in einer Transaktion, damit der Stand zusammenpasst. */
export function leseStand(datenbank: AppDatenbank = db) {
  return datenbank.transaction('r', alleTabellen(datenbank), async () => ({
    einstellungen: await ladeEinstellungen(datenbank),
    rezepte: await datenbank.rezepte.toArray(),
    fotos: await datenbank.fotos.toArray(),
    gerichte: await datenbank.gerichte.toArray(),
    freieTage: await datenbank.freieTage.toArray(),
    vorrat: await datenbank.vorrat.toArray(),
    vorlieben: await datenbank.vorlieben.toArray(),
    eintraege: await datenbank.eintraege.toArray(),
    zettel: await datenbank.zettel.toArray(),
    zettelwochen: await datenbank.zettelwochen.toArray(),
    kuehlschrank: await datenbank.kuehlschrank.toArray(),
    haltbarkeiten: await datenbank.haltbarkeiten.toArray(),
    zuordnungen: await datenbank.zuordnungen.toArray(),
  }))
}

/** Die Angaben, an denen die App eine Sicherung erkennt. */
export const sicherungskopf = (jetzt: Date) =>
  ({ app: 'my-hello-fresh-app', art: 'sicherung', formatVersion: FORMAT_VERSION, erstelltAm: jetzt.toISOString() })

/** Schreibt alle Daten samt Fotos in einen JSON-Text. */
export async function erstelleSicherung(datenbank: AppDatenbank = db, jetzt = new Date()): Promise<string> {
  const stand = await leseStand(datenbank)
  // Erst nach der Transaktion umwandeln: Dexie beendet sie, sobald auf etwas anderes gewartet wird.
  const fotos = await Promise.all(stand.fotos.map(async (f) => ({ ...f, bild: await alsDatenUrl(f.bild) })))
  return JSON.stringify({ ...sicherungskopf(jetzt), ...stand, fotos })
}

/** Prüft eine Sicherung vollständig, ohne etwas zu ändern. */
export function leseSicherung(text: string): Sicherung {
  const wurzel = leseJson(text)
  if (wurzel.art !== 'sicherung') {
    throw new ImportFehler([
      Array.isArray(wurzel.rezepte)
        ? 'Das ist eine Rezeptdatei und keine Sicherung. Bitte importiere sie auf der Seite Rezepte.'
        : 'Das ist keine Sicherung dieser App.',
    ])
  }
  if (Array.isArray(wurzel.fotos) && wurzel.fotos.some((f) => istObjekt(f) && 'datei' in f)) {
    throw new ImportFehler(['Diese Datei stammt von GitHub und enthält keine Fotos. Bitte nimm in den Einstellungen „Von GitHub holen“.'])
  }
  pruefeVersion(wurzel)
  const fehler: string[] = []
  if (!istZeitpunkt(wurzel.erstelltAm)) fehler.push('Das Datum der Sicherung fehlt.')

  const einstellungen = pruefeEinstellungen(wurzel.einstellungen, fehler)
  const ids = new Set<string>()
  const rezepte = listeAus(wurzel, 'rezepte', fehler).map((roh, i): Rezept => {
    const ort = `Rezept ${i + 1}`
    const inhalt = pruefeRezept(roh, ort, fehler)
    const { id, erstelltAm, geaendertAm, zuletztGekocht } = istObjekt(roh) ? roh : ({} as Objekt)
    if (typeof id !== 'string' || !id || ids.has(id)) fehler.push(`${ort}: Die ID fehlt oder ist doppelt.`)
    if (!istZeitpunkt(erstelltAm) || !istZeitpunkt(geaendertAm)) fehler.push(`${ort}: Ein Datum fehlt.`)
    if (zuletztGekocht !== undefined && !istTag(zuletztGekocht)) fehler.push(`${ort}: „Zuletzt gekocht“ ist kein Datum.`)
    ids.add(id as string)
    return {
      ...inhalt, id: id as string, erstelltAm: erstelltAm as string, geaendertAm: geaendertAm as string,
      ...(zuletztGekocht === undefined ? {} : { zuletztGekocht: zuletztGekocht as string }),
    }
  })

  const mitFoto = new Set<string>()
  const fotos: Foto[] = []
  listeAus(wurzel, 'fotos', fehler).forEach((roh, i) => {
    const rezeptId = istObjekt(roh) ? roh.rezeptId : undefined
    const bild = istObjekt(roh) ? ausDatenUrl(roh.bild) : undefined
    // Ältere Sicherungen kennen keinen Ausschnitt.
    const ausschnitt = istObjekt(roh) ? roh.ausschnitt : undefined
    if (typeof rezeptId !== 'string' || !ids.has(rezeptId) || mitFoto.has(rezeptId) || !bild || (ausschnitt !== undefined && !istAusschnitt(ausschnitt))) {
      fehler.push(`Foto ${i + 1} ist beschädigt oder gehört zu keinem Rezept.`)
      return
    }
    mitFoto.add(rezeptId)
    fotos.push({ rezeptId, bild, ...(ausschnitt === undefined ? {} : { ausschnitt }) })
  })

  // Sicherungen von vor dem Wochenplan haben diese beiden Teile noch nicht.
  const gerichtIds = new Set<string>()
  const gerichte = (wurzel.gerichte === undefined ? [] : listeAus(wurzel, 'gerichte', fehler)).map((roh, i) => {
    const { id, tag, rezeptId, fuer, variante, portionen } = (istObjekt(roh) ? roh : {}) as Partial<Gericht>
    if (typeof id !== 'string' || !id || gerichtIds.has(id) || !istTag(tag) || !ids.has(rezeptId as string) || !FUER_WEN.includes(fuer as never) ||
      (variante !== undefined && typeof variante !== 'string') || (portionen !== undefined && !istAbweichung(portionen))) {
      fehler.push(`Mittagessen ${i + 1} im Wochenplan ist beschädigt oder gehört zu keinem Rezept.`)
    }
    gerichtIds.add(id as string)
    return { id, tag, rezeptId, fuer, ...(variante === undefined ? {} : { variante }), ...(portionen === undefined ? {} : { portionen }) } as Gericht
  })
  const frei = new Set<string>()
  const freieTage = (wurzel.freieTage === undefined ? [] : listeAus(wurzel, 'freieTage', fehler)).map((roh, i) => {
    const tag = istObjekt(roh) ? roh.tag : undefined
    if (!istTag(tag) || frei.has(tag)) fehler.push(`Freier Tag ${i + 1} im Wochenplan ist beschädigt.`)
    frei.add(tag as string)
    return { tag } as FreierTag
  })

  /** Liest einen Teil, den ältere Sicherungen noch nicht haben. */
  function teil<T>(feld: string, name: string, istGueltig: (o: Objekt) => boolean): T[] {
    const gesehen = new Set<unknown>()
    return (wurzel[feld] === undefined ? [] : listeAus(wurzel, feld, fehler)).map((roh, i) => {
      if (!istObjekt(roh) || !istText(roh.id) || gesehen.has(roh.id) || !istGueltig(roh)) fehler.push(`${name} ${i + 1} ist beschädigt.`)
      else gesehen.add(roh.id)
      return roh as T
    })
  }
  const istArtikel = (o: Objekt) => istText(o.name) && BEREICHE.includes(o.bereich as never)
  const vorrat = teil<Vorratsartikel>('vorrat', 'Vorrat', (o) =>
    istArtikel(o) && [undefined, 'offen', 'erledigt'].includes(o.einkauf as never))
  const vorlieben = teil<Vorliebe>('vorlieben', 'Vorliebe', (o) => istText(o.von) && istText(o.zu))
  const eintraege = teil<EigenerEintrag>('eintraege', 'Eigener Eintrag', (o) => istArtikel(o) && typeof o.erledigt === 'boolean')
  // So hießen die Häkchen, bevor es den Knopf „Einkaufszettel erstellen“ gab.
  const haekchen = teil<AltesHaekchen>('erledigteZutaten', 'Häkchen', (o) =>
    gerichtIds.has(o.gerichtId as string) && (o.menge === undefined || typeof o.menge === 'number') &&
    (o.geloescht === undefined || typeof o.geloescht === 'boolean'))
  const zettel = teil<Zettelposten>('zettel', 'Zeile im Einkaufszettel', (o) =>
    istArtikel(o) && istTag(o.woche) && istText(o.gerichtId) && istText(o.titel) && EINHEITEN.includes(o.einheit as never) &&
    (o.menge === undefined || typeof o.menge === 'number') && ['offen', 'erledigt', 'geloescht', 'vorhanden'].includes(o.status as never) &&
    [undefined, true, false].includes(o.nochDa as never) && [o.genutzt, o.lagSchonDa].every((l) => l === undefined || istTextliste(l)))
  const zettelwochen = teil<Zettelwoche>('zettelwochen', 'Woche im Einkaufszettel', (o) =>
    istTag(o.id) && istTextliste(o.plan) && istTextliste(o.ausKuehlschrank))
  const kuehlschrank = teil<Kuehlgut>('kuehlschrank', 'Kühlschrank-Eintrag', (o) =>
    istText(o.name) && ZUSTAENDE.includes(o.zustand as never) && typeof o.rest === 'boolean' && istTag(o.seit) && istTag(o.bis) &&
    [undefined, true, false].includes(o.gefroren as never) &&
    (o.menge === undefined || (typeof o.menge === 'number' && [...EINHEITEN, 'Portion'].includes(o.einheit as never))))
  const haltbarkeiten = teil<GelernteHaltbarkeit>('haltbarkeiten', 'Haltbarkeit', (o) => typeof o.tage === 'number' && o.tage >= 0)
  const zuordnungen = teil<Zuordnung>('zuordnungen', 'Gleichwertige Zutat', (o) => istText(o.a) && istText(o.b))

  if (fehler.length > 0) throw new ImportFehler(fehler)
  return { erstelltAm: wurzel.erstelltAm as string, einstellungen, rezepte, fotos, gerichte, freieTage, vorrat, vorlieben, eintraege, zettel: [...zettel, ...ausHaekchen(haekchen, gerichte, rezepte)], zettelwochen, kuehlschrank, haltbarkeiten, zuordnungen }
}

/** Ersetzt alle Daten durch die Sicherung. Schlägt etwas fehl, bleibt der alte Stand erhalten. */
export async function stelleWiederHer(s: Sicherung, datenbank: AppDatenbank = db, jetzt = new Date()): Promise<void> {
  await datenbank.transaction('rw', alleTabellen(datenbank), async () => {
    await Promise.all(alleTabellen(datenbank).map((t) => t.clear()))
    await datenbank.einstellungen.add({
      ...s.einstellungen,
      grundstockGeladen: true,
      letzterExport: s.erstelltAm,
      // Eine alte Sicherung wäre sonst sofort wieder fällig.
      sicherungVerschobenBis: inTagen(7, jetzt),
    })
    await datenbank.rezepte.bulkAdd(s.rezepte)
    await datenbank.fotos.bulkAdd(s.fotos)
    await datenbank.gerichte.bulkAdd(s.gerichte)
    await datenbank.freieTage.bulkAdd(s.freieTage)
    await datenbank.vorrat.bulkAdd(s.vorrat)
    // Die Sicherung kann eine ältere Liste enthalten.
    await gleicheVorratAb(datenbank)
    await datenbank.vorlieben.bulkAdd(s.vorlieben)
    await datenbank.eintraege.bulkAdd(s.eintraege)
    await datenbank.zettel.bulkAdd(s.zettel)
    await datenbank.zettelwochen.bulkAdd(s.zettelwochen)
    await datenbank.kuehlschrank.bulkAdd(s.kuehlschrank)
    await datenbank.haltbarkeiten.bulkAdd(s.haltbarkeiten)
    await datenbank.zuordnungen.bulkAdd(s.zuordnungen)
  })
}

export function merkeExport(datenbank: AppDatenbank = db, jetzt = new Date()): Promise<void> {
  return aendereEinstellungen(
    (alt) => ({ ...alt, letzterExport: jetzt.toISOString(), sicherungVerschobenBis: undefined }), datenbank)
}

export function erinnereSpaeter(tage: number, datenbank: AppDatenbank = db, jetzt = new Date()): Promise<void> {
  return aendereEinstellungen((alt) => ({ ...alt, sicherungVerschobenBis: inTagen(tage, jetzt) }), datenbank)
}

/** Zur Auswahl stehende Abstände in Tagen, der erste ist der Standard. */
export const ERINNERUNG_TAGE = [7, 14, 30] as const

export function erinnerungAlleTage(e: Einstellungen): number {
  return ERINNERUNG_TAGE.find((tage) => tage === e.sicherungAlleTage) ?? ERINNERUNG_TAGE[0]
}

/** Der Termin wird jedes Mal neu berechnet, damit ein geänderter Abstand sofort gilt. */
export function sollErinnern(e: Einstellungen, jetzt = new Date()): boolean {
  const faellig = e.letzterExport ? inTagen(erinnerungAlleTage(e), new Date(e.letzterExport)) : e.sicherungErinnernAb
  const termine = [faellig, e.sicherungVerschobenBis].filter((t) => t !== undefined)
  return termine.length > 0 && termine.every((t) => Date.parse(t) <= jetzt.getTime())
}

function pruefeEinstellungen(roh: unknown, fehler: string[]): Einstellungen {
  const istPortion = (w: unknown) => typeof w === 'number' && w >= 0 && w <= MAX_PORTIONEN
  const gueltig = istObjekt(roh) && istPortion(roh.eigenePortionen) && Array.isArray(roh.kinder) &&
    roh.kinder.every((k) => istObjekt(k) && typeof k.name === 'string' && istPortion(k.portionen))
  if (!gueltig) fehler.push('Die Einstellungen in der Sicherung sind beschädigt.')
  return { ...(roh as Einstellungen), id: 'haupt' }
}

function istAbweichung(wert: unknown): boolean {
  return istObjekt(wert) && [wert.erwachsene, wert.kinder].every((p) =>
    p === undefined || (typeof p === 'number' && p > 0 && p <= MAX_PRO_GERICHT))
}

function listeAus(wurzel: Objekt, feld: string, fehler: string[]): unknown[] {
  const wert = wurzel[feld]
  if (Array.isArray(wert)) return wert
  fehler.push(`In der Sicherung fehlt der Teil „${feld}“.`)
  return []
}

function istText(wert: unknown): boolean {
  return typeof wert === 'string' && wert.trim() !== ''
}

function istTextliste(wert: unknown): boolean {
  return Array.isArray(wert) && wert.every((w) => typeof w === 'string')
}

function istZeitpunkt(wert: unknown): boolean {
  return typeof wert === 'string' && !Number.isNaN(Date.parse(wert))
}

async function alsDatenUrl(bild: Blob): Promise<string> {
  return `data:${bild.type};base64,${alsBase64(new Uint8Array(await bild.arrayBuffer()))}`
}

export function alsBase64(bytes: Uint8Array): string {
  let binaer = ''
  // In Stücken, weil fromCharCode nur begrenzt viele Argumente verträgt.
  for (let i = 0; i < bytes.length; i += 0x8000) binaer += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binaer)
}

function ausDatenUrl(wert: unknown): Blob | undefined {
  if (typeof wert !== 'string') return undefined
  const komma = wert.indexOf(',')
  const typ = /^data:(image\/[a-z+.-]+);base64$/.exec(wert.slice(0, komma))?.[1]
  if (!typ) return undefined
  try {
    return new Blob([Uint8Array.from(atob(wert.slice(komma + 1)), (z) => z.charCodeAt(0))], { type: typ })
  } catch {
    return undefined
  }
}
