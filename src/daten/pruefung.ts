import {
  BEREICHE, EINHEITEN, ERNAEHRUNGEN, type RezeptInhalt, type Variante, type Zutat, type ZutatOhneId,
} from './rezept'

export const FORMAT_VERSION = 1

/** Sammelt alle Probleme einer Datei, damit man sie nicht einzeln nacheinander findet. */
export class ImportFehler extends Error {
  readonly meldungen: string[]
  constructor(meldungen: string[]) {
    super(meldungen.join('\n'))
    this.name = 'ImportFehler'
    this.meldungen = meldungen
  }
}

export type Objekt = Record<string, unknown>

export function istObjekt(wert: unknown): wert is Objekt {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert)
}

export function leseJson(text: string): Objekt {
  // Aus dem Chat kopierter Text steckt oft in einem ```json-Block.
  const block = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  let wert: unknown
  try {
    wert = JSON.parse((block?.[1] ?? text).trim())
  } catch {
    throw new ImportFehler(['Das ist kein gültiges JSON. Vielleicht fehlt am Anfang oder Ende ein Stück.'])
  }
  if (!istObjekt(wert)) throw new ImportFehler(['Der Inhalt hat nicht das erwartete Format.'])
  return wert
}

export function pruefeVersion(wert: Objekt): void {
  const version = wert.formatVersion
  if (version === FORMAT_VERSION) return
  throw new ImportFehler([
    typeof version === 'number' && version > FORMAT_VERSION
      ? 'Die Datei stammt aus einer neueren Version der App. Bitte aktualisiere zuerst die App.'
      : `„formatVersion“ fehlt oder ist unbekannt. Erwartet wird ${FORMAT_VERSION}.`,
  ])
}

/** Liest eine Datei im Rezeptformat. Wirft ImportFehler mit allen gefundenen Problemen. */
export function leseRezeptdatei(text: string): RezeptInhalt[] {
  const wurzel = leseJson(text)
  if (wurzel.art === 'sicherung') {
    throw new ImportFehler(['Das ist eine vollständige Sicherung. Sie lässt sich in den Einstellungen wiederherstellen.'])
  }
  pruefeVersion(wurzel)
  if (!Array.isArray(wurzel.rezepte) || wurzel.rezepte.length === 0) {
    throw new ImportFehler(['Die Datei enthält keine Rezepte.'])
  }
  const fehler: string[] = []
  const rezepte = wurzel.rezepte.map((roh, i) => pruefeRezept(roh, `Rezept ${i + 1}`, fehler))
  if (fehler.length > 0) throw new ImportFehler(fehler)
  return rezepte
}

/** Prüft ein Rezept und schreibt Probleme nach `fehler`. Das Ergebnis ist nur ohne neue Fehler brauchbar. */
export function pruefeRezept(roh: unknown, ort: string, fehler: string[]): RezeptInhalt {
  const r = objekt(roh, ort, fehler)
  const titel = text(r.titel)
  const hier = titel ? [ort, `„${titel}“`].filter(Boolean).join(' ') : ort
  const melde = (meldung: string) => fehler.push(hier ? `${hier}: ${meldung}` : meldung)
  const stelle = (name: string) => (hier ? `${hier}, ${name}` : name)

  if (!titel) melde('Der Titel fehlt.')
  if (!ERNAEHRUNGEN.includes(r.ernaehrung as never)) {
    melde(`„ernaehrung“ muss ${aufzaehlung(ERNAEHRUNGEN)} sein.`)
  }
  if (!istPositiv(r.portionen)) melde('Die Portionen müssen eine Zahl größer als 0 sein.')
  if (r.dauerMinuten != null && !istPositiv(r.dauerMinuten)) melde('Die Dauer muss eine Zahl größer als 0 sein.')

  const zutatenRoh = liste(r.zutaten, 'zutaten', true, melde)
  const vergeben = new Set<string>()
  for (const z of zutatenRoh) {
    const id = istObjekt(z) ? text(z.id) : ''
    if (id && vergeben.has(id)) melde(`Die Zutaten-ID „${id}“ kommt doppelt vor.`)
    if (id) vergeben.add(id)
  }
  let nummer = 0
  const neueId = () => {
    do nummer++; while (vergeben.has(`z${nummer}`))
    return `z${nummer}`
  }
  const zutaten: Zutat[] = zutatenRoh.map((z, i) => ({
    id: (istObjekt(z) && text(z.id)) || neueId(),
    ...pruefeZutat(z, stelle(`Zutat ${i + 1}`), fehler),
  }))
  const ids = new Set(zutaten.map((z) => z.id))

  const ergebnis: RezeptInhalt = {
    titel,
    ernaehrung: r.ernaehrung as RezeptInhalt['ernaehrung'],
    portionen: r.portionen as number,
    tags: [...new Set(texte(r.tags, 'tags', false, melde))],
    zutaten,
    schritte: texte(r.schritte, 'schritte', true, melde),
    varianten: liste(r.varianten, 'varianten', false, melde).map((v, i) =>
      pruefeVariante(v, ids, stelle(`Variante ${i + 1}`), fehler)),
  }
  if (r.dauerMinuten != null) ergebnis.dauerMinuten = r.dauerMinuten as number
  return ergebnis
}

