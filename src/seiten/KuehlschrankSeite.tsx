import { useState } from 'react'

export function KuehlschrankSeite() {
  const [reiter, setReiter] = useState<'kuehlschrank' | 'vorrat'>('kuehlschrank')

  return (
    <>
      <h1>{reiter === 'kuehlschrank' ? 'Kühlschrank' : 'Vorrat'}</h1>
      <div className="reiter" role="group" aria-label="Ansicht wählen">
        <button type="button" aria-pressed={reiter === 'kuehlschrank'} onClick={() => setReiter('kuehlschrank')}>
          Kühlschrank
        </button>
        <button type="button" aria-pressed={reiter === 'vorrat'} onClick={() => setReiter('vorrat')}>
          Vorrat
        </button>
      </div>
      <p className="bald">
        {reiter === 'kuehlschrank'
          ? 'Hier trägst du bald per Sprache oder Tippen ein, was im Kühlschrank liegt und bis wann es gut ist.'
          : 'Hier stehen bald Müsli, Brot, Aufstriche und alles andere, was ohne Rezept im Haus sein soll.'}
      </p>
    </>
  )
}
