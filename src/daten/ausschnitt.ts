/**
 * Welcher Teil eines Bildes im Rahmen zu sehen ist. Das Bild selbst bleibt immer ganz gespeichert.
 * `x` und `y` gehen von 0 (linker oder oberer Rand) bis 1 (rechter oder unterer Rand). Bei `zoom` 1 füllt das Bild den Rahmen gerade aus.
 * Weil alles Verhältnisse sind, passt derselbe Ausschnitt für das kleine Bild in der Liste und das große im Rezept, solange beide Rahmen gleich geformt sind (4:3).
 */
export interface Ausschnitt {
  x: number
  y: number
  zoom: number
}

export interface Groesse {
  breite: number
  hoehe: number
}

export const MITTE: Ausschnitt = { x: 0.5, y: 0.5, zoom: 1 }
export const MAX_ZOOM = 4

const begrenze = (wert: number, min: number, max: number) => Math.min(max, Math.max(min, wert))

function gezeigteGroesse(rahmen: Groesse, bild: Groesse, zoom: number): Groesse {
  const faktor = Math.max(rahmen.breite / bild.breite, rahmen.hoehe / bild.hoehe) * zoom
  return { breite: bild.breite * faktor, hoehe: bild.hoehe * faktor }
}

/** Neue Lage in einer Richtung. Steht nichts über, gibt es nichts zu verschieben. */
function lage(versatz: number, ueberstand: number, bisher: number): number {
  return ueberstand < 0.01 ? bisher : begrenze(versatz / ueberstand, 0, 1)
}

/** Verschiebt das Bild um so viele Pixel, wie der Finger gewandert ist. */
export function verschoben(a: Ausschnitt, dx: number, dy: number, rahmen: Groesse, bild: Groesse): Ausschnitt {
  const g = gezeigteGroesse(rahmen, bild, a.zoom)
  const [ux, uy] = [g.breite - rahmen.breite, g.hoehe - rahmen.hoehe]
  return { ...a, x: lage(a.x * ux - dx, ux, a.x), y: lage(a.y * uy - dy, uy, a.y) }
}

/** Vergrößert so, dass die Stelle unter `punkt` (Pixel ab der Ecke des Rahmens) dort bleibt. */
export function gezoomt(a: Ausschnitt, zoom: number, punkt: { x: number; y: number }, rahmen: Groesse, bild: Groesse): Ausschnitt {
  const neu = begrenze(zoom, 1, MAX_ZOOM)
  const [alt, g] = [gezeigteGroesse(rahmen, bild, a.zoom), gezeigteGroesse(rahmen, bild, neu)]
  const wachstum = neu / a.zoom
  const versatz = (anteil: number, ueberstand: number, stelle: number) => (anteil * ueberstand + stelle) * wachstum - stelle
  return {
    x: lage(versatz(a.x, alt.breite - rahmen.breite, punkt.x), g.breite - rahmen.breite, a.x),
    y: lage(versatz(a.y, alt.hoehe - rahmen.hoehe, punkt.y), g.hoehe - rahmen.hoehe, a.y),
    zoom: neu,
  }
}

/** Für Daten aus einer Sicherung. */
export function istAusschnitt(wert: unknown): wert is Ausschnitt {
  const { x, y, zoom } = (wert ?? {}) as Partial<Record<keyof Ausschnitt, unknown>>
  const liegtIn = (zahl: unknown, min: number, max: number) => typeof zahl === 'number' && zahl >= min && zahl <= max
  return liegtIn(x, 0, 1) && liegtIn(y, 0, 1) && liegtIn(zoom, 1, MAX_ZOOM)
}

/** Dasselbe als CSS für ein <img> mit `object-fit: cover`. Braucht die Größe des Bildes nicht. */
export function alsStil({ x, y, zoom }: Ausschnitt) {
  const prozent = (wert: number) => `${Math.round(wert * 10_000) / 100}%`
  return {
    width: prozent(zoom), height: prozent(zoom),
    left: prozent((1 - zoom) * x), top: prozent((1 - zoom) * y),
    objectPosition: `${prozent(x)} ${prozent(y)}`,
  }
}
