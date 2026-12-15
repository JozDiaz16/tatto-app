// Reduce una foto (máx. 1600 px de lado, JPEG) para ahorrar almacenamiento y subirla rápido
export async function reducirImagen(archivo: File, maxLado = 1600, calidad = 0.82): Promise<Blob> {
  const imagen = await createImageBitmap(archivo)
  const escala = Math.min(1, maxLado / Math.max(imagen.width, imagen.height))
  const ancho = Math.round(imagen.width * escala)
  const alto = Math.round(imagen.height * escala)

  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('No se pudo procesar la imagen.')
  ctx.drawImage(imagen, 0, 0, ancho, alto)
  imagen.close()

  return new Promise((ok, fallo) =>
    lienzo.toBlob(
      (b) => (b ? ok(b) : fallo(new Error('No se pudo procesar la imagen.'))),
      'image/jpeg',
      calidad
    )
  )
}
