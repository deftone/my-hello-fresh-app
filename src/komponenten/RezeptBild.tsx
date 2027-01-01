import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { alsStil, MITTE, type Ausschnitt } from '../daten/ausschnitt'
import { db } from '../daten/db'

/** Macht aus gespeicherten Bilddaten eine Adresse für <img> und gibt sie danach wieder frei. */
function useBildadresse(bild: Blob | null | undefined): string | undefined {
  const [adresse, setAdresse] = useState<string>()
  useEffect(() => {
    if (!bild) return setAdresse(undefined)
    const neu = URL.createObjectURL(bild)
    setAdresse(neu)
    return () => URL.revokeObjectURL(neu)
  }, [bild])
  return adresse
}

/** Zeigt das gespeicherte Foto eines Rezepts oder den Platzhalter. */
export function RezeptBild({ rezeptId, titel }: { rezeptId: string; titel: string }) {
  const foto = useLiveQuery(async () => (await db.fotos.get(rezeptId)) ?? null, [rezeptId])
  return <Bild bild={foto === undefined ? undefined : (foto?.bild ?? null)} titel={titel} ausschnitt={foto?.ausschnitt} />
}

/** `undefined` heißt: wird noch geladen. `null` heißt: kein Foto. */
export function Bild({ bild, titel, ausschnitt = MITTE }: { bild: Blob | null | undefined; titel: string; ausschnitt?: Ausschnitt }) {
  const adresse = useBildadresse(bild)
  if (adresse) return <span className="bild foto"><img src={adresse} alt="" draggable={false} style={alsStil(ausschnitt)} /></span>
  return bild === null ? <Platzhalter titel={titel} /> : <div className="bild" />
}

// Grund, Geschirr, Hauptfarbe, Akzent
const FARBEN = [
  ['#f3c98b', '#fff8ec', '#c8553d', '#5d8a4a'],
  ['#a9c9a4', '#f7fbf2', '#e3a23c', '#2f6b4a'],
  ['#e9a48c', '#fff4ee', '#7c9a4b', '#f0c24f'],
  ['#9fc3cf', '#f3fafb', '#d9763f', '#4c7d4f'],
  ['#d9c1dc', '#fbf5fb', '#8c4a6b', '#e2ad46'],
] as const

/** Ein aus dem Titel abgeleiteter Teller, damit jedes Rezept immer gleich und doch eigen aussieht. */
function Platzhalter({ titel }: { titel: string }) {
  let zahl = 7
  for (const zeichen of titel) zahl = (zahl * 31 + zeichen.codePointAt(0)!) >>> 0
  const [grund, geschirr, haupt, akzent] = FARBEN[zahl % FARBEN.length]!
  const drehung = zahl % 360
  const stuecke = Array.from({ length: 7 }, (_, i) => {
    const winkel = ((drehung + i * 51) * Math.PI) / 180
    const abstand = 14 + ((zahl >>> i) % 3) * 9
    return { x: 80 + Math.cos(winkel) * abstand, y: 60 + Math.sin(winkel) * abstand, r: 5 + ((zahl >>> (i + 3)) % 3) * 2 }
  })
  return (
    <svg className="bild" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="160" height="120" fill={grund} />
      <circle cx="80" cy="63" r="49" fill="#000" opacity=".1" />
      <circle cx="80" cy="60" r="49" fill={geschirr} />
      <circle cx="80" cy="60" r="38" fill={haupt} />
      {stuecke.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={i % 2 ? akzent : geschirr} opacity={i % 2 ? 1 : 0.75} />
      ))}
      <path d="M0 0c9 0 14 6 14 14C5 14 0 9 0 0z" fill={akzent} stroke={geschirr} transform={`translate(80 60) rotate(${drehung})`} />
    </svg>
  )
}
