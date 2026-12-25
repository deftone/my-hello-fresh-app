import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { Textfeld } from '../komponenten/Textfeld'
import { Wochenkopf } from '../komponenten/Wochenkopf'
import { db } from '../daten/db'
import { alsText, berechneEinkaufsliste, einkaufsmenge, ergaenzeEintrag, hakeAb, listentitel, raeumeAuf, type Posten } from '../daten/einkauf'
import { ladeEinstellungen } from '../daten/einstellungen'
import { heute, istTag, montagVon, plusTage, tageAb, type Tag } from '../daten/kalender'
import { BEREICHE, type Bereich } from '../daten/rezept'

/** Ohne Auswahl zählt die erste Woche, in der ab heute noch etwas geplant ist. */
async function ladeListe(gewaehlt: Tag | undefined, aktuell: Tag) {
  const dieser = montagVon(aktuell)
  // Vergangene Tage sind schon gekocht und brauchen keinen Einkauf mehr.
  const gerichteAb = (montag: Tag) =>
    db.gerichte.where('tag').anyOf(tageAb(montag, 7).filter((t) => t >= aktuell)).toArray()
  let montag = gewaehlt ?? dieser
  let gerichte = await gerichteAb(montag)
  if (!gewaehlt && gerichte.length === 0) {
    const naechste = await gerichteAb(plusTage(dieser, 7))
    if (naechste.length > 0) {
      montag = plusTage(dieser, 7)
      gerichte = naechste
    }
  }
  const [rezepte, einstellungen, erledigt, vorlieben, vorrat, eintraege] = await Promise.all([
    db.rezepte.toArray(), ladeEinstellungen(), db.erledigteZutaten.toArray(), db.vorlieben.toArray(),
    db.vorrat.toArray(), db.eintraege.toArray(),
  ])
  return {
    montag, geplant: gerichte.length,
    ...berechneEinkaufsliste({ gerichte, rezepte, einstellungen, erledigt, vorlieben, vorrat, eintraege }),
  }
}

export function EinkaufSeite() {
  const [parameter, setParameter] = useSearchParams()
  const aktuell = heute()
  const dieser = montagVon(aktuell)
  const ab = parameter.get('ab')
  const gewaehlt = istTag(ab) && montagVon(ab) >= dieser ? montagVon(ab) : undefined
  const liste = useLiveQuery(() => ladeListe(gewaehlt, aktuell), [gewaehlt, aktuell])
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState(false)

  if (!liste) return null
  const { offen, erledigt } = liste
  const speichere = (arbeit: Promise<void>) => void arbeit.then(() => setFehler(false), () => setFehler(true))

  async function teile() {
    const text = alsText(offen)
    setMeldung('')
    try {
      // Am Rechner gibt es das Teilen-Menü nicht überall.
      if (typeof navigator.share === 'function') await navigator.share({ title: listentitel(heute()), text })
      else {
        await navigator.clipboard.writeText(text)
        setMeldung('Die Liste ist kopiert. Du kannst sie jetzt überall einfügen.')
      }
    } catch (e) {
      // Wer das Teilen-Menü wieder schließt, hat keinen Fehler gemacht.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setMeldung('Das Teilen hat nicht geklappt. Bitte versuche es noch einmal.')
    }
  }

  return (
    <>
      <Wochenkopf montag={liste.montag} heute={aktuell} fruehester={dieser} onWechsel={(m) => setParameter({ ab: m }, { replace: true })} />
      {liste.geplant === 0 && (
        <p>Für diese Woche ist ab heute nichts geplant. <Link to={`/woche?ab=${liste.montag}`}>Zum Wochenplan</Link></p>
      )}
      {offen.length > 0 ? (
        <>
          <div className="knopfzeile">
            <button type="button" onClick={() => void teile()}>Teilen</button>
            <button type="button" className="zweit" onClick={() => speichere(hakeAb(offen, true))}>Alles abhaken</button>
          </div>
          <p className="klein">Hake vorher ab, was du noch zu Hause hast. Geteilt wird nur, was offen ist.</p>
        </>
      ) : erledigt.length > 0 && <p>Alles erledigt. Das Abgehakte steht unten unter „Erledigt“, deine Rezepte und der Wochenplan bleiben unverändert.</p>}
      {meldung && <p role="status">{meldung}</p>}
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}

      {BEREICHE.map((b) => {
        const posten = offen.filter((p) => p.bereich === b)
        return posten.length > 0 && (
          <section key={b}>
            <h2>{b}</h2>
            {posten.map((p) => <Zeile key={p.schluessel} posten={p} erledigt={false} onWechsel={(an) => speichere(hakeAb([p], an))} />)}
          </section>
        )
      })}

      <NeuerEintrag />
      <h2>Vorrat</h2>
      <p>Geht Müsli, Brot oder Milch zur Neige? <Link to="/kuehlschrank?ansicht=vorrat">Im Vorrat als fast leer markieren</Link></p>

      {erledigt.length > 0 && (
        <details className="erledigt">
          <summary>Erledigt ({erledigt.length})</summary>
          {erledigt.map((p) => <Zeile key={p.schluessel} posten={p} erledigt onWechsel={(an) => speichere(hakeAb([p], an))} />)}
          {erledigt.some((p) => p.quellen.some((q) => q.art !== 'gericht')) && (
            <>
              <button type="button" className="zweit" onClick={() => speichere(raeumeAuf().then(() => setMeldung('Aufgeräumt. Hier stehen nur noch Zutaten aus dem Wochenplan.')))}>
                Eigene Einträge und Vorrat ausblenden
              </button>
              <p className="klein">Nimmt nur diese abgehakten Artikel von der Liste. Rezepte, Wochenplan und Vorratsliste bleiben.</p>
            </>
          )}
        </details>
      )}
      <p className="unten"><Link to="/einkauf/vorlieben">Vorlieben festlegen, z. B. immer Vollkornnudeln</Link></p>
    </>
  )
}

function Zeile({ posten, erledigt, onWechsel }: { posten: Posten; erledigt: boolean; onWechsel: (erledigt: boolean) => void }) {
  const menge = einkaufsmenge(posten)
  return (
    <label className="auswahl">
      <input type="checkbox" checked={erledigt} onChange={(e) => onWechsel(e.target.checked)} />
      <span><strong>{posten.name}</strong>{menge && `, ${menge}`}<small>{posten.wofuer.join(', ')}</small></span>
    </label>
  )
}

function NeuerEintrag() {
  const [name, setName] = useState('')
  const [bereich, setBereich] = useState<Bereich | ''>('')
  const [fehler, setFehler] = useState(false)

  async function ergaenze(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await ergaenzeEintrag(name, bereich || undefined)
      setName('')
      setBereich('')
      setFehler(false)
    } catch {
      setFehler(true)
    }
  }

  return (
    <form onSubmit={(e) => void ergaenze(e)}>
      <h2>Eigener Eintrag</h2>
      <Textfeld name="Was fehlt noch?" kompakt wert={name} onAendern={setName} />
      <div className="stapel">
        <select aria-label="Bereich" value={bereich} onChange={(e) => setBereich(e.target.value as Bereich | '')}>
          <option value="">Bereich automatisch</option>
          {BEREICHE.map((b) => <option key={b}>{b}</option>)}
        </select>
        <button type="submit" className="zweit" disabled={!name.trim()}>Hinzufügen</button>
      </div>
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
    </form>
  )
}
