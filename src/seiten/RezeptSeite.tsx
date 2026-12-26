import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Dialog } from '../komponenten/Dialog'
import { RezeptBild } from '../komponenten/RezeptBild'
import { db } from '../daten/db'
import { formatiereZahl, ladeEinstellungen } from '../daten/einstellungen'
import { formatiereTag } from '../daten/kalender'
import { berechneZutaten, formatiereMenge, type Zutatenzeile } from '../daten/mengen'
import { FUER_WEN, abweichung, portionenVon } from '../daten/plan'
import { loescheRezept } from '../daten/rezepte'

export function RezeptSeite() {
  const { id = '' } = useParams()
  const navigiere = useNavigate()
  // Aus dem Wochenplan geöffnet, zählen nur die Portionen derer, die mitessen.
  const [parameter] = useSearchParams()
  const fuer = FUER_WEN.find((f) => f === parameter.get('fuer')) ?? 'alle'
  const gerichtId = parameter.get('gericht') ?? ''
  const daten = useLiveQuery(async () => ({
    rezept: await db.rezepte.get(id), e: await ladeEinstellungen(), gericht: await db.gerichte.get(gerichtId),
  }), [id, gerichtId])
  const [varianteNr, setVarianteNr] = useState(() => Number(parameter.get('variante') ?? 0))
  const [loeschen, setLoeschen] = useState(false)
  const [fehler, setFehler] = useState(false)

  if (!daten) return null
  const { rezept, e, gericht } = daten
  if (!rezept) {
    return (
      <>
        <h1>Rezept nicht gefunden</h1>
        <Link to="/rezepte" className="knopf">Zu den Rezepten</Link>
      </>
    )
  }

  const { erwachsene: ich, kinder } = portionenVon({ fuer, portionen: gericht?.portionen }, e)
  // Mit geänderten Portionen isst vielleicht noch jemand mit, dann passt „für dich“ nicht mehr.
  const eigene = gericht && abweichung({ fuer, portionen: gericht.portionen }, e)
  const variante = fuer === 'ich' ? undefined : rezept.varianten[varianteNr]
  const zeilen = berechneZutaten(rezept, ich, kinder, variante)

  return (
    <article>
      <div className="gross"><RezeptBild rezeptId={rezept.id} titel={rezept.titel} /></div>
      <h1>{rezept.titel}</h1>
      <p className="merkmale">
        {[rezept.ernaehrung, rezept.dauerMinuten && `${rezept.dauerMinuten} Minuten`, ...rezept.tags].filter(Boolean)
          .map((m, i) => <span key={i}>{m}</span>)}
      </p>
      {rezept.zuletztGekocht && (
        <p className="klein">Zuletzt gekocht am {formatiereTag(rezept.zuletztGekocht, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      )}

      <h2>Zutaten</h2>
      <p className="klein">
        {eigene ? `${eigene}. Nur für dieses Gericht im Wochenplan.` : fuer === 'alle' ? `Für dich ${portionen(ich)}, für die Kinder ${portionen(kinder)}.`
          : fuer === 'ich' ? `Nur für dich, ${portionen(ich)}.` : `Nur für die Kinder, ${portionen(kinder)}.`}{' '}
        {!eigene && <Link to="/einstellungen">Ändern</Link>}
      </p>
      {fuer !== 'ich' && rezept.varianten.length > 0 && (
        <div className="chips" role="group" aria-label="Variante für die Kinder">
          {rezept.varianten.map((v, i) => (
            <button key={i} type="button" aria-pressed={i === varianteNr} onClick={() => setVarianteNr(i)}>
              Mit Variante „{v.name}“
            </button>
          ))}
          <button type="button" aria-pressed={!variante} onClick={() => setVarianteNr(-1)}>Alle essen gleich</button>
        </div>
      )}
      <ul className="zutaten">
        {zeilen.map((z) => (
          <li key={z.schluessel}>
            <span className="menge">{z.mengeGesamt !== undefined && formatiereMenge(z.mengeGesamt, z.zutat.einheit)}</span>
            <span>{z.zutat.name}{fuer === 'alle' && <small>{aufteilung(z, eigene ? 'Erwachsene' : 'Du')}</small>}</span>
          </li>
        ))}
      </ul>

      {rezept.schritte.length > 0 && (
        <>
          <h2>Zubereitung</h2>
          <ol className="schritte">{rezept.schritte.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </>
      )}
      {variante?.hinweise && (
        <section className="kasten">
          <h2>Variante „{variante.name}“</h2>
          <p>{variante.hinweise}</p>
        </section>
      )}

      <div className="knopfzeile unten">
        <Link to={`/rezepte/${rezept.id}/bearbeiten`} className="knopf">Bearbeiten</Link>
        <button type="button" className="zweit" onClick={() => setLoeschen(true)}>Löschen</button>
      </div>
      {loeschen && (
        <Dialog titel="Rezept löschen?" onSchliessen={() => setLoeschen(false)}>
          <p>„{rezept.titel}“ wird samt Foto gelöscht und aus dem Wochenplan entfernt. Das lässt sich nicht rückgängig machen.</p>
          {fehler && <p role="alert">Das Löschen hat nicht geklappt. Bitte versuche es noch einmal.</p>}
          <div className="knopfzeile">
            <button type="button" className="zweit" onClick={() => setLoeschen(false)}>Abbrechen</button>
            <button
              type="button" className="gefahr"
              onClick={() => loescheRezept(rezept.id).then(() => navigiere('/rezepte', { replace: true }), () => setFehler(true))}
            >
              Löschen
            </button>
          </div>
        </Dialog>
      )}
    </article>
  )
}

function portionen(anzahl: number): string {
  return `${formatiereZahl(anzahl)} ${anzahl === 1 ? 'Portion' : 'Portionen'}`
}

function aufteilung(z: Zutatenzeile, wer: 'Du' | 'Erwachsene'): string {
  const mitMenge = (name: string, menge?: number) =>
    menge === undefined ? name : `${name} ${formatiereMenge(menge, z.zutat.einheit)}`
  if (!z.fuerKinder) return wer === 'Du' ? 'nur für dich' : 'nur für die Erwachsenen'
  if (!z.fuerMich) return 'nur für die Kinder'
  return z.mengeGesamt === undefined ? '' : `${mitMenge(wer, z.mengeIch)}, ${mitMenge('Kinder', z.mengeKinder)}`
}
