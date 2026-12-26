import { db, type AppDatenbank } from './db'
import type { Ernaehrung, Rezept, RezeptInhalt } from './rezept'

/** Das Foto bleibt bei undefined unverändert und wird bei null entfernt. */
export async function speichereRezept(
  inhalt: RezeptInhalt, id?: string, foto?: Blob | null, datenbank: AppDatenbank = db,
): Promise<string> {
  const jetzt = new Date().toISOString()
  const rezeptId = id ?? crypto.randomUUID()
  await datenbank.transaction('rw', datenbank.rezepte, datenbank.fotos, async () => {
    const alt = await datenbank.rezepte.get(rezeptId)
    await datenbank.rezepte.put({
      ...inhalt, id: rezeptId, erstelltAm: alt?.erstelltAm ?? jetzt, geaendertAm: jetzt,
      ...(alt?.zuletztGekocht ? { zuletztGekocht: alt.zuletztGekocht } : {}),
    })
    if (foto === null) await datenbank.fotos.delete(rezeptId)
    else if (foto) await datenbank.fotos.put({ rezeptId, bild: foto })
  })
  return rezeptId
}

export async function loescheRezept(id: string, datenbank: AppDatenbank = db): Promise<void> {
  await datenbank.transaction('rw', datenbank.rezepte, datenbank.fotos, datenbank.gerichte, datenbank.erledigteZutaten, async () => {
    await datenbank.rezepte.delete(id)
    await datenbank.fotos.delete(id)
    const gerichte = await datenbank.gerichte.where('rezeptId').equals(id).primaryKeys()
    await datenbank.gerichte.bulkDelete(gerichte)
    await datenbank.erledigteZutaten.where('gerichtId').anyOf(gerichte).delete()
  })
}

/** Legt alle Rezepte neu an, ohne Vorhandenes zu ändern. Entweder alle oder keines. */
export async function ergaenzeRezepte(inhalte: RezeptInhalt[], datenbank: AppDatenbank = db): Promise<void> {
  const jetzt = new Date().toISOString()
  await datenbank.rezepte.bulkAdd(
    inhalte.map((r) => ({ ...r, id: crypto.randomUUID(), erstelltAm: jetzt, geaendertAm: jetzt })))
}

export function titelSchluessel(titel: string): string {
  return titel.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

/** Sagt für jedes neue Rezept, ob der Titel schon in der Sammlung oder weiter oben in der Datei steht. */
export function findeDoppelte(neue: RezeptInhalt[], vorhandeneTitel: string[]): boolean[] {
  const gesehen = new Set(vorhandeneTitel.map(titelSchluessel))
  return neue.map((r) => {
    const schluessel = titelSchluessel(r.titel)
    const doppelt = gesehen.has(schluessel)
    gesehen.add(schluessel)
    return doppelt
  })
}

export interface Rezeptfilter {
  suche: string
  ernaehrung?: Ernaehrung
  tags: string[]
}

/** Alle Suchwörter und alle gewählten Tags müssen passen. Sortiert nach Titel. */
export function filtereRezepte(rezepte: Rezept[], filter: Rezeptfilter): Rezept[] {
  const woerter = filter.suche.toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
  return rezepte
    .filter((r) => {
      if (filter.ernaehrung && r.ernaehrung !== filter.ernaehrung) return false
      if (!filter.tags.every((t) => r.tags.includes(t))) return false
      const zutaten = [...r.zutaten, ...r.varianten.flatMap((v) => [...v.hinzufuegen, ...v.ersetzen.map((e) => e.durch)])]
      const text = [r.titel, ...r.tags, ...zutaten.map((z) => z.name)].join(' ').toLocaleLowerCase('de')
      return woerter.every((w) => text.includes(w))
    })
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de'))
}

export function alleTags(rezepte: Rezept[]): string[] {
  return [...new Set(rezepte.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'de'))
}
