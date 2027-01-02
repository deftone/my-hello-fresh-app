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
  FUER_TEXT, FUER_WEN, abweichung, aendereGericht, aenderePortionen, portionenVon, setzeFrei, stoesstZusammen, streicheGericht, tauscheTage, varianteVon, verschiebeGerichte, verschiebeZiele,
  type Gericht,
} from '../daten/plan'
import type { Rezept } from '../daten/rezept'

type GerichtMitTitel = Gericht & { titel: string; rezept?: Rezept }

const langerTag = (tag: Tag) => formatiereTag(tag, { weekday: 'long', day: 'numeric', month: 'long' })

/** Lädt die gezeigte Woche und alle Tage, auf die sich verschieben lässt. */
async function ladePlan(montag: Tag, ziele: Tag[]) {
  const tage = [...new Set([...tageAb(montag, 7), ...ziele])]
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
  const ziele = verschiebeZiele(montag, aktuell)
  const plan = useLiveQuery(() => ladePlan(montag, ziele), [montag, aktuell])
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
          key={gericht.id} gericht={gericht} gerichte={plan.gerichte} frei={plan.frei} ziele={ziele}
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

function GerichtDialog({ gericht, gerichte, frei, ziele, einstellungen, speichere, onSchliessen }: {
  gericht: GerichtMitTitel
  gerichte: GerichtMitTitel[]
  frei: Set<Tag>
  ziele: Tag[]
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

  if (verschieben) {
    return <VerschiebeDialog gericht={gericht} gerichte={gerichte} frei={frei} ziele={ziele} erledige={erledige} onSchliessen={onSchliessen} />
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
        <button type="button" onClick={() => navigiere(`/rezepte/${gericht.rezeptId}?variante=${varianteNr}&gericht=${gericht.id}`)}>Rezept ansehen</button>
        <button type="button" className="zweit" onClick={() => navigiere(`/woche/${gericht.tag}/waehlen?statt=${gericht.id}`)}>Anderes Gericht wählen</button>
        <button type="button" className="zweit" onClick={() => setVerschieben(true)}>Verschieben</button>
        <button type="button" className="zweit" onClick={() => erledige(streicheGericht(gericht.id))}>Streichen</button>
        <button type="button" className="zweit" onClick={onSchliessen}>Schließen</button>
      </div>
    </Dialog>
  )
}

const titelVon = (gerichte: GerichtMitTitel[]) => gerichte.map((g) => g.titel).join(' und ')

/** Erst der Tag, dann bei einem belegten Tag die Frage: dazustellen oder tauschen? */
function VerschiebeDialog({ gericht, gerichte, frei, ziele, erledige, onSchliessen }: {
  gericht: GerichtMitTitel
  gerichte: GerichtMitTitel[]
  frei: Set<Tag>
  ziele: Tag[]
  erledige: (arbeit: Promise<void>) => void
  onSchliessen: () => void
}) {
  const [alle, setAlle] = useState(false)
  const [belegt, setBelegt] = useState<Tag>()
  const am = (tag: Tag) => gerichte.filter((g) => g.tag === tag)
  const amStart = am(gericht.tag)
  const gewaehlt = alle ? amStart : [gericht]
  const stelleDazu = (tag: Tag) => erledige(verschiebeGerichte(gewaehlt.map((g) => g.id), tag))

  function waehle(tag: Tag) {
    // Von einem vergangenen Tag aus käme beim Tauschen etwas in die Vergangenheit.
    if (gericht.tag >= heute() && stoesstZusammen(gewaehlt, am(tag))) setBelegt(tag)
    else stelleDazu(tag)
  }

  if (belegt) {
    return (
      <Dialog key="belegt" titel={`${langerTag(belegt)} ist schon belegt`} onSchliessen={onSchliessen}>
        <div className="stapel">
          <button type="button" className="zweit ziel" onClick={() => stelleDazu(belegt)}>
            Dazustellen<small>{titelVon(am(belegt))} bleibt, {titelVon(gewaehlt)} kommt dazu</small>
          </button>
          <button type="button" className="zweit ziel" onClick={() => erledige(tauscheTage(gericht.tag, belegt))}>
            Ganze Tage tauschen<small>{titelVon(am(belegt))} kommt auf {langerTag(gericht.tag)}</small>
          </button>
          <button type="button" className="zweit" onClick={() => setBelegt(undefined)}>Anderen Tag wählen</button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog key="tag" titel="Auf welchen Tag?" onSchliessen={onSchliessen}>
      {amStart.length > 1 && (
        <div className="chips" role="group" aria-label="Was verschieben">
          <button type="button" aria-pressed={!alle} onClick={() => setAlle(false)}>Nur dieses Gericht</button>
          <button type="button" aria-pressed={alle} onClick={() => setAlle(true)}>Alle {amStart.length} Gerichte</button>
        </div>
      )}
      <div className="stapel">
        {ziele.filter((t) => t !== gericht.tag).map((t) => (
          <button key={t} type="button" className="zweit ziel" onClick={() => waehle(t)}>
            {langerTag(t)}<small>{am(t).length > 0 ? `Geplant: ${titelVon(am(t))}` : frei.has(t) ? 'Kein Kochen' : 'Noch frei'}</small>
          </button>
        ))}
        <button type="button" className="zweit" onClick={onSchliessen}>Abbrechen</button>
      </div>
    </Dialog>
  )
}
