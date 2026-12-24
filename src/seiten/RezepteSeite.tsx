import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { RezeptBild } from '../komponenten/RezeptBild'
import { db } from '../daten/db'
import { ERNAEHRUNGEN, type Ernaehrung } from '../daten/rezept'
import { alleTags, filtereRezepte } from '../daten/rezepte'

export function RezepteSeite() {
  const rezepte = useLiveQuery(() => db.rezepte.toArray())
  // Der Filter steht in der Adresse. So bleibt er erhalten, wenn man aus einem Rezept zurückkommt.
  const [parameter, setParameter] = useSearchParams()
  const suche = parameter.get('suche') ?? ''
  const ernaehrung = ERNAEHRUNGEN.find((e) => e === parameter.get('art'))
  const tags = parameter.getAll('tag')

  function filtere(neu: { suche?: string; art?: Ernaehrung | ''; tags?: string[] }) {
    const p = new URLSearchParams()
    const s = neu.suche ?? suche
    const a = neu.art ?? ernaehrung
    if (s) p.set('suche', s)
    if (a) p.set('art', a)
    for (const t of neu.tags ?? tags) p.append('tag', t)
    setParameter(p, { replace: true })
  }

  const treffer = rezepte && filtereRezepte(rezepte, { suche, ernaehrung, tags })
  // Gewählte Tags bleiben sichtbar, auch wenn kein Rezept sie mehr hat.
  const tagAuswahl = [...new Set([...alleTags(rezepte ?? []), ...tags])]

  return (
    <>
      <h1>Rezepte</h1>
      <div className="knopfzeile">
        <Link to="/rezepte/neu" className="knopf">Neues Rezept</Link>
        <Link to="/rezepte/import" className="knopf zweit">Importieren</Link>
      </div>

      <input
        type="search" className="suche" aria-label="Rezepte und Zutaten suchen" placeholder="Gericht oder Zutat suchen"
        value={suche} onChange={(e) => filtere({ suche: e.target.value })}
      />
      <div className="chips" role="group" aria-label="Nach Ernährung filtern">
        {ERNAEHRUNGEN.map((e) => (
          <button key={e} type="button" aria-pressed={e === ernaehrung} onClick={() => filtere({ art: e === ernaehrung ? '' : e })}>
            {e}
          </button>
        ))}
      </div>
      {tagAuswahl.length > 0 && (
        <div className="chips wischen" role="group" aria-label="Nach Tags filtern">
          {tagAuswahl.map((t) => (
            <button
              key={t} type="button" aria-pressed={tags.includes(t)}
              onClick={() => filtere({ tags: tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t] })}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {treffer?.length === 0 && (
        <p className="bald">
          {rezepte?.length ? 'Dazu passt kein Rezept. Ändere die Suche oder die Filter.' : 'Noch keine Rezepte. Lege dein erstes an.'}
        </p>
      )}
      <ul className="karten">
        {treffer?.map((r) => (
          <li key={r.id}>
            <Link to={`/rezepte/${r.id}`}>
              <RezeptBild rezeptId={r.id} titel={r.titel} />
              <strong>{r.titel}</strong>
              <span>{r.ernaehrung}{r.dauerMinuten ? `, ${r.dauerMinuten} Min.` : ''}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
