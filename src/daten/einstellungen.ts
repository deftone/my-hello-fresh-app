import { db, type AppDatenbank, type Einstellungen } from './db'

export const STANDARD: Einstellungen = {
  id: 'haupt',
  eigenePortionen: 1,
  kinder: [
    { name: 'Kind 1', portionen: 0.75 },
    { name: 'Kind 2', portionen: 0.75 },
  ],
}

export const SCHRITT = 0.25
export const MAX_PORTIONEN = 5
/** Für ein einzelnes Gericht darf es mehr sein, falls Besuch kommt. */
export const MAX_PRO_GERICHT = 20

export async function ladeEinstellungen(datenbank: AppDatenbank = db): Promise<Einstellungen> {
  return (await datenbank.einstellungen.get('haupt')) ?? STANDARD
}

/** Liest, ändert und speichert in einer Transaktion, damit schnelles Tippen keine Änderung verliert. */
export async function aendereEinstellungen(
  aenderung: (alt: Einstellungen) => Einstellungen,
  datenbank: AppDatenbank = db,
): Promise<void> {
  await datenbank.transaction('rw', datenbank.einstellungen, async () => {
    await datenbank.einstellungen.put(aenderung(await ladeEinstellungen(datenbank)))
  })
}

/** Rundet auf Viertelportionen und hält den Wert in den Grenzen. */
export function begrenzePortionen(wert: number, min = 0, max = MAX_PORTIONEN): number {
  const gerundet = Math.round(wert / SCHRITT) * SCHRITT
  return Math.min(max, Math.max(min, gerundet))
}

export function gesamtPortionen(e: Einstellungen): number {
  return e.kinder.reduce((summe, kind) => summe + kind.portionen, e.eigenePortionen)
}

export function formatiereZahl(wert: number): string {
  return wert.toLocaleString('de-DE', { maximumFractionDigits: 2 })
}
