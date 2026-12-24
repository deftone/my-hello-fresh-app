import Dexie, { type Table } from 'dexie'

export interface Kind {
  name: string
  portionen: number
}

export interface Einstellungen {
  /** Es gibt genau einen Datensatz mit dieser festen ID. */
  id: 'haupt'
  eigenePortionen: number
  kinder: Kind[]
}

/** Die lokale Datenbank im Browser. Jede Etappe ergänzt ihre Tabellen in einer neuen version(). */
export class AppDatenbank extends Dexie {
  einstellungen!: Table<Einstellungen, string>

  constructor(name = 'my-hello-fresh-app') {
    super(name)
    this.version(1).stores({ einstellungen: 'id' })
  }
}

export const db = new AppDatenbank()
