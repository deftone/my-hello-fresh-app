import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Dialog } from '../komponenten/Dialog'
import { Portionen } from '../komponenten/Portionen'
import { RezeptBild } from '../komponenten/RezeptBild'
import { Wochenkopf } from '../komponenten/Wochenkopf'
import { ZettelBereich } from '../komponenten/ZettelBereich'
import { db, type Einstellungen } from '../daten/db'
import { MAX_PRO_GERICHT, SCHRITT, ladeEinstellungen } from '../daten/einstellungen'
import { formatiereTag, heute, istTag, montagVon, tageAb, type Tag } from '../daten/kalender'
import {
  FUER_TEXT, FUER_WEN, abweichung, aendereGericht, aenderePortionen, artDerVerschiebung, portionenVon, setzeFrei, streicheGericht, varianteVon, verschiebeGericht,
  type Gericht,
} from '../daten/plan'
import type { Rezept } from '../daten/rezept'

type GerichtMitTitel = Gericht & { titel: string; rezept?: Rezept }

const langerTag = (tag: Tag) => formatiereTag(tag, { weekday: 'long', day: 'numeric', month: 'long' })

/** Lädt die gezeigte und die folgende Woche, denn dorthin lässt sich verschieben. */
async function ladePlan(montag: Tag) {
  const tage = tageAb(montag, 14)
  const [gerichte, freieTage, rezepte, einstellungen] = await Promise.all([
    db.gerichte.where('tag').anyOf(tage).toArray(),
    db.freieTage.where('tag').anyOf(tage).toArray(),
    db.rezepte.toArray(),
    ladeEinstellungen(),
  ])
  const nachId = new Map(rezepte.map((r) => [r.id, r]))
  return {
    einstellungen,
    gerichte: gerichte
      .map((g): GerichtMitTitel => {
        const rezept = nachId.get(g.rezeptId)
        return { ...g, rezept, titel: rezept?.titel ?? 'Unbekanntes Rezept' }
      })
      .sort((a, b) => FUER_WEN.indexOf(a.fuer) - FUER_WEN.indexOf(b.fuer) || a.titel.localeCompare(b.titel, 'de')),
    frei: new Set(freieTage.map((f) => f.tag)),
  }
}

