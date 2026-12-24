import { formatiereZahl } from './einstellungen'
import { leseZahl } from './mengen'
import { pruefeRezept } from './pruefung'
import type { Bereich, Einheit, Ernaehrung, RezeptInhalt, ZutatOhneId } from './rezept'

/** Zutat im Formular: Die Menge bleibt Text, damit halb getippte Zahlen wie „1,“ stehen bleiben. */
export interface ZutatEntwurf {
  id: string
  name: string
  menge: string
  einheit: Einheit
  bereich: Bereich
}

export interface VarianteEntwurf {
  id: string
  name: string
  hinweise: string
  weglassen: string[]
  /** Zutaten-ID der Basis → Ersatz */
  ersetzen: Record<string, ZutatEntwurf>
  hinzufuegen: ZutatEntwurf[]
}

export interface Entwurf {
  titel: string
  ernaehrung: Ernaehrung
  portionen: string
  dauer: string
  tags: string
  zutaten: ZutatEntwurf[]
  schritte: { id: string; text: string }[]
  varianten: VarianteEntwurf[]
}

const neueId = () => crypto.randomUUID().slice(0, 8)

export const leereZutat = (): ZutatEntwurf => ({ id: neueId(), name: '', menge: '', einheit: 'g', bereich: 'Obst und Gemüse' })
export const leererSchritt = (text = '') => ({ id: neueId(), text })
export const leereVariante = (): VarianteEntwurf =>
  ({ id: neueId(), name: 'Kinder', hinweise: '', weglassen: [], ersetzen: {}, hinzufuegen: [] })

export function alsEntwurf(r?: RezeptInhalt): Entwurf {
  if (!r) {
    return {
      titel: '', ernaehrung: 'vegan', portionen: '4', dauer: '', tags: '',
      zutaten: [leereZutat()], schritte: [leererSchritt()], varianten: [],
    }
  }
  const zutat = (z: ZutatOhneId, id = neueId()): ZutatEntwurf =>
    ({ id, name: z.name, menge: zahl(z.menge), einheit: z.einheit, bereich: z.bereich })
  return {
    titel: r.titel,
    ernaehrung: r.ernaehrung,
    portionen: zahl(r.portionen),
    dauer: zahl(r.dauerMinuten),
    tags: r.tags.join(', '),
    zutaten: r.zutaten.map((z) => zutat(z, z.id)),
    schritte: r.schritte.map((s) => leererSchritt(s)),
    varianten: r.varianten.map((v) => ({
      id: neueId(), name: v.name, hinweise: v.hinweise, weglassen: v.weglassen,
      ersetzen: Object.fromEntries(v.ersetzen.map((e) => [e.id, zutat(e.durch)])),
      hinzufuegen: v.hinzufuegen.map((z) => zutat(z)),
    })),
  }
}

/** Wandelt das Formular um und prüft es mit denselben Regeln wie beim Import. */
export function ausEntwurf(e: Entwurf): { inhalt: RezeptInhalt; fehler: string[] } {
  const zutat = (z: ZutatEntwurf) => ({ name: z.name, menge: leseZahl(z.menge), einheit: z.menge.trim() ? z.einheit : '', bereich: z.bereich })
  const ausgefuellt = (z: ZutatEntwurf) => z.name.trim() !== '' || z.menge.trim() !== ''
  const zutaten = e.zutaten.filter(ausgefuellt)
  const fehler: string[] = []
  const inhalt = pruefeRezept({
    titel: e.titel,
    ernaehrung: e.ernaehrung,
    portionen: leseZahl(e.portionen),
    dauerMinuten: leseZahl(e.dauer),
    tags: e.tags.split(','),
    zutaten: zutaten.map((z) => ({ id: z.id, ...zutat(z) })),
    schritte: e.schritte.map((s) => s.text),
    // Regeln zu gelöschten Zutaten fallen hier von selbst weg.
    varianten: e.varianten.map((v) => ({
      name: v.name,
      hinweise: v.hinweise,
      weglassen: zutaten.filter((z) => v.weglassen.includes(z.id)).map((z) => z.id),
      ersetzen: zutaten.flatMap((z) => (v.ersetzen[z.id] ? [{ id: z.id, durch: zutat(v.ersetzen[z.id]!) }] : [])),
      hinzufuegen: v.hinzufuegen.filter(ausgefuellt).map(zutat),
    })),
  }, '', fehler)
  return { inhalt, fehler }
}

function zahl(wert?: number): string {
  // Ohne Tausenderpunkt, sonst läse leseZahl „1.200“ als 1,2.
  return wert === undefined ? '' : wert < 1000 ? formatiereZahl(wert) : String(wert).replace('.', ',')
}
