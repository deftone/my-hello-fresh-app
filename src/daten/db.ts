import Dexie, { type Table } from 'dexie'
import type { EigenerEintrag, Vorliebe } from './einkauf'
import type { GelernteHaltbarkeit, Kuehlgut } from './kuehlschrank'
import type { FreierTag, Gericht } from './plan'
import type { Foto, Rezept } from './rezept'
import type { Vorratsartikel } from './vorrat'
import { ausHaekchen, type AltesHaekchen, type Zettelposten, type Zettelwoche } from './zettel'
import type { Zuordnung } from './zutaten'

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
  /** So viele Tage nach der letzten Sicherung erinnert die Startseite. Fehlt der Wert, gilt der Standard. */
  sicherungAlleTage?: number
  /** Vorher erinnert die Startseite nicht, auch wenn die Sicherung schon fällig wäre. */
  sicherungVerschobenBis?: string
  /** Nur noch gelesen: So merkten sich ältere Versionen der App die erste Erinnerung. */
  sicherungErinnernAb?: string
}

/** Zugang zum privaten Repository. Steht nicht in den Einstellungen, damit der Token nie in eine Sicherung gerät. */
export interface GithubZugang {
  id: 'haupt'
  /** Als „besitzer/name“. */
  repository: string
  token: string
  /** Fehlt bis zur ersten Sicherung von Hand. Vorher sichert die App nicht von selbst. */
  letzteSicherung?: string
  /** Warum der letzte Versuch nicht geklappt hat. */
  fehler?: string
}

/** Die lokale Datenbank im Browser. Jede Etappe ergänzt ihre Tabellen in einer neuen version(). */
export class AppDatenbank extends Dexie {
  einstellungen!: Table<Einstellungen, string>
  rezepte!: Table<Rezept, string>
  /** Eigene Tabelle, damit die Rezeptsuche keine Bilder laden muss. */
  fotos!: Table<Foto, string>
  gerichte!: Table<Gericht, string>
  freieTage!: Table<FreierTag, string>
  vorrat!: Table<Vorratsartikel, string>
  vorlieben!: Table<Vorliebe, string>
  eintraege!: Table<EigenerEintrag, string>
  kuehlschrank!: Table<Kuehlgut, string>
  haltbarkeiten!: Table<GelernteHaltbarkeit, string>
  zuordnungen!: Table<Zuordnung, string>
  zettel!: Table<Zettelposten, string>
  zettelwochen!: Table<Zettelwoche, string>
  github!: Table<GithubZugang, string>

  constructor(name = 'my-hello-fresh-app') {
    super(name)
    this.version(1).stores({ einstellungen: 'id' })
    this.version(2).stores({ rezepte: 'id', fotos: 'rezeptId' })
    this.version(3).stores({ gerichte: 'id, tag, rezeptId', freieTage: 'tag' })
    this.version(4).stores({ vorrat: 'id', vorlieben: 'id', eintraege: 'id', erledigteZutaten: 'id, gerichtId' })
    this.version(5).stores({ kuehlschrank: 'id, bis', haltbarkeiten: 'id' })
    this.version(6).stores({ zuordnungen: 'id' })
    this.version(7).stores({ zettel: 'id, woche', zettelwochen: 'id' }).upgrade(async (t) => {
      const [haekchen, gerichte, rezepte] = await Promise.all([
        t.table<AltesHaekchen>('erledigteZutaten').toArray(), t.table<Gericht>('gerichte').toArray(), t.table<Rezept>('rezepte').toArray(),
      ])
      await t.table<Zettelposten>('zettel').bulkAdd(ausHaekchen(haekchen, gerichte, rezepte))
    })
    // Erst eine Version später, weil die Umstellung davor die alte Tabelle noch liest.
    this.version(8).stores({ erledigteZutaten: null })
    this.version(9).stores({ github: 'id' })
  }
}

export const db = new AppDatenbank()
