import { useEffect } from 'react'

/** Hält den Bildschirm an, solange die Seite offen und sichtbar ist. Lehnt das Handy ab, z. B. beim Stromsparen, bleibt alles wie sonst. */
export function useBildschirmAn() {
  useEffect(() => {
    let offen = true
    let sperre: WakeLockSentinel | undefined
    const gibFrei = () => {
      void sperre?.release().catch(() => undefined)
      sperre = undefined
    }
    const halteAn = async () => {
      // Ältere Browser kennen die Funktion nicht.
      if (document.hidden || !('wakeLock' in navigator)) return
      try {
        const neu = await navigator.wakeLock.request('screen')
        gibFrei()
        sperre = neu
        // Inzwischen kann die Seite schon wieder verlassen sein.
        if (!offen) gibFrei()
      } catch {
        // Nicht erlaubt, dann geht der Bildschirm wie gewohnt aus.
      }
    }
    void halteAn()
    // Im Hintergrund gibt der Browser die Sperre von selbst frei, deshalb beim Zurückkommen neu anfordern.
    document.addEventListener('visibilitychange', halteAn)
    return () => {
      offen = false
      document.removeEventListener('visibilitychange', halteAn)
      gibFrei()
    }
  }, [])
}