export function WocheSeite() {
  // Die Woche steht in der Adresse, damit man nach dem Auswählen wieder dort landet.
  const [parameter, setParameter] = useSearchParams()
  const ab = parameter.get('ab')
  const aktuell = heute()
  const montag = montagVon(istTag(ab) ? ab : aktuell)
  const plan = useLiveQuery(() => ladePlan(montag), [montag])
  const [gewaehlt, setGewaehlt] = useState<string>()
  const [fehler, setFehler] = useState(false)

  const speichere = (arbeit: Promise<void>) => void arbeit.then(() => setFehler(false), () => setFehler(true))
  const gericht = plan?.gerichte.find((g) => g.id === gewaehlt)

  return (
    <>
      <Wochenkopf montag={montag} heute={aktuell} onWechsel={(m) => setParameter({ ab: m }, { replace: true })} />
      {fehler && <p role="alert">Das konnte nicht gespeichert werden. Bitte versuche es noch einmal.</p>}
      {montag >= montagVon(aktuell) && <ZettelBereich key={montag} woche={montag} heute={aktuell} />}

      {plan && (
        <ol className="tage">
          {tageAb(montag, 7).map((tag) => {
            const gerichte = plan.gerichte.filter((g) => g.tag === tag)
            const frei = plan.frei.has(tag)
            const wochentag = formatiereTag(tag, { weekday: 'long' })
            return (
              <li key={tag} className={tag < aktuell ? 'vorbei' : undefined}>
                <h2>
                  {wochentag} <span>{tag === aktuell ? 'heute' : formatiereTag(tag, { day: 'numeric', month: 'numeric' })}</span>
                </h2>
                {gerichte.map((g) => (
                  <button key={g.id} type="button" className="gericht" onClick={() => setGewaehlt(g.id)}>
                    <RezeptBild rezeptId={g.rezeptId} titel={g.titel} />
                    <span><strong>{g.titel}</strong>{g.fuer !== 'alle' && <small>{FUER_TEXT[g.fuer]}</small>}<Abweichung gericht={g} einstellungen={plan.einstellungen} /></span>
                  </button>
                ))}
                {frei ? (
                  <div className="frei">
                    <span>Kein Kochen</span>
                    <button type="button" className="zweit" aria-label={`${wochentag}: doch kochen`} onClick={() => speichere(setzeFrei(tag, false))}>Doch kochen</button>
                  </div>
                ) : gerichte.length > 0 ? (
                  <Link className="weiteres" to={`/woche/${tag}/waehlen`} aria-label={`${wochentag}: weiteres Gericht`}>Weiteres Gericht</Link>
                ) : (
                  <div className="knopfzeile">
                    <Link className="knopf" to={`/woche/${tag}/waehlen`} aria-label={`${wochentag}: Gericht wählen`}>Gericht wählen</Link>
                    <button type="button" className="zweit" aria-label={`${wochentag}: kein Kochen`} onClick={() => speichere(setzeFrei(tag, true))}>Kein Kochen</button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {plan && gericht && (
        <GerichtDialog
          key={gericht.id} gericht={gericht} gerichte={plan.gerichte} frei={plan.frei} tage={tageAb(montag, 14)}
          einstellungen={plan.einstellungen}
          speichere={speichere} onSchliessen={() => setGewaehlt(undefined)}
        />
      )}
    </>
  )
}

function Abweichung({ gericht, einstellungen }: { gericht: Gericht; einstellungen: Einstellungen }) {
  const text = abweichung(gericht, einstellungen)
  return text && <small>{text}</small>
}

function GerichtDialog({ gericht, gerichte, frei, tage, einstellungen, speichere, onSchliessen }: {
  gericht: GerichtMitTitel
  gerichte: GerichtMitTitel[]
  frei: Set<Tag>
  tage: Tag[]
  einstellungen: Einstellungen
  speichere: (arbeit: Promise<void>) => void
  onSchliessen: () => void
}) {
  const navigiere = useNavigate()
  const [verschieben, setVerschieben] = useState(false)

  function erledige(arbeit: Promise<void>) {
    speichere(arbeit)
    onSchliessen()
  }

  function wirkung(tag: Tag): string {
    const amZiel = gerichte.filter((g) => g.tag === tag)
    if (amZiel.length === 0) return frei.has(tag) ? 'Kein Kochen' : 'Noch frei'
    const titel = amZiel.map((g) => g.titel).join(' und ')
    return artDerVerschiebung(gericht, amZiel) === 'tauschen' ? `Tauscht mit ${titel}` : `Kommt zu ${titel} dazu`
  }

  if (verschieben) {
    return (
      <Dialog titel="Auf welchen Tag?" onSchliessen={onSchliessen}>
        <div className="stapel">
          {tage.filter((t) => t !== gericht.tag).map((t) => (
            <button key={t} type="button" className="zweit ziel" onClick={() => erledige(verschiebeGericht(gericht.id, t))}>
              {langerTag(t)}<small>{wirkung(t)}</small>
            </button>
          ))}
          <button type="button" className="zweit" onClick={onSchliessen}>Abbrechen</button>
        </div>
      </Dialog>
    )
  }

  const { rezept } = gericht
  const { erwachsene, kinder } = portionenVon(gericht, einstellungen)
  const variante = rezept && varianteVon(gericht, rezept)
  const varianteNr = rezept && variante ? rezept.varianten.indexOf(variante) : -1

  return (
    <Dialog titel={gericht.titel} onSchliessen={onSchliessen}>
      <p className="klein">{langerTag(gericht.tag)}</p>
      <div className="chips" role="group" aria-label="Für wen">
        {FUER_WEN.map((f) => (
          <button key={f} type="button" aria-pressed={f === gericht.fuer} onClick={() => speichere(aendereGericht(gericht.id, { fuer: f }))}>
            {FUER_TEXT[f]}
          </button>
        ))}
      </div>
      {rezept && rezept.varianten.length > 0 && gericht.fuer !== 'ich' && (
        <div className="chips" role="group" aria-label="Variante für die Kinder">
          {rezept.varianten.map((v, i) => (
            <button key={i} type="button" aria-pressed={i === varianteNr} onClick={() => speichere(aendereGericht(gericht.id, { variante: v.name }))}>
              Mit Variante „{v.name}“
            </button>
          ))}
          <button type="button" aria-pressed={!variante} onClick={() => speichere(aendereGericht(gericht.id, { variante: '' }))}>Alle essen gleich</button>
        </div>
      )}
      <h3>Portionen für dieses Gericht</h3>
      {gericht.fuer !== 'kinder' && (
        <Portionen
          name="Erwachsene" wert={erwachsene} schritt={2 * SCHRITT} min={SCHRITT} max={MAX_PRO_GERICHT}
          aendere={(um) => speichere(aenderePortionen(gericht.id, 'erwachsene', um))}
        />
      )}
      {gericht.fuer !== 'ich' && (
        <Portionen
          name="Kinder zusammen" wert={kinder} min={SCHRITT} max={MAX_PRO_GERICHT}
          aendere={(um) => speichere(aenderePortionen(gericht.id, 'kinder', um))}
        />
      )}
      {abweichung(gericht, einstellungen) && (
        <div className="knopfzeile abstand">
          <button type="button" className="zweit" onClick={() => speichere(aendereGericht(gericht.id, { portionen: undefined }))}>Zurück zum Standard</button>
        </div>
      )}
      <div className="stapel abstand">
        <button type="button" onClick={() => navigiere(`/rezepte/${gericht.rezeptId}?fuer=${gericht.fuer}&variante=${varianteNr}&gericht=${gericht.id}`)}>Rezept ansehen</button>
        <button type="button" className="zweit" onClick={() => navigiere(`/woche/${gericht.tag}/waehlen?statt=${gericht.id}`)}>Anderes Gericht wählen</button>
        <button type="button" className="zweit" onClick={() => setVerschieben(true)}>Verschieben</button>
        <button type="button" className="zweit" onClick={() => erledige(streicheGericht(gericht.id))}>Streichen</button>
        <button type="button" className="zweit" onClick={onSchliessen}>Schließen</button>
      </div>
    </Dialog>
  )
}
