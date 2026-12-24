import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { ladeEinstellungen } from '../daten/einstellungen'
import { erinnereSpaeter, sollErinnern } from '../daten/sicherung'
import { Bald } from './Bald'

export function StartSeite() {
  const e = useLiveQuery(() => ladeEinstellungen())
  return (
    <>
      <Bald titel="Heute" text="Hier siehst du bald zuerst, was heute und morgen wegmuss, und passende Rezepte dazu." />
      {e && sollErinnern(e) && (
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
