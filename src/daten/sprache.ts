import { istBekannt, type Zustand } from './haltbarkeit'
import { montagVon, plusTage, istTag, type Tag } from './kalender'
import type { KuehlEinheit } from './kuehlschrank'

/** Was ein gesprochener oder getippter Satz bedeutet. */
export type Satz =
  | { art: 'rein'; name: string; rest: boolean; menge?: number; einheit?: KuehlEinheit; zustand?: Zustand; bis?: Tag; /** Fehlt, wenn kein Ort genannt ist. */ gefroren?: boolean }
  | { art: 'fastLeer' | 'weg'; name: string }

const ZAHLWOERTER: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  elf: 11, zwölf: 12, eineinhalb: 1.5, anderthalb: 1.5, zweieinhalb: 2.5, dreieinhalb: 3.5,
}
const EINHEIT_WOERTER: Record<string, KuehlEinheit> = {
  portionen: 'Portion', portion: 'Portion', kilogramm: 'kg', kilo: 'kg', kg: 'kg', gramm: 'g', g: 'g',
  milliliter: 'ml', ml: 'ml', liter: 'l', l: 'l', stücke: 'Stück', stück: 'Stück', dosen: 'Dose', dose: 'Dose',
  gläser: 'Glas', glas: 'Glas', packungen: 'Packung', packung: 'Packung', päckchen: 'Packung', becher: 'Packung', flaschen: 'Packung',
  flasche: 'Packung', bund: 'Bund', scheiben: 'Scheibe', scheibe: 'Scheibe', zehen: 'Zehe', zehe: 'Zehe',
}
const WOCHENTAGE = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag']
const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']

const oder = (woerter: string[]) => [...woerter].sort((a, b) => b.length - a.length).join('|')
const ZAHL = `\\d+(?:[.,]\\d+)?|(?:eine?n? )?halbe[rsn]?|${oder(Object.keys(ZAHLWOERTER))}`

// Alle Muster arbeiten auf einem Text mit Leerzeichen an beiden Enden, denn \b kennt keine Umlaute.
const FUELLWORT = '(?: jetzt| schon| auch| leider| langsam| noch| komplett| ganz)*'
const FAST_LEER = new RegExp(
  `(?: ist| sind| wird| werden| geht| gehen)?${FUELLWORT}(?: (?:fast|beinahe|bald) (?:leer|alle|weg|aus|aufgebraucht)| zur neige| knapp) $`, 'i')
const WEG = new RegExp(
  `(?: ist| sind| wurde| wurden)?${FUELLWORT} (?:weg|leer|alle|aufgegessen|gegessen|aufgebraucht|verbraucht|verdorben|schlecht|weggeworfen|entsorgt) $`, 'i')
const ANFANG = /^ (?:(?:bitte|ich habe|wir haben|es gibt|da ist|da sind|packe?|stelle?|lege?|tue?|noch) )+/i
const ARTIKEL = /^ (?:(?:der|die|das|den|dem|ein bisschen|ein paar|ein|eine|einen|etwas|mein|meine|unser|unsere|von) )+/i
const ORT = new RegExp(
  `(?: ist| sind| liegt| liegen| steht| stehen| kommt| kommen)?${FUELLWORT} (?:in den|im|in) kühlschrank(?: gelegt| gestellt| getan| gepackt| rein| hinein)? `, 'i')
const ORT_TK = new RegExp(
  `(?: ist| sind| liegt| liegen| steht| stehen| kommt| kommen)?${FUELLWORT} (?:in den|in die|in das|ins|im|in der|in) ` +
  '(?:tk[- ]?(?:schrank|fach|truhe)?|tiefkühl(?:er|[- ]?(?:schrank|fach|truhe))|gefrier(?:er|[- ]?(?:schrank|fach|truhe))|froster)' +
  '(?: gelegt| gestellt| getan| gepackt| rein| hinein)? ', 'i')
const EINGEFROREN = new RegExp(`(?: ist| sind| wurde| wurden)?${FUELLWORT} (?:eingefroren(?:e[rsnm]?)?|einfrieren|einfriere) `, 'i')
const BIS = new RegExp(
  ` (?:ist |sind )?(?:haltbar |gut |mindestens )*bis(?: zum)? (heute|übermorgen|morgen|${WOCHENTAGE.join('|')}|(\\d{1,2})\\.? ?(\\d{1,2}|${MONATE.join('|')})\\.?(?: ?(20\\d\\d|\\d\\d))?) `, 'i')
