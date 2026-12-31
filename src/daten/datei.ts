import { erstelleSicherung, merkeExport } from './sicherung'

export const SICHERUNG_FERTIG =
  'Die Sicherung liegt in deinen Downloads. Kopiere sie am besten auch an einen Ort außerhalb des Handys.'

/** Erstellt die Sicherung, übergibt sie dem Browser als Download und merkt sich den Zeitpunkt. */
export async function sichereAlsDatei(): Promise<void> {
  const adresse = URL.createObjectURL(new Blob([await erstelleSicherung()], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = adresse
  // sv-SE schreibt das Datum als 2026-12-24, so sortieren sich die Dateien richtig.
  link.download = `kochapp-sicherung-${new Date().toLocaleDateString('sv-SE')}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000)
  await merkeExport()
}
