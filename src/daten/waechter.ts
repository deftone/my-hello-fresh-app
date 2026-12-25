import { db, type AppDatenbank } from './db'

/** So lange darf eine Antwort dauern. Normal sind wenige Millisekunden. */
export const FRIST_MS = 5000

const letztesEreignis = new WeakMap<AppDatenbank, string>()

/** Merkt sich, was der Browser zuletzt über die Verbindung gemeldet hat. Das hilft beim Suchen der Ursache. */
export function beobachte(datenbank: AppDatenbank = db): void {
  const merke = (text: string) => () => { letztesEreignis.set(datenbank, `${text} um ${new Date().toLocaleTimeString('de-DE')}`) }
  datenbank.on('blocked', merke('ein anderes Fenster blockiert das Update'))
  datenbank.on('close', merke('der Browser hat die Verbindung geschlossen'))
}

/** Liest einmal quer durch alle Tabellen. Ergibt undefined, wenn alles antwortet, sonst den Grund. */
export async function pruefeDatenbank(datenbank: AppDatenbank = db, frist = FRIST_MS): Promise<string | undefined> {
  let wecker: ReturnType<typeof setTimeout> | undefined
  const zuSpaet = new Promise<string>((fertig) => {
    wecker = setTimeout(() => fertig(`keine Antwort nach ${frist / 1000} Sekunden, Verbindung ${datenbank.isOpen() ? 'offen' : 'nicht offen'}`), frist)
  })
  // Eine Sperre auf nur einer Tabelle hält diese Abfrage ebenso auf wie die Seiten der App.
  const antwort = datenbank.transaction('r', datenbank.tables, () => datenbank.einstellungen.count())
    .then(() => undefined, (fehler: unknown) => beschreibe(fehler))
  const grund = await Promise.race([antwort, zuSpaet])
  clearTimeout(wecker)
  const ereignis = letztesEreignis.get(datenbank)
  return grund && ereignis ? `${grund}; ${ereignis}` : grund
}

export function beschreibe(fehler: unknown): string {
  return fehler instanceof Error ? `${fehler.name}: ${fehler.message}` : String(fehler)
}

/**
 * Lässt die Datenbank los, solange die App im Hintergrund ist. Sonst liest ein zweites Fenster nach jeder Änderung
 * mit, wird dabei von Android gebremst und blockiert so lange das Speichern im vorderen Fenster.
 *
 * Dexie kann das schon für Seiten, die der Browser beim Zurückblättern aufhebt, und hört dafür auf „pagehide“ und
 * „pageshow“: Es schließt die Verbindung und holt später alles nach. Hier lösen wir dasselbe beim Wechsel der App aus.
 */
export function ruheImHintergrund(): void {
  let ruht = false
  window.addEventListener('pageshow', (e) => { if (e.persisted) ruht = false })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden === ruht) return
    const verdeckt = document.hidden
    window.dispatchEvent(new PageTransitionEvent(verdeckt ? 'pagehide' : 'pageshow', { persisted: true }))
    ruht = verdeckt
  })
}
