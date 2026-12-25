import Dexie, { type Table } from 'dexie'
import type { FreierTag, Gericht } from './plan'
import type { Foto, Rezept } from './rezept'

export interface Kind {
  name: string
  portionen: number
}

export interface Einstellungen {
  /** Es gibt genau einen Datensatz mit dieser festen ID. */
  id: 'haupt'
  eigenePortionen: number
  kinder: Kind[]
  /** Merkt, dass die Startrezepte schon angelegt wurden, damit gelöschte nicht wiederkommen. */
  grundstockGeladen?: boolean
  letzterExport?: string
  /** Ab diesem Zeitpunkt erinnert die Startseite an die Sicherung. */
  sicherungErinnernAb?: string
}

/** Die lokale Datenbank im Browser. Jede Etappe ergänzt ihre Tabellen in einer neuen version(). */
export class AppDatenbank extends Dexie {
  einstellungen!: Table<Einstellungen, string>
  rezepte!: Table<Rezept, string>
  /** Eigene Tabelle, damit die Rezeptsuche keine Bilder laden muss. */
  fotos!: Table<Foto, string>
  gerichte!: Table<Gericht, string>
  freieTage!: Table<FreierTag, string>

  constructor(name = 'my-hello-fresh-app') {
    super(name)
    this.version(1).stores({ einstellungen: 'id' })
    this.version(2).stores({ rezepte: 'id', fotos: 'rezeptId' })
    this.version(3).stores({ gerichte: 'id, tag, rezeptId', freieTage: 'tag' })
  }
}

export const db = new AppDatenbank()
