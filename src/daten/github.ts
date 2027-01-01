import { db, type AppDatenbank, type GithubZugang } from './db'
import { ladeEinstellungen } from './einstellungen'
import { ImportFehler, leseJson } from './pruefung'
import {
  alsBase64, erinnerungAlleTage, leseSicherung, leseStand, merkeExport, sicherungskopf, type FotoVerweis, type Sicherung,
} from './sicherung'

const DATEN = 'sicherung/daten.json'
const FOTO_PFAD = /^sicherung\/fotos\/[0-9a-f]{40}\.jpg$/
const FRIST_MS = 60_000
const TAG = 24 * 60 * 60 * 1000

/** Ein Fehler mit einem Text, der so in der App stehen kann. */
export class GithubFehler extends Error {}

type Holen = typeof fetch
type Anfrage = <T>(methode: 'GET' | 'POST' | 'PATCH', pfad: string, inhalt?: unknown) => Promise<T>

/** Nimmt „besitzer/name“ oder die ganze Adresse und liefert „besitzer/name“. */
export function leseRepository(eingabe: string): string | undefined {
  const text = eingabe.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '')
  return /^[\w-]+\/[\w.-]+$/.test(text) ? text : undefined
}

export function ladeZugang(datenbank: AppDatenbank = db): Promise<GithubZugang | undefined> {
  return datenbank.github.get('haupt')
}

/** Prüft den Zugang und speichert ihn erst, wenn er funktioniert. */
export async function verbinde(eingabe: string, token: string, datenbank: AppDatenbank = db, holen: Holen = fetch): Promise<void> {
  const repository = leseRepository(eingabe)
  if (!repository) throw new GithubFehler('Bitte gib das Repository als „besitzer/name“ ein.')
  if (!/^[\w-]+$/.test(token.trim())) throw new GithubFehler('Das sieht nicht wie ein Token aus. Bitte kopiere ihn noch einmal.')
  const zugang: GithubZugang = { id: 'haupt', repository, token: token.trim() }
  const frage = anfrage(zugang, holen)
  await ladeKopf(frage, await ladeZweig(frage))
  await datenbank.transaction('rw', datenbank.github, async () => {
    // Beim Erneuern des Tokens läuft die Automatik weiter, bei einem anderen Repository beginnt sie neu.
    const alt = await ladeZugang(datenbank)
    await datenbank.github.put({ ...zugang, letzteSicherung: alt?.repository === repository ? alt.letzteSicherung : undefined })
  })
}

/** Vergisst den Zugang auf diesem Gerät. Die Sicherungen auf GitHub bleiben. */
export function trenne(datenbank: AppDatenbank = db): Promise<void> {
  return datenbank.github.delete('haupt')
}

let laufend: Promise<void> | undefined

/** Sichert auf GitHub. Läuft schon eine Sicherung, wird auf diese gewartet. */
export function sichereAufGithub(datenbank: AppDatenbank = db, jetzt = new Date(), holen: Holen = fetch): Promise<void> {
  laufend ??= sichere(datenbank, jetzt, holen).finally(() => { laufend = undefined })
  return laufend
}

/** Sichert nur, wenn GitHub eingerichtet und der gewählte Abstand um ist. Liefert, ob gesichert wurde. */
export async function sichereWennFaellig(datenbank: AppDatenbank = db, jetzt = new Date(), holen: Holen = fetch): Promise<boolean> {
  const zugang = await ladeZugang(datenbank)
  if (!zugang?.letzteSicherung) return false
  const abstand = erinnerungAlleTage(await ladeEinstellungen(datenbank)) * TAG
  if (jetzt.getTime() < Date.parse(zugang.letzteSicherung) + abstand) return false
  await sichereAufGithub(datenbank, jetzt, holen)
  return true
}

async function sichere(datenbank: AppDatenbank, jetzt: Date, holen: Holen): Promise<void> {
  const zugang = await ladeZugang(datenbank)
  if (!zugang) throw new GithubFehler('GitHub ist noch nicht eingerichtet.')
  try {
    await ladeHoch(anfrage(zugang, holen), datenbank, jetzt)
  } catch (e) {
    const fehler = e instanceof GithubFehler ? e : new GithubFehler('Die Sicherung auf GitHub hat nicht geklappt.', { cause: e })
    await datenbank.github.update('haupt', { fehler: fehler.message })
    throw fehler
  }
  // update statt put: Wurde GitHub inzwischen getrennt, darf der Zugang nicht wiederkommen.
  await datenbank.github.update('haupt', { letzteSicherung: jetzt.toISOString(), fehler: undefined })
  await merkeExport(datenbank, jetzt)
}

