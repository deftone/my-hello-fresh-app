import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Textfeld } from '../komponenten/Textfeld'
import { db } from '../daten/db'
import { alsText, berechneEinkaufsliste, einkaufsmenge, ergaenzeEintrag, hakeAb, listentitel, loescheErledigte, type Posten } from '../daten/einkauf'
import { heute, montagVon, plusTage, wochenName, type Tag } from '../daten/kalender'
import { BEREICHE, type Bereich } from '../daten/rezept'
import { ladeZettelstand } from '../daten/zettel'

async function ladeListe(aktuell: Tag) {
  const dieser = montagVon(aktuell)
  const [zettel, vorlieben, vorrat, eintraege, zuordnungen, ...wochen] = await Promise.all([
    db.zettel.toArray(), db.vorlieben.toArray(), db.vorrat.toArray(), db.eintraege.toArray(), db.zuordnungen.toArray(),
    ...[dieser, plusTage(dieser, 7)].map(async (montag) => ({ montag, ...await ladeZettelstand(montag, aktuell) })),
  ])
  return { wochen, ...berechneEinkaufsliste({ zettel, vorlieben, vorrat, eintraege, zuordnungen }) }
}

export function EinkaufSeite() {
  const aktuell = heute()
  const liste = useLiveQuery(() => ladeListe(aktuell), [aktuell])
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState(false)

  if (!liste) return null
  const { wochen, offen, erledigt, vorhanden } = liste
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
      <h1>Einkaufszettel</h1>
      {wochen.filter((w) => w.stand === 'veraltet' || (w.stand === 'fehlt' && w.geplant > 0)).map((w) => (
        <p key={w.montag}>
          {wochenName(w.montag, aktuell)}: {w.stand === 'fehlt' ? 'noch nicht auf dem Einkaufszettel.' : 'Der Plan hat sich geändert.'}{' '}
          <Link to={`/woche?ab=${w.montag}`}>Zum Wochenplan</Link>
        </p>
      ))}
      {offen.length > 0 ? (
        <>
          <div className="knopfzeile">
            <button type="button" onClick={() => void teile()}>Teilen</button>
            <button type="button" className="zweit" onClick={() => speichere(hakeAb(offen, true))}>Alles abhaken</button>
          </div>
          <p className="klein">Hake vorher ab, was du noch zu Hause hast. Geteilt wird nur, was offen ist.</p>
        </>
      ) : <p>{erledigt.length > 0 ? 'Alles erledigt.' : 'Hier ist gerade nichts offen.'}</p>}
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

      {vorhanden.length > 0 && (
        <details className="erledigt">
          <summary>Schon zu Hause ({vorhanden.length})</summary>
          {vorhanden.map((p) => (
            <p key={p.schluessel} className="zeile"><span>{[p.name, einkaufsmenge(p)].filter(Boolean).join(', ')}<Zuhause posten={p} /></span></p>
          ))}
        </details>
      )}

      <NeuerEintrag />
      <h2>Vorratsregal</h2>
      <p>Gehen Haferflocken, Nudeln oder Öl zur Neige? <Link to="/kuehlschrank?ansicht=vorrat">Im Vorratsregal auf „Auffüllen“ tippen</Link></p>

      {erledigt.length > 0 && (
        <details className="erledigt">
          <summary>Erledigt ({erledigt.length})</summary>
          {erledigt.map((p) => <Zeile key={p.schluessel} posten={p} erledigt onWechsel={(an) => speichere(hakeAb([p], an))} />)}
          <button type="button" className="zweit" onClick={() => speichere(loescheErledigte(erledigt))}>Erledigte Einträge löschen</button>
          <p className="klein">Rezepte, Wochenplan und Vorratsregal bleiben.</p>
        </details>
      )}
      <p className="unten"><Link to="/einkauf/vorlieben">Vorlieben festlegen, z. B. immer Vollkornnudeln</Link></p>
      <p><Link to="/einkauf/gleichwertig">Gleichwertige Zutaten festlegen, z. B. Möhren und Karotten</Link></p>
    </>
  )
}

function Zeile({ posten, erledigt, onWechsel }: { posten: Posten; erledigt: boolean; onWechsel: (erledigt: boolean) => void }) {
  const menge = einkaufsmenge(posten)
  return (
    <label className="auswahl">
      <input type="checkbox" checked={erledigt} onChange={(e) => onWechsel(e.target.checked)} />
      <span><strong>{posten.name}</strong>{menge && `, ${menge}`}{posten.nochDa && !erledigt && <em> noch da?</em>}<small>{posten.wofuer.join(', ')}</small>{!erledigt && <Zuhause posten={posten} />}</span>
    </label>
  )
}

/** Erklärt, warum etwas unter anderem Namen als vorhanden gilt, und erinnert ans Auftauen. */
function Zuhause({ posten }: { posten: Posten }) {
  return posten.zuhause.length > 0 && <small>Du hast: {posten.zuhause.join(', ')}</small>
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