function pruefeVariante(roh: unknown, ids: Set<string>, ort: string, fehler: string[]): Variante {
  const v = objekt(roh, ort, fehler)
  const melde = (meldung: string) => fehler.push(`${ort}: ${meldung}`)
  const name = text(v.name)
  if (!name) melde('Der Name fehlt.')
  if (v.hinweise != null && typeof v.hinweise !== 'string') melde('„hinweise“ muss ein Text sein.')

  const weglassen = texte(v.weglassen, 'weglassen', false, melde)
  const ersetzen = liste(v.ersetzen, 'ersetzen', false, melde).map((e, i) => {
    const eintrag = objekt(e, `${ort}, Ersatz ${i + 1}`, fehler)
    return { id: text(eintrag.id), durch: pruefeZutat(eintrag.durch, `${ort}, Ersatz ${i + 1}`, fehler) }
  })
  const benutzt = new Set<string>()
  for (const id of [...weglassen, ...ersetzen.map((e) => e.id)]) {
    if (!ids.has(id)) melde(`Es gibt keine Zutat mit der ID „${id}“.`)
    else if (benutzt.has(id)) melde(`Die Zutat „${id}“ wird mehrfach weggelassen oder ersetzt.`)
    benutzt.add(id)
  }
  return {
    name,
    hinzufuegen: liste(v.hinzufuegen, 'hinzufuegen', false, melde).map((z, i) =>
      pruefeZutat(z, `${ort}, zusätzliche Zutat ${i + 1}`, fehler)),
    weglassen,
    ersetzen,
    hinweise: text(v.hinweise),
  }
}

function pruefeZutat(roh: unknown, ort: string, fehler: string[]): ZutatOhneId {
  const z = objekt(roh, ort, fehler)
  const name = text(z.name)
  const hier = name ? `${ort} „${name}“` : ort
  const einheit = z.einheit ?? ''
  const bereich = z.bereich ?? 'Sonstiges'
  if (!name) fehler.push(`${hier}: Der Name fehlt.`)
  if (z.menge != null && !istPositiv(z.menge)) fehler.push(`${hier}: Die Menge muss eine Zahl größer als 0 sein.`)
  if (!EINHEITEN.includes(einheit as never)) {
    fehler.push(`${hier}: Die Einheit „${String(einheit)}“ ist unbekannt. Möglich sind ${aufzaehlung(EINHEITEN.filter(Boolean))}.`)
  }
  if (!BEREICHE.includes(bereich as never)) {
    fehler.push(`${hier}: Der Bereich „${String(bereich)}“ ist unbekannt. Möglich sind ${aufzaehlung(BEREICHE)}.`)
  }
  const ergebnis = { name, einheit, bereich } as ZutatOhneId
  if (z.menge != null) ergebnis.menge = z.menge as number
  return ergebnis
}

function objekt(wert: unknown, ort: string, fehler: string[]): Objekt {
  if (istObjekt(wert)) return wert
  fehler.push(`${ort}: Hier fehlen Angaben oder sie haben das falsche Format.`)
  return {}
}

function liste(wert: unknown, feld: string, pflicht: boolean, melde: (m: string) => void): unknown[] {
  if (Array.isArray(wert)) return wert
  if (wert != null || pflicht) melde(`„${feld}“ fehlt oder ist keine Liste.`)
  return []
}

function texte(wert: unknown, feld: string, pflicht: boolean, melde: (m: string) => void): string[] {
  const eintraege = liste(wert, feld, pflicht, melde)
  if (eintraege.some((e) => typeof e !== 'string')) melde(`„${feld}“ darf nur Texte enthalten.`)
  return eintraege.map(text).filter(Boolean)
}

function text(wert: unknown): string {
  return typeof wert === 'string' ? wert.trim() : ''
}

export function istPositiv(wert: unknown): wert is number {
  return typeof wert === 'number' && Number.isFinite(wert) && wert > 0
}

function aufzaehlung(werte: readonly string[]): string {
  return `${werte.slice(0, -1).join(', ')} oder ${werte.at(-1)}`
}
