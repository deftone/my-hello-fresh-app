import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router'
import { Ausschnittwahl } from '../komponenten/Ausschnittwahl'
import { Dialog, Fehlerliste } from '../komponenten/Dialog'
import { Bild } from '../komponenten/RezeptBild'
import { Textfeld } from '../komponenten/Textfeld'
import { MITTE } from '../daten/ausschnitt'
import { db } from '../daten/db'
import {
  alsEntwurf, ausEntwurf, leereVariante, leereZutat, leererSchritt, type Entwurf, type VarianteEntwurf, type ZutatEntwurf,
} from '../daten/entwurf'
import { verkleinereFoto } from '../daten/foto'
import { BEREICHE, EINHEITEN, ERNAEHRUNGEN, type Fotowahl } from '../daten/rezept'
import { speichereRezept } from '../daten/rezepte'

interface Start { entwurf: Entwurf; foto: Fotowahl | null }

export function RezeptBearbeitenSeite() {
  const { id } = useParams()
  const [start, setStart] = useState<Start | 'fehlt'>()

  // Absichtlich nur einmal laden: Eine Aktualisierung von außen dürfte die Eingaben nicht überschreiben.
  useEffect(() => {
    let aktuell = true
    async function lade(): Promise<Start | 'fehlt'> {
      if (!id) return { entwurf: alsEntwurf(), foto: null }
      const [rezept, foto] = await Promise.all([db.rezepte.get(id), db.fotos.get(id)])
      return rezept ? { entwurf: alsEntwurf(rezept), foto: foto ? { bild: foto.bild, ausschnitt: foto.ausschnitt } : null } : 'fehlt'
    }
    lade().then((s) => { if (aktuell) setStart(s) }, () => { if (aktuell) setStart('fehlt') })
    return () => { aktuell = false }
  }, [id])

  if (!start) return null
  if (start === 'fehlt') {
    return (
      <>
        <h1>Rezept nicht gefunden</h1>
        <Link to="/rezepte" className="knopf">Zu den Rezepten</Link>
      </>
    )
  }
  return <Formular key={id ?? 'neu'} id={id} start={start} />
}

