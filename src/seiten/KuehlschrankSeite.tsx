import { useSearchParams } from 'react-router'
import { KuehlschrankBereich } from '../komponenten/KuehlschrankBereich'
import { VorratBereich } from '../komponenten/VorratBereich'

const ANSICHTEN = { kuehlschrank: 'Kühlschrank', tk: 'TK-Schrank', vorrat: 'Vorratsregal' }
type Ansicht = keyof typeof ANSICHTEN

export function KuehlschrankSeite() {
  const [parameter, setParameter] = useSearchParams()
  const gewuenscht = parameter.get('ansicht')
  const reiter: Ansicht = gewuenscht === 'vorrat' || gewuenscht === 'tk' ? gewuenscht : 'kuehlschrank'
  const setReiter = (ansicht: Ansicht) => setParameter({ ansicht }, { replace: true })

  return (
    <>
      <h1>{ANSICHTEN[reiter]}</h1>
      <div className="reiter drei" role="group" aria-label="Ansicht wählen">
        {(Object.keys(ANSICHTEN) as Ansicht[]).map((a) => (
          <button key={a} type="button" aria-pressed={reiter === a} onClick={() => setReiter(a)}>{ANSICHTEN[a]}</button>
        ))}
      </div>
      {reiter === 'vorrat' ? <VorratBereich /> : <KuehlschrankBereich key={reiter} tk={reiter === 'tk'} />}
    </>
  )
}