const MENGE = new RegExp(` (${ZAHL}) ?(${oder(Object.keys(EINHEIT_WOERTER))}) (?:von )?`, 'i')
const ANZAHL = new RegExp(`^ (\\d+|${oder(Object.keys(ZAHLWOERTER).filter((w) => !/^eine?[nmr]?$/.test(w)))}) `, 'i')
const RESTE = /^ (?:die |der |den |ein |einen )?reste?(?: vom| von der| von dem| von den| von| der| des)? /i
const UEBRIG = /(?: ist| sind)?(?: noch)? übrig /i
const ZUSTANDSWORT: [RegExp, Zustand][] = [
  [/ (?:geöffnet|offen|angebrochen)(?:e[rsnm]?)? /i, 'offen'],
  [/ gekocht(?:e[rsnm]?)? /i, 'gekocht'],
  [/ frisch(?:e[rsnm]?)? /i, 'frisch'],
]

export function verstehe(text: string, heute: Tag): Satz | undefined {
  // Kommas trennen Satzteile, außer in Zahlen wie „1,5“.
  let s = ` ${text.replace(/,(?!\d)/g, ' ').replace(/[.!?]+\s*$/, '').replace(/\s+/g, ' ').trim()} `
  const nimm = (muster: RegExp): RegExpExecArray | null => {
    const treffer = muster.exec(s)
    if (treffer) s = `${s.slice(0, treffer.index)} ${s.slice(treffer.index + treffer[0].length)}`.replace(/\s+/g, ' ')
    if (!s.startsWith(' ')) s = ` ${s}`
    return treffer
  }
  nimm(ANFANG)

  for (const [muster, art] of [[FAST_LEER, 'fastLeer'], [WEG, 'weg']] as const) {
    if (!nimm(muster)) continue
    nimm(ARTIKEL)
    nimm(RESTE)
    const name = alsName(s)
    return name ? { art, name } : undefined
  }

  let gefroren: boolean | undefined
  const nimmOrt = () => {
    if (nimm(ORT_TK) ?? nimm(EINGEFROREN)) gefroren = true
    else if (nimm(ORT)) gefroren = false
  }
  nimmOrt()
  const bis = liesDatum(nimm(BIS), heute)
  nimmOrt()
  let rest = nimm(UEBRIG) !== null
  const satz: Extract<Satz, { art: 'rein' }> = { art: 'rein', name: '', rest }
  if (bis) satz.bis = bis
  if (gefroren !== undefined) satz.gefroren = gefroren

  const menge = nimm(MENGE)
  if (menge) {
    satz.menge = liesZahl(menge[1]!)
    satz.einheit = EINHEIT_WOERTER[menge[2]!.toLowerCase()]!
  }
  if (nimm(RESTE)) rest = true
  satz.rest = rest
  const anzahl = menge ? null : nimm(ANZAHL)
  if (anzahl) {
    satz.menge = liesZahl(anzahl[1]!)
    satz.einheit = 'Stück'
  }
  nimm(ARTIKEL)
  // „Gekochter Schinken“ ist ein eigenes Lebensmittel und kein gekochter Rest.
  if (!istBekannt(s)) {
    for (const [muster, zustand] of ZUSTANDSWORT) if (nimm(muster)) satz.zustand = zustand
  }
  if (rest) satz.zustand = 'gekocht'
  satz.name = alsName(s)
  return satz.name ? satz : undefined
}

function alsName(s: string): string {
  const name = s.trim()
  return name.charAt(0).toLocaleUpperCase('de') + name.slice(1)
}

function liesZahl(text: string): number {
  const klein = text.toLowerCase()
  if (klein.includes('halbe')) return 0.5
  return ZAHLWOERTER[klein] ?? Number(klein.replace(',', '.'))
}

function liesDatum(treffer: RegExpExecArray | null, heute: Tag): Tag | undefined {
  if (!treffer) return undefined
  const wort = treffer[1]!.toLowerCase()
  const nah = ['heute', 'morgen', 'übermorgen'].indexOf(wort)
  if (nah >= 0) return plusTage(heute, nah)
  const wochentag = WOCHENTAGE.indexOf(wort)
  if (wochentag >= 0) {
    const tag = plusTage(montagVon(heute), wochentag)
    return tag < heute ? plusTage(tag, 7) : tag
  }
  const monat = MONATE.indexOf(treffer[3]!.toLowerCase()) + 1 || Number(treffer[3])
  const jahr = treffer[4] ? 2000 + (Number(treffer[4]) % 100) : Number(heute.slice(0, 4))
  const alsTag = (j: number) => `${j}-${String(monat).padStart(2, '0')}-${treffer[2]!.padStart(2, '0')}`
  // Ohne Jahr ist im Dezember mit „5. Januar“ das nächste Jahr gemeint.
  const tag = !treffer[4] && alsTag(jahr) < heute ? alsTag(jahr + 1) : alsTag(jahr)
  return istTag(tag) ? tag : undefined
}