interface Datei { path: string; sha: string }

/**
 * Legt einen einzigen Commit mit allen Änderungen an. Erst der letzte Aufruf macht ihn gültig,
 * bei einem Abbruch bleibt also die vorige Sicherung stehen.
 */
async function ladeHoch(frage: Anfrage, datenbank: AppDatenbank, jetzt: Date): Promise<void> {
  const zweig = await ladeZweig(frage)
  const kopf = await ladeKopf(frage, zweig)
  const { tree } = await frage<{ tree: { sha: string } }>('GET', `/git/commits/${kopf}`)
  const { tree: dateien, truncated } =
    await frage<{ tree: Datei[]; truncated: boolean }>('GET', `/git/trees/${tree.sha}?recursive=1`)
  if (truncated) throw new GithubFehler('Im Repository liegen zu viele Dateien.')

  const stand = await leseStand(datenbank)
  const vorhanden = new Set(dateien.map((d) => d.path))
  const gebraucht = new Set<string>()
  const aenderungen: object[] = []
  const fotos: FotoVerweis[] = []
  for (const foto of stand.fotos) {
    const bytes = new Uint8Array(await foto.bild.arrayBuffer())
    // Der Name folgt aus dem Inhalt: Ein unverändertes Foto liegt schon da, ein geändertes bekommt einen neuen Namen.
    const pfad = `sicherung/fotos/${await gitSumme(bytes)}.jpg`
    fotos.push({ rezeptId: foto.rezeptId, datei: pfad, typ: foto.bild.type, ausschnitt: foto.ausschnitt })
    if (!vorhanden.has(pfad) && !gebraucht.has(pfad)) {
      const { sha } = await frage<{ sha: string }>('POST', '/git/blobs', { content: alsBase64(bytes), encoding: 'base64' })
      aenderungen.push({ path: pfad, mode: '100644', type: 'blob', sha })
    }
    gebraucht.add(pfad)
  }
  // Gelöschte Fotos verschwinden aus dem neuen Stand, in älteren Commits bleiben sie erhalten.
  for (const pfad of vorhanden) {
    if (FOTO_PFAD.test(pfad) && !gebraucht.has(pfad)) aenderungen.push({ path: pfad, mode: '100644', type: 'blob', sha: null })
  }
  aenderungen.push({
    path: DATEN, mode: '100644', type: 'blob',
    // Mit Zeilenumbrüchen, damit GitHub die Unterschiede zwischen zwei Ständen lesbar zeigt.
    content: JSON.stringify({ ...sicherungskopf(jetzt), ...stand, fotos }, null, 1),
  })

  const baum = await frage<{ sha: string }>('POST', '/git/trees', { base_tree: tree.sha, tree: aenderungen })
  const commit = await frage<{ sha: string }>('POST', '/git/commits', {
    message: `Sicherung vom ${jetzt.toLocaleDateString('de-DE')}`, tree: baum.sha, parents: [kopf],
  })
  await frage('PATCH', `/git/refs/heads/${zweig}`, { sha: commit.sha })
}

/** Ein Commit, aus dem sich alles wiederherstellen lässt. */
export interface Stand { sha: string; zeit: string }

/** Die letzten 100 Sicherungen, neueste zuerst. */
export async function ladeStaende(datenbank: AppDatenbank = db, holen: Holen = fetch): Promise<Stand[]> {
  const frage = await fragen(datenbank, holen)
  const commits = await frage<{ sha: string; commit: { committer: { date: string } } }[]>('GET', `/commits?path=${DATEN}&per_page=100`)
  return commits.map((c) => ({ sha: c.sha, zeit: c.commit.committer.date }))
}

