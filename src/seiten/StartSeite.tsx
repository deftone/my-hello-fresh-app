import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { KuehlgutText } from '../komponenten/KuehlgutText'
import { db } from '../daten/db'
import { ladeEinstellungen } from '../daten/einstellungen'
import { heute } from '../daten/kalender'
import { dringlichkeit } from '../daten/kuehlschrank'
import { erinnereSpaeter, sollErinnern } from '../daten/sicherung'

export function StartSeite() {
  const daten = useLiveQuery(async () => ({
    e: await ladeEinstellungen(),
    inhalt: await db.kuehlschrank.orderBy('bis').toArray(),
  }))
  const aktuell = heute()
  const faellig = daten?.inhalt.filter((gut) => dringlichkeit(gut.bis, aktuell) !== undefined) ?? []

  return (
    <>
      <h1>Bald verbrauchen</h1>
      {daten && faellig.length === 0 && (
        <p className="bald">
          {daten.inhalt.length > 0 ? 'In den nächsten drei Tagen läuft nichts ab.' : 'Im Kühlschrank ist noch nichts eingetragen.'}
        </p>
      )}
      {faellig.length > 0 && (
        <ul className="kuehlliste">
          {faellig.map((gut) => (
            <li key={gut.id} className={dringlichkeit(gut.bis, aktuell)}>
              <span className="name"><KuehlgutText gut={gut} heute={aktuell} /></span>
            </li>
          ))}
        </ul>
      )}
      {daten && <p><Link to="/kuehlschrank">Zum Kühlschrank</Link></p>}
      {daten && sollErinnern(daten.e) && (
        <section className="kasten">
          <h2>Zeit für eine Sicherung</h2>
          <p>Deine Rezepte liegen nur auf diesem Handy. Mit einer Sicherung gehen sie nicht verloren.</p>
          <div className="knopfzeile">
            <Link to="/einstellungen" className="knopf">Zur Sicherung</Link>
            <button type="button" className="zweit" onClick={() => void erinnereSpaeter(7)}>In einer Woche</button>
          </div>
        </section>
      )}
    </>
  )
}
