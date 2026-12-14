export type Calificacion = {
  puntualidad: number | null
  trato: number | null
  comportamiento: number | null
}

// Promedio de todas las calificaciones de un cliente (null si no tiene)
export function promedioCalif(lista: Calificacion[]): number | null {
  const valores = lista
    .flatMap((c) => [c.puntualidad, c.trato, c.comportamiento])
    .filter((v): v is number => v !== null)
  if (valores.length === 0) return null
  return valores.reduce((a, b) => a + b, 0) / valores.length
}

export type Veredicto = 'Recomendable' | 'Con precaución'

export const veredicto = (promedio: number | null): Veredicto | null =>
  promedio === null ? null : promedio >= 3.5 ? 'Recomendable' : 'Con precaución'

export const claseVeredicto = (v: Veredicto) =>
  v === 'Recomendable' ? 'bg-positivo text-sobre-primario' : 'bg-peligro text-sobre-primario'

// Edad en años a partir de "YYYY-MM-DD"
export function edadDe(fechaNacimiento: string): number {
  const nac = new Date(`${fechaNacimiento}T12:00:00`)
  const hoy = new Date()
  let edad = hoy.getFullYear() - nac.getFullYear()
  const cumpleEsteAnio = new Date(hoy.getFullYear(), nac.getMonth(), nac.getDate())
  if (hoy < cumpleEsteAnio) edad--
  return edad
}

// "María  López" -> "maria lopez" (para comparar nombres sin importar acentos, mayúsculas o espacios)
export const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

// Últimos 10 dígitos de un teléfono ("+52 55 1234 5678" y "5512345678" dan lo mismo)
export const ultimos10 = (t: string | null) => {
  const d = (t ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : ''
}
