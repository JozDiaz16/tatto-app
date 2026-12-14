import { supabase } from './supabase'
import { aFechaLocal } from './formato'

export type Estado = 'pendiente' | 'confirmada' | 'hecha' | 'cancelada' | 'no_asistio'
export type EstadoTatuaje = 'en_proceso' | 'terminado' | 'cancelado'

export const nombreEstado: Record<Estado, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  hecha: 'Hecha',
  cancelada: 'Cancelada',
  no_asistio: 'No asistió',
}

// ---------- Tatuajes con sus sesiones (seguimiento) ----------

export type SesionLite = { id: string; inicio: string; estado: Estado; cobrado: number }

export type TatuajeConSesiones = {
  id: string
  client_id: string
  precio: number
  anticipo: number
  anticipo_fecha: string | null
  idea: string | null
  estado: EstadoTatuaje
  sesiones_estimadas: number
  clients: { nombre: string; telefono: string | null } | null
  appointments: SesionLite[]
}

export async function cargarTatuajes() {
  const { data, error } = await supabase
    .from('tattoos')
    .select(
      'id, client_id, precio, anticipo, anticipo_fecha, idea, estado, sesiones_estimadas, clients(nombre, telefono), appointments(id, inicio, estado, cobrado)'
    )
    .order('created_at', { ascending: false })

  if (error) return { tatuajes: [] as TatuajeConSesiones[], error: error.message }

  const tatuajes = (data ?? []).map((fila) => {
    const t = fila as unknown as TatuajeConSesiones
    return {
      ...t,
      precio: Number(t.precio),
      anticipo: Number(t.anticipo),
      appointments: (t.appointments ?? [])
        .map((s) => ({ ...s, cobrado: Number(s.cobrado) }))
        .sort((a, b) => a.inicio.localeCompare(b.inicio)),
    }
  })
  return { tatuajes, error: '' }
}

const cuenta = (s: SesionLite) => s.estado !== 'cancelada' && s.estado !== 'no_asistio'

// Lo cobrado hasta hoy: anticipo + lo cobrado en sesiones hechas
export const cobradoTotal = (t: TatuajeConSesiones) =>
  t.anticipo + t.appointments.filter((s) => s.estado === 'hecha').reduce((a, s) => a + s.cobrado, 0)

// Lo que falta por cobrar
export const saldo = (t: TatuajeConSesiones) => Math.max(0, t.precio - cobradoTotal(t))

export const sesionesHechas = (t: TatuajeConSesiones) =>
  t.appointments.filter((s) => s.estado === 'hecha').length

// Número de sesión de una cita dentro de su tatuaje (0 si está cancelada)
export const numeroSesion = (t: TatuajeConSesiones, citaId: string) =>
  t.appointments.filter(cuenta).findIndex((s) => s.id === citaId) + 1

export const siguienteSesion = (t: TatuajeConSesiones) => t.appointments.filter(cuenta).length + 1

// ---------- Dinero de un periodo ----------

export type Sesion = {
  id: string
  inicio: string
  estado: Estado
  cobrado: number
  tattoos: {
    id: string
    precio: number
    idea: string | null
    clients: { nombre: string } | null
  } | null
}

export type Anticipo = {
  id: string
  precio: number
  anticipo: number
  anticipo_fecha: string | null
  idea: string | null
  clients: { nombre: string } | null
}

export type DatosPeriodo = { sesiones: Sesion[]; anticipos: Anticipo[] }
export const datosVacios: DatosPeriodo = { sesiones: [], anticipos: [] }

// Trae las sesiones del periodo [desde, hasta) y los anticipos cobrados en ese periodo
export async function cargarCitasPeriodo(desde: Date, hasta: Date) {
  const [a, b] = await Promise.all([
    supabase
      .from('appointments')
      .select('id, inicio, estado, cobrado, tattoos(id, precio, idea, clients(nombre))')
      .gte('inicio', desde.toISOString())
      .lt('inicio', hasta.toISOString()),
    supabase
      .from('tattoos')
      .select('id, precio, anticipo, anticipo_fecha, idea, clients(nombre)')
      .gte('anticipo_fecha', aFechaLocal(desde))
      .lt('anticipo_fecha', aFechaLocal(hasta)),
  ])

  const error = a.error ?? b.error
  if (error) return { citas: datosVacios, error: error.message }

  const sesiones = ((a.data ?? []) as unknown as Sesion[]).map((s) => ({
    ...s,
    cobrado: Number(s.cobrado),
    tattoos: s.tattoos ? { ...s.tattoos, precio: Number(s.tattoos.precio) } : null,
  }))
  const anticipos = ((b.data ?? []) as unknown as Anticipo[]).map((x) => ({
    ...x,
    precio: Number(x.precio),
    anticipo: Number(x.anticipo),
  }))
  return { citas: { sesiones, anticipos } as DatosPeriodo, error: '' }
}

export type Resumen = {
  tatuajes: number // dinero cobrado en las sesiones hechas
  nSesiones: number
  anticipos: number // dinero de anticipos cobrados
  nAnticipos: number
  total: number
  mediaPrecio: number // precio medio de los tatuajes en los que trabajaste
}

// Reglas (iguales en Inicio, Historial y Gastos):
// - El anticipo suma el día en que se cobra.
// - Cada sesión hecha suma lo que cobraste ese día.
// - A todo se le descuenta la parte del estudio, si trabajas en uno.
// desde / hasta son fechas "YYYY-MM-DD"; hasta no se incluye.
export function resumen(datos: DatosPeriodo, desde: string, hasta: string, pctEstudio: number): Resumen {
  const factor = 1 - pctEstudio / 100
  let tatuajes = 0
  let nSesiones = 0
  let anticipos = 0
  let nAnticipos = 0
  const trabajados = new Map<string, number>()

  for (const s of datos.sesiones) {
    const dia = aFechaLocal(new Date(s.inicio))
    if (s.estado === 'hecha' && dia >= desde && dia < hasta) {
      tatuajes += s.cobrado * factor
      nSesiones++
      if (s.tattoos) trabajados.set(s.tattoos.id, s.tattoos.precio)
    }
  }

  for (const a of datos.anticipos) {
    if (a.anticipo > 0 && a.anticipo_fecha && a.anticipo_fecha >= desde && a.anticipo_fecha < hasta) {
      anticipos += a.anticipo * factor
      nAnticipos++
    }
  }

  const precios = [...trabajados.values()]
  return {
    tatuajes,
    nSesiones,
    anticipos,
    nAnticipos,
    total: tatuajes + anticipos,
    mediaPrecio: precios.length ? precios.reduce((x, y) => x + y, 0) / precios.length : 0,
  }
}

// Porcentaje que se queda el estudio (se configura en Ajustes)
export async function cargarPorcentaje() {
  const { data } = await supabase.from('profiles').select('porcentaje_estudio').maybeSingle()
  return Number(data?.porcentaje_estudio ?? 0)
}
