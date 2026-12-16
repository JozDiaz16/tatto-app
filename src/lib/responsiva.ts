import { supabase } from './supabase'

// Huella SHA-256 del PDF (solo disponible en https o localhost)
export async function sha256(blob: Blob): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null
  const hash = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Identificador único (funciona también en http, por ejemplo al probar desde el celular)
export function nuevoId(): string {
  const b = new Uint8Array(16)
  globalThis.crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Baja una imagen guardada (por ejemplo una firma) y la devuelve lista para usarse en el PDF
export async function descargarDataUrl(ruta: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('responsivas').download(ruta)
  if (error || !data) return null
  return new Promise((ok) => {
    const lector = new FileReader()
    lector.onload = () => ok(String(lector.result))
    lector.onerror = () => ok(null)
    lector.readAsDataURL(data)
  })
}
