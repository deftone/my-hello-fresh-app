import { sichereWennFaellig } from './github'

/** Sichert beim Öffnen der App, beim Zurückkehren und sobald wieder Netz da ist, falls eine Sicherung fällig ist. */
export function sichereAutomatisch(): void {
  const versuche = () => {
    if (document.hidden) return
    // Der Grund steht danach am Zugang, die Startseite und die Einstellungen zeigen ihn an.
    void sichereWennFaellig().catch((fehler: unknown) => console.error('Sicherung auf GitHub fehlgeschlagen', fehler))
  }
  versuche()
  document.addEventListener('visibilitychange', versuche)
  window.addEventListener('online', versuche)
}
