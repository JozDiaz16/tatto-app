const dos = (n: number) => String(n).padStart(2, '0')

// "$1,500" (formato de México)
export const pesos = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(n)

// Fecha local como "2026-11-27" (sin problemas de zona horaria)
export const aFechaLocal = (d: Date) =>
  `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

// Hora local como "10:30 a. m."
export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })

// "$1,500 MXN" (para cifras destacadas)
export const pesosMXN = (n: number) => `${pesos(n)} MXN`

export const meses = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

// "25 nov 26" (acepta "2026-11-25" o una fecha con hora)
export const fechaCorta = (f: string) =>
  new Date(f.length === 10 ? `${f}T12:00:00` : f)
    .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: '2-digit' })
    .replace(/\./g, '')

// Enlace para abrir WhatsApp con el mensaje ya escrito (si son 10 dígitos, agrega el 52 de México)
export const enlaceWhatsApp = (telefono: string | null, mensaje: string) => {
  if (!telefono) return null
  let digitos = telefono.replace(/\D/g, '')
  if (digitos.length === 10) digitos = `52${digitos}`
  if (digitos.length < 11) return null
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`
}
