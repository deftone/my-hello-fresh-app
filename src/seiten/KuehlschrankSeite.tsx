import { useSearchParams } from 'react-router'
import { VorratBereich } from '../komponenten/VorratBereich'

export function KuehlschrankSeite() {
  const [parameter, setParameter] = useSearchParams()
  const reiter = parameter.get('ansicht') === 'vorrat' ? 'vorrat' : 'kuehlschrank'
  const setReiter = (ansicht: string) => setParameter({ ansicht }, { replace: true })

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
      {reiter === 'vorrat' ? <VorratBereich /> : (
        <p className="bald">Hier trägst du bald per Sprache oder Tippen ein, was im Kühlschrank liegt und bis wann es gut ist.</p>
      )}
    </>
  )
}