function Formular({ id, start }: { id?: string; start: Start }) {
  const navigiere = useNavigate()
  const ort = useLocation()
  const [entwurf, setEntwurf] = useState(start.entwurf)
  const [foto, setFoto] = useState(start.foto)
  /** Das Foto im Ausschnitt-Dialog. Erst „Übernehmen“ macht es zum Foto des Rezepts. */
  const [inArbeit, setInArbeit] = useState<Fotowahl>()
  const [fotoLaedt, setFotoLaedt] = useState(false)
  const [fehler, setFehler] = useState<string[]>([])
  const [speichert, setSpeichert] = useState(false)
  // Ein Ref statt State, weil die Sperre schon beim Navigieren direkt nach dem Speichern stimmen muss.
  const ungespeichert = useRef(false)
  const sperre = useBlocker(() => ungespeichert.current)

  useEffect(() => {
    const warne = (e: BeforeUnloadEvent) => { if (ungespeichert.current) e.preventDefault() }
    window.addEventListener('beforeunload', warne)
    return () => window.removeEventListener('beforeunload', warne)
  }, [])

  function aendere(teil: Partial<Entwurf>) {
    ungespeichert.current = true
    setEntwurf((alt) => ({ ...alt, ...teil }))
  }

  async function waehleFoto(e: ChangeEvent<HTMLInputElement>) {
    const datei = e.target.files?.[0]
    e.target.value = ''
    if (!datei) return
    setFotoLaedt(true)
    try {
      setInArbeit({ bild: await verkleinereFoto(datei) })
      setFehler([])
    } catch {
      setFehler(['Dieses Foto lässt sich nicht lesen. Bitte nimm ein anderes, am besten als JPEG oder PNG.'])
    } finally {
      setFotoLaedt(false)
    }
  }

  async function speichere() {
    const ergebnis = ausEntwurf(entwurf)
    setFehler(ergebnis.fehler)
    if (ergebnis.fehler.length > 0) return
    setSpeichert(true)
    try {
      const neueId = await speichereRezept(ergebnis.inhalt, id, foto === start.foto ? undefined : foto)
      ungespeichert.current = false
      if (id && ort.key !== 'default') navigiere(-1)
      else navigiere(`/rezepte/${neueId}`, { replace: true })
    } catch {
      setFehler(['Das Rezept konnte nicht gespeichert werden. Bitte versuche es noch einmal.'])
      setSpeichert(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void speichere() }}>
      <h1>{id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h1>
      <Textfeld name="Titel" wert={entwurf.titel} onAendern={(titel) => aendere({ titel })} />

      <div className="gross"><Bild bild={foto?.bild ?? null} titel={entwurf.titel} ausschnitt={foto?.ausschnitt} /></div>
      <div className="knopfzeile">
        <label className="knopf zweit">
          Foto aufnehmen
          <input type="file" accept="image/*" capture="environment" onChange={(e) => void waehleFoto(e)} />
        </label>
        <label className="knopf zweit">
          Foto auswählen
          <input type="file" accept="image/*" onChange={(e) => void waehleFoto(e)} />
        </label>
        {foto && <button type="button" className="zweit" onClick={() => setInArbeit(foto)}>Ausschnitt ändern</button>}
        {foto && (
          <button type="button" className="zweit" onClick={() => { ungespeichert.current = true; setFoto(null) }}>Foto entfernen</button>
        )}
      </div>
      {fotoLaedt && <p role="status">Foto wird verkleinert …</p>}

      <div className="chips" role="group" aria-label="Ernährung">
        {ERNAEHRUNGEN.map((e) => (
          <button key={e} type="button" aria-pressed={e === entwurf.ernaehrung} onClick={() => aendere({ ernaehrung: e })}>{e}</button>
        ))}
      </div>
      <div className="zweispaltig">
        <label className="feld">Portionen
          <input inputMode="decimal" value={entwurf.portionen} onChange={(e) => aendere({ portionen: e.target.value })} />
        </label>
        <label className="feld">Dauer in Minuten
          <input inputMode="numeric" value={entwurf.dauer} onChange={(e) => aendere({ dauer: e.target.value })} />
        </label>
      </div>
      <Textfeld name="Tags, mit Komma getrennt" wert={entwurf.tags} onAendern={(tags) => aendere({ tags })} />

      <h2>Zutaten</h2>
      <p className="klein">Ohne Menge heißt: nach Geschmack.</p>
      <Zutatenliste zutaten={entwurf.zutaten} onAendern={(zutaten) => aendere({ zutaten })} />

      <h2>Zubereitung</h2>
      {entwurf.schritte.map((s, i) => (
        <div key={s.id} className="eintrag">
          <Textfeld
            name={`Schritt ${i + 1}`} mehrzeilig wert={s.text}
            onAendern={(text) => aendere({ schritte: entwurf.schritte.map((x) => (x.id === s.id ? { ...x, text } : x)) })}
          />
          <button
            type="button" className="entfernen"
            onClick={() => aendere({ schritte: entwurf.schritte.filter((x) => x.id !== s.id) })}
          >
            Schritt {i + 1} entfernen
          </button>
        </div>
      ))}
      <button type="button" className="zweit" onClick={() => aendere({ schritte: [...entwurf.schritte, leererSchritt()] })}>
        Schritt hinzufügen
      </button>

      <h2>Varianten für die Kinder</h2>
      <p className="klein">Mengen gelten für dieselbe Portionszahl wie das Rezept.</p>
      {entwurf.varianten.map((v) => (
        <VarianteFelder
          key={v.id} variante={v} basis={entwurf.zutaten}
          onAendern={(neu) => aendere({ varianten: entwurf.varianten.map((x) => (x.id === v.id ? neu : x)) })}
          onEntfernen={() => aendere({ varianten: entwurf.varianten.filter((x) => x.id !== v.id) })}
        />
      ))}
      <button type="button" className="zweit" onClick={() => aendere({ varianten: [...entwurf.varianten, leereVariante()] })}>
        Variante hinzufügen
      </button>

      <Fehlerliste meldungen={fehler} />
      <div className="knopfzeile unten">
        <button type="submit" disabled={speichert || fotoLaedt}>Speichern</button>
        <button type="button" className="zweit" onClick={() => (ort.key === 'default' ? navigiere('/rezepte') : navigiere(-1))}>
          Abbrechen
        </button>
      </div>

      {inArbeit && (
        <Dialog titel="Ausschnitt wählen" onSchliessen={() => setInArbeit(undefined)}>
          <Ausschnittwahl
            bild={inArbeit.bild} wert={inArbeit.ausschnitt ?? MITTE}
            onAendern={(ausschnitt) => setInArbeit({ ...inArbeit, ausschnitt })}
          />
          <div className="knopfzeile">
            <button type="button" className="zweit" onClick={() => setInArbeit(undefined)}>Abbrechen</button>
            <button type="button" onClick={() => { ungespeichert.current = true; setFoto(inArbeit); setInArbeit(undefined) }}>Übernehmen</button>
          </div>
        </Dialog>
      )}

      {sperre.state === 'blocked' && (
        <Dialog titel="Änderungen verwerfen?" onSchliessen={() => sperre.reset()}>
          <p>Deine Änderungen an diesem Rezept sind noch nicht gespeichert.</p>
          <div className="knopfzeile">
            <button type="button" className="zweit" onClick={() => sperre.reset()}>Weiter bearbeiten</button>
            <button type="button" className="gefahr" onClick={() => sperre.proceed()}>Verwerfen</button>
          </div>
        </Dialog>
      )}
    </form>
  )
}

function Zutatenliste({ zutaten, onAendern }: { zutaten: ZutatEntwurf[]; onAendern: (neu: ZutatEntwurf[]) => void }) {
  return (
    <>
      {zutaten.map((z) => (
        <div key={z.id} className="eintrag">
          <ZutatFelder zutat={z} onAendern={(neu) => onAendern(zutaten.map((x) => (x.id === z.id ? neu : x)))} />
          <button type="button" className="entfernen" onClick={() => onAendern(zutaten.filter((x) => x.id !== z.id))}>
            {z.name.trim() || 'Zutat'} entfernen
          </button>
        </div>
      ))}
      <button type="button" className="zweit" onClick={() => onAendern([...zutaten, leereZutat()])}>Zutat hinzufügen</button>
    </>
  )
}

function ZutatFelder({ zutat, onAendern }: { zutat: ZutatEntwurf; onAendern: (neu: ZutatEntwurf) => void }) {
  return (
    <>
      <Textfeld name="Zutat" kompakt wert={zutat.name} onAendern={(name) => onAendern({ ...zutat, name })} />
      <div className="mengenzeile">
        <input
          aria-label="Menge" placeholder="Menge" inputMode="decimal" value={zutat.menge}
          onChange={(e) => onAendern({ ...zutat, menge: e.target.value })}
        />
        <select
          aria-label="Einheit" value={zutat.einheit}
          onChange={(e) => onAendern({ ...zutat, einheit: e.target.value as ZutatEntwurf['einheit'] })}
        >
          {EINHEITEN.map((e) => <option key={e} value={e}>{e || 'ohne'}</option>)}
        </select>
        <select
          aria-label="Bereich im Laden" value={zutat.bereich}
          onChange={(e) => onAendern({ ...zutat, bereich: e.target.value as ZutatEntwurf['bereich'] })}
        >
          {BEREICHE.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>
    </>
  )
}

function VarianteFelder({ variante, basis, onAendern, onEntfernen }: {
  variante: VarianteEntwurf
  basis: ZutatEntwurf[]
  onAendern: (neu: VarianteEntwurf) => void
  onEntfernen: () => void
}) {
  function setzeRegel(zutat: ZutatEntwurf, regel: string) {
    const ersetzen = { ...variante.ersetzen }
    delete ersetzen[zutat.id]
    if (regel === 'ersetzen') ersetzen[zutat.id] = { ...zutat, name: '' }
    const weglassen = variante.weglassen.filter((id) => id !== zutat.id)
    if (regel === 'weglassen') weglassen.push(zutat.id)
    onAendern({ ...variante, weglassen, ersetzen })
  }

  return (
    <section className="kasten">
      <Textfeld name="Name der Variante" wert={variante.name} onAendern={(name) => onAendern({ ...variante, name })} />
      <h3>Zutaten der Basis</h3>
      {basis.filter((z) => z.name.trim()).map((z) => {
        const ersatz = variante.ersetzen[z.id]
        return (
          <div key={z.id} className="regel">
            <label>
              <span>{z.name}</span>
              <select
                value={ersatz ? 'ersetzen' : variante.weglassen.includes(z.id) ? 'weglassen' : 'gleich'}
                onChange={(e) => setzeRegel(z, e.target.value)}
              >
                <option value="gleich">gleich</option>
                <option value="weglassen">weglassen</option>
                <option value="ersetzen">ersetzen</option>
              </select>
            </label>
            {ersatz && (
              <ZutatFelder
                zutat={ersatz}
                onAendern={(neu) => onAendern({ ...variante, ersetzen: { ...variante.ersetzen, [z.id]: neu } })}
              />
            )}
          </div>
        )
      })}
      <h3>Kommt dazu</h3>
      <Zutatenliste zutaten={variante.hinzufuegen} onAendern={(hinzufuegen) => onAendern({ ...variante, hinzufuegen })} />
      <Textfeld name="Hinweise zur Zubereitung" mehrzeilig wert={variante.hinweise} onAendern={(hinweise) => onAendern({ ...variante, hinweise })} />
      <button type="button" className="entfernen" onClick={onEntfernen}>Variante entfernen</button>
    </section>
  )
}