/** Holt einen Stand samt Fotos und prüft ihn vollständig, ohne in der App etwas zu ändern. */
export async function holeStand(sha: string, datenbank: AppDatenbank = db, holen: Holen = fetch): Promise<Sicherung> {
  const frage = await fragen(datenbank, holen)
  const { tree: dateien } = await frage<{ tree: Datei[] }>('GET', `/git/trees/${sha}?recursive=1`)
  const summen = new Map(dateien.map((d) => [d.path, d.sha]))
  const hole = async (pfad: string): Promise<string> => {
    const summe = summen.get(pfad)
    if (!summe) throw new GithubFehler(`In dieser Sicherung fehlt die Datei „${pfad}“.`)
    // GitHub bricht Base64 in Zeilen um, für eine Daten-Adresse muss es am Stück sein.
    const inhalt = (await frage<{ content: string }>('GET', `/git/blobs/${summe}`)).content.replace(/\s/g, '')
    if (await gitSumme(ausBase64(inhalt)) !== summe) throw new GithubFehler(`Die Datei „${pfad}“ kam beschädigt an. Bitte versuche es noch einmal.`)
    return inhalt
  }

  const wurzel = leseJson(new TextDecoder().decode(ausBase64(await hole(DATEN))))
  if (!Array.isArray(wurzel.fotos)) throw new ImportFehler(['In der Sicherung fehlt der Teil „fotos“.'])
  const verweise = wurzel.fotos as FotoVerweis[]
  const fotos: object[] = []
  // In kleinen Gruppen: schneller als einzeln, ohne GitHub mit allen auf einmal zu überfallen.
  for (let i = 0; i < verweise.length; i += 5) {
    fotos.push(...await Promise.all(verweise.slice(i, i + 5).map(async (f) =>
      ({ rezeptId: f.rezeptId, ausschnitt: f.ausschnitt, bild: `data:${f.typ};base64,${await hole(f.datei)}` }))))
  }
  // Ab hier sieht der Stand aus wie eine Sicherungsdatei und durchläuft dieselbe Prüfung.
  return leseSicherung(JSON.stringify({ ...wurzel, fotos }))
}

async function fragen(datenbank: AppDatenbank, holen: Holen): Promise<Anfrage> {
  const zugang = await ladeZugang(datenbank)
  if (!zugang) throw new GithubFehler('GitHub ist noch nicht eingerichtet.')
  return anfrage(zugang, holen)
}

const ausBase64 = (text: string) => Uint8Array.from(atob(text), (z) => z.charCodeAt(0))

/** Liefert den Hauptzweig. In ein öffentliches Repository darf nie gesichert werden, deshalb jedes Mal prüfen. */
async function ladeZweig(frage: Anfrage): Promise<string> {
  const info = await frage<{ private: boolean; default_branch: string }>('GET', '')
  if (info.private !== true) throw new GithubFehler('Das Repository ist öffentlich. Bitte stelle es auf GitHub auf „Private“.')
  return info.default_branch
}

async function ladeKopf(frage: Anfrage, zweig: string): Promise<string> {
  return (await frage<{ object: { sha: string } }>('GET', `/git/ref/heads/${zweig}`)).object.sha
}

/** Die Prüfsumme, die auch Git für eine Datei mit diesem Inhalt berechnet. */
export async function gitSumme(bytes: Uint8Array): Promise<string> {
  const kopf = new TextEncoder().encode(`blob ${bytes.length}\0`)
  const alles = new Uint8Array(kopf.length + bytes.length)
  alles.set(kopf)
  alles.set(bytes, kopf.length)
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', alles)), (b) => b.toString(16).padStart(2, '0')).join('')
}

function anfrage(zugang: GithubZugang, holen: Holen): Anfrage {
  return async <T>(methode: string, pfad: string, inhalt?: unknown): Promise<T> => {
    let antwort: Response
    try {
      antwort = await holen(`https://api.github.com/repos/${zugang.repository}${pfad}`, {
        method: methode,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${zugang.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: inhalt === undefined ? undefined : JSON.stringify(inhalt),
        // GitHub erlaubt dem Browser, Antworten eine Minute aufzuheben. Ein veralteter Stand ließe das Hochladen scheitern.
        cache: 'no-store',
        signal: AbortSignal.timeout(FRIST_MS),
      })
    } catch (e) {
      throw new GithubFehler('GitHub ist nicht erreichbar. Bist du online?', { cause: e })
    }
    if (!antwort.ok) throw new GithubFehler(erklaere(antwort.status))
    return await antwort.json() as T
  }
}

function erklaere(status: number): string {
  switch (status) {
    case 401: return 'GitHub nimmt den Token nicht an. Vermutlich ist er abgelaufen. Bitte erstelle einen neuen und trage ihn in den Einstellungen ein.'
    case 403: return 'Der Token darf hier nicht schreiben. Er braucht bei „Contents“ die Berechtigung „Read and write“.'
    case 404: return 'Das Repository wurde nicht gefunden, oder der Token gilt nicht dafür.'
    case 409: return 'Das Repository ist noch leer. Lege auf GitHub zuerst eine README-Datei an.'
    default: return `GitHub meldet einen Fehler (${status}). Bitte versuche es später noch einmal.`
  }
}
