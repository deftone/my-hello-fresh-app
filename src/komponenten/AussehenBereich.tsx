import { useState } from 'react'
import { AUSSEHEN, ladeAussehen, waehleAussehen, type Aussehen } from '../daten/aussehen'

const NAMEN: Record<Aussehen, string> = { klassisch: 'Klassisch', konsole: 'Konsole' }

export function AussehenBereich() {
  const [aussehen, setAussehen] = useState(ladeAussehen)
  return (
    <>
      <h2>Aussehen</h2>
      <div className="reiter" role="group" aria-label="Aussehen">
        {AUSSEHEN.map((a) => (
          <button key={a} type="button" aria-pressed={a === aussehen} onClick={() => { waehleAussehen(a); setAussehen(a) }}>{NAMEN[a]}</button>
        ))}
      </div>
      <p className="klein">Gilt nur auf diesem Gerät.</p>
    </>
  )
}
