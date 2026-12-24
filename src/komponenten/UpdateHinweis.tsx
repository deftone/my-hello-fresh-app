import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdateHinweis() {
  const { needRefresh: [neueVersion, setNeueVersion], updateServiceWorker } = useRegisterSW()
  if (!neueVersion) return null

  return (
    <div className="hinweis" role="status">
      <span>Neue Version verfügbar</span>
      <button type="button" className="leise" onClick={() => setNeueVersion(false)}>Später</button>
      <button type="button" onClick={() => void updateServiceWorker(true)}>Aktualisieren</button>
    </div>
  )
}
