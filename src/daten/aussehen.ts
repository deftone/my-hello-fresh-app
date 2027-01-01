export const AUSSEHEN = ['klassisch', 'konsole'] as const
export type Aussehen = (typeof AUSSEHEN)[number]

const SCHLUESSEL = 'aussehen'
/** Farbe der Statusleiste des Handys. */
const LEISTENFARBE: Record<Aussehen, string> = { klassisch: '#1f5a3d', konsole: '#000000' }

/**
 * Steht im localStorage statt in der Datenbank: Der lässt sich sofort lesen, so blitzt beim Start nicht kurz das andere Aussehen auf.
 * Es gilt deshalb nur für dieses Gerät und steht nicht in Sicherungen.
 */
export function ladeAussehen(): Aussehen {
  try {
    return AUSSEHEN.find((a) => a === localStorage.getItem(SCHLUESSEL)) ?? 'klassisch'
  } catch {
    return 'klassisch'
  }
}

/** Die Regeln in konsole.css gelten nur, solange `data-aussehen` am <html> steht. */
export function zeigeAussehen(aussehen: Aussehen): void {
  document.documentElement.dataset.aussehen = aussehen
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', LEISTENFARBE[aussehen])
}

export function waehleAussehen(aussehen: Aussehen): void {
  zeigeAussehen(aussehen)
  try {
    localStorage.setItem(SCHLUESSEL, aussehen)
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum nächsten Start.
  }
}
