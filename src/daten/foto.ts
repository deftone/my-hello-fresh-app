const MAX_KANTE = 1280

/** Verkleinert ein Foto auf höchstens 1280 Pixel Kantenlänge und speichert es als JPEG. */
export async function verkleinereFoto(datei: Blob): Promise<Blob> {
  const bild = await createImageBitmap(datei)
  try {
    const faktor = Math.min(1, MAX_KANTE / Math.max(bild.width, bild.height))
    const flaeche = document.createElement('canvas')
    flaeche.width = Math.max(1, Math.round(bild.width * faktor))
    flaeche.height = Math.max(1, Math.round(bild.height * faktor))
    const stift = flaeche.getContext('2d')
    if (!stift) throw new Error('Kein Zeichenbereich verfügbar')
    // JPEG kennt keine Transparenz. Ohne Untergrund würde sie schwarz.
    stift.fillStyle = '#fff'
    stift.fillRect(0, 0, flaeche.width, flaeche.height)
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height)
    return await new Promise((fertig, fehler) =>
      flaeche.toBlob((b) => (b ? fertig(b) : fehler(new Error('Foto nicht lesbar'))), 'image/jpeg', 0.82))
  } finally {
    bild.close()
  }
}
