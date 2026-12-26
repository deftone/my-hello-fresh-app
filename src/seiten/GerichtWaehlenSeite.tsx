import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { RezeptBild } from '../komponenten/RezeptBild'
import { db } from '../daten/db'
import { ladeEinstellungen } from '../daten/einstellungen'
import { formatiereTag, heute, istTag, montagVon, tageAb } from '../daten/kalender'
import { FUER_TEXT, FUER_WEN, aendereGericht, naechstesFuer, planeGericht, type FuerWen } from '../daten/plan'
import { ERNAEHRUNGEN, type Ernaehrung, type Rezept } from '../daten/rezept'
import { filtereRezepte } from '../daten/rezepte'
import { bewerteRezepte, nutztText } from '../daten/vorschlag'

/** Große Bildkarten, damit auch die Kinder mit einem Tipp auswählen können. */
export function GerichtWaehlenSeite() {
  const { tag } = useParams()
  const [parameter] = useSearchParams()
  const statt = parameter.get('statt')
  const navigiere = useNavigate()
  const ort = useLocation()
  const aktuell = heute()
  const daten = useLiveQuery(async () => {
    if (!istTag(tag)) return undefined
    const [rezepte, woche, gerichte, einstellungen, kuehlschrank, vorlieben, zuordnungen] = await Promise.all([
      db.rezepte.toArray(), db.gerichte.where('tag').anyOf(tageAb(montagVon(tag), 7)).toArray(),
      db.gerichte.where('tag').aboveOrEqual(aktuell).toArray(), ladeEinstellungen(), db.kuehlschrank.toArray(), db.vorlieben.toArray(),
      db.zuordnungen.toArray(),
    ])
    return { rezepte, woche, planung: { heute: aktuell, gerichte, rezepte, einstellungen, kuehlschrank, vorlieben, zuordnungen } }
  }, [tag, aktuell])
  const [suche, setSuche] = useState('')
  const [ernaehrung, setErnaehrung] = useState<Ernaehrung>()
  const [fuerWahl, setFuerWahl] = useState<FuerWen>()
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState(false)

  if (!istTag(tag)) return <Navigate to="/woche" replace />
  if (!daten) return null
  const zielTag = tag
  const ersetzt = daten.woche.find((g) => g.id === statt)
  const fuer = ersetzt?.fuer ?? fuerWahl ?? naechstesFuer(daten.woche.filter((g) => g.tag === tag))
  const treffer = filtereRezepte(daten.rezepte, { suche, ernaehrung, tags: [] })
  // Für vergangene Tage gibt es nichts mehr zu verbrauchen.
  const passend = tag < aktuell ? [] : bewerteRezepte(daten.planung, tag, fuer, ersetzt?.id)
    .filter((b) => b.punkte > 0 && treffer.includes(b.rezept))

  async function waehle(rezeptId: string) {
    // Kinder tippen gern doppelt. Es soll trotzdem nur ein Gericht entstehen.
    if (laeuft) return
    setLaeuft(true)
    try {
      await (statt ? aendereGericht(statt, { rezeptId }) : planeGericht(zielTag, rezeptId, fuer))
      // Direkt aufgerufen gibt es keine Seite, zu der man zurückgehen könnte.
      if (ort.key === 'default') navigiere(`/woche?ab=${zielTag}`, { replace: true })
      else navigiere(-1)
    } catch {
      setFehler(true)
      setLaeuft(false)
    }
  }

  const schonAm = (rezeptId: string) =>
    [...new Set(daten.woche.filter((g) => g.rezeptId === rezeptId).map((g) => g.tag))].sort()
      .map((t) => formatiereTag(t, { weekday: 'long' })).join(' und ')

  const karte = (r: Rezept, grund?: string) => {
    const schon = schonAm(r.id)
    return (
      <li key={r.id}>
        <button type="button" disabled={laeuft} onClick={() => void waehle(r.id)}>
          <RezeptBild rezeptId={r.id} titel={r.titel} />
          <strong>{r.titel}</strong>
          {grund && <span className="grund">{grund}</span>}
          <span>{r.ernaehrung}{r.dauerMinuten ? `, ${r.dauerMinuten} Min.` : ''}</span>
          {schon && <span>Schon geplant am {schon}</span>}
        </button>
      </li>
    )
  }

  return (
    <>
      <h1>Was gibt es am {formatiereTag(tag, { weekday: 'long' })}?</h1>
      {!statt && (
        <div className="chips" role="group" aria-label="Für wen">
          {FUER_WEN.map((f) => (
            <button key={f} type="button" aria-pressed={f === fuer} onClick={() => setFuerWahl(f)}>{FUER_TEXT[f]}</button>
          ))}
        </div>
      )}
      <input
        type="search" className="suche" aria-label="Rezepte und Zutaten suchen" placeholder="Gericht oder Zutat suchen"
        value={suche} onChange={(e) => setSuche(e.target.value)}
      />
      <div className="chips" role="group" aria-label="Nach Ernährung filtern">
        {ERNAEHRUNGEN.map((e) => (
          <button key={e} type="button" aria-pressed={e === ernaehrung} onClick={() => setErnaehrung(e === ernaehrung ? undefined : e)}>{e}</button>
        ))}
      </div>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}

      {treffer.length === 0 && (daten.rezepte.length > 0
        ? <p className="bald">Dazu passt kein Rezept. Ändere die Suche oder die Filter.</p>
        : <p className="bald">Noch keine Rezepte. <Link to="/rezepte/neu">Lege dein erstes an.</Link></p>)}
      {passend.length > 0 && (
        <>
          <h2>Passt zu deinem Kühlschrank</h2>
          <ul className="wahl">{passend.map((b) => karte(b.rezept, nutztText(b.treffer, aktuell)))}</ul>
          <h2>Alle Rezepte</h2>
        </>
      )}
      <ul className="wahl">{treffer.map((r) => karte(r))}</ul>
    </>
  )
}
