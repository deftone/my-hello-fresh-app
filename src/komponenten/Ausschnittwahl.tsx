import { useRef, type PointerEvent } from 'react'
import { gezoomt, MAX_ZOOM, verschoben, type Ausschnitt } from '../daten/ausschnitt'
import { Bild } from './RezeptBild'

interface Props {
  bild: Blob
  wert: Ausschnitt
  onAendern: (neu: Ausschnitt) => void
}

interface Punkt { x: number; y: number }

/** Foto im Rahmen verschieben (ein Finger) und vergrößern (zwei Finger oder Schieberegler). */
export function Ausschnittwahl({ bild, wert, onAendern }: Props) {
  const flaeche = useRef<HTMLDivElement>(null)
  const finger = useRef(new Map<number, Punkt>())
  // Mehrere Bewegungen können vor dem nächsten Zeichnen kommen, jede baut auf der vorigen auf.
  const aktuell = useRef(wert)
  aktuell.current = wert

  function aendere(neu: Ausschnitt) {
    aktuell.current = neu
    onAendern(neu)
  }

  /** undefined, solange das Foto noch lädt. */
  function masse() {
    const rahmen = flaeche.current?.querySelector('.bild')
    const img = rahmen?.querySelector('img')
    if (!rahmen || !img?.naturalWidth) return undefined
    const { left, top } = rahmen.getBoundingClientRect()
    return { ecke: { x: left, y: top }, rahmen: { breite: rahmen.clientWidth, hoehe: rahmen.clientHeight }, bild: { breite: img.naturalWidth, hoehe: img.naturalHeight } }
  }

  /** Mitte aller Finger und bei zweien ihr Abstand. */
  function griff() {
    const [a, b = a] = [...finger.current.values()] as [Punkt, Punkt?]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, abstand: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  function beginne(e: PointerEvent<HTMLDivElement>) {
    if (finger.current.size >= 2 || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    finger.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  function bewege(e: PointerEvent) {
    const m = finger.current.has(e.pointerId) && masse()
    if (!m) return
    const vorher = griff()
    finger.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const jetzt = griff()
    let neu = verschoben(aktuell.current, jetzt.x - vorher.x, jetzt.y - vorher.y, m.rahmen, m.bild)
    if (finger.current.size === 2 && vorher.abstand > 0) {
      neu = gezoomt(neu, neu.zoom * jetzt.abstand / vorher.abstand, { x: jetzt.x - m.ecke.x, y: jetzt.y - m.ecke.y }, m.rahmen, m.bild)
    }
    aendere(neu)
  }

  const lasseLos = (e: PointerEvent) => { finger.current.delete(e.pointerId) }

  function stelleGroesse(zoom: number) {
    const m = masse()
    if (m) aendere(gezoomt(aktuell.current, zoom, { x: m.rahmen.breite / 2, y: m.rahmen.hoehe / 2 }, m.rahmen, m.bild))
  }

  return (
    <>
      <div ref={flaeche} className="ausschnittflaeche" onPointerDown={beginne} onPointerMove={bewege} onPointerUp={lasseLos} onPointerCancel={lasseLos} onContextMenu={(e) => e.preventDefault()}>
        <Bild bild={bild} titel="" ausschnitt={wert} />
      </div>
      {/* form="" löst den Regler vom Rezeptformular, sonst würde Enter das ganze Rezept speichern. */}
      <label className="groesse">Größe
        <input type="range" form="" min={1} max={MAX_ZOOM} step={0.01} value={wert.zoom} onChange={(e) => stelleGroesse(Number(e.target.value))} />
      </label>
      <p className="klein">Schiebe das Foto mit dem Finger zurecht. Mit zwei Fingern wird es größer.</p>
    </>
  )
}
