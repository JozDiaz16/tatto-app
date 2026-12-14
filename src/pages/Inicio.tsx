import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { aFechaLocal, pesos, pesosMXN } from '../lib/formato'
import { cargarCitasPeriodo, resumen } from '../lib/finanzas'
import type { Resumen } from '../lib/finanzas'

type Datos = { hoy: Resumen; semana: Resumen; mes: Resumen; proximas: number }

const plural = (n: number, uno: string, otros: string) => `${n} ${n === 1 ? uno : otros}`

function Tarjeta({
  titulo,
  valor,
  detalle,
  to,
}: {
  titulo: string
  valor: string
  detalle: string
  to?: string
}) {
  const contenido = (
    <>
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-xl font-bold">{valor}</p>
      <p className="text-xs text-suave">{detalle}</p>
    </>
  )
  const clases = 'block rounded-2xl border border-borde bg-tarjeta p-3'
  return to ? (
    <Link to={to} className={clases}>
      {contenido}
    </Link>
  ) : (
    <div className={clases}>{contenido}</div>
  )
}

export default function Inicio() {
  const [nombre, setNombre] = useState('')
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    async function cargar() {
      const ahora = new Date()
      const y = ahora.getFullYear()
      const m = ahora.getMonth()
      const d = ahora.getDate()

      const inicioMes = new Date(y, m, 1)
      const finMes = new Date(y, m + 1, 1)
      const offset = (ahora.getDay() + 6) % 7 // la semana empieza en lunes
      const inicioSem = new Date(y, m, d - offset)
      const finSem = new Date(y, m, d - offset + 7)
      const manana = new Date(y, m, d + 1)

      const desde = inicioMes < inicioSem ? inicioMes : inicioSem
      const hasta = finMes > finSem ? finMes : finSem

      const [perfil, periodo, prox] = await Promise.all([
        supabase.from('profiles').select('nombre, porcentaje_estudio').maybeSingle(),
        cargarCitasPeriodo(desde, hasta),
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .gte('inicio', ahora.toISOString())
          .in('estado', ['pendiente', 'confirmada']),
      ])

      if (periodo.error) {
        setError(periodo.error)
        return
      }

      const pct = Number(perfil.data?.porcentaje_estudio ?? 0)
      const f = aFechaLocal
      setNombre(perfil.data?.nombre ?? '')
      setDatos({
        hoy: resumen(periodo.citas, f(ahora), f(manana), pct),
        semana: resumen(periodo.citas, f(inicioSem), f(finSem), pct),
        mes: resumen(periodo.citas, f(inicioMes), f(finMes), pct),
        proximas: prox.count ?? 0,
      })
    }
    cargar()
  }, [])

  const fecha = new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Hola{nombre ? `, ${nombre}` : ''}</h1>
      <p className="mt-1 text-suave">
        <span className="first-letter:uppercase">{fecha}</span> ·{' '}
        <Link to="/ajustes" className="underline">
          Ajustes
        </Link>
      </p>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}
      {!datos && !error && <p className="mt-6 text-suave">Cargando...</p>}

      {datos && (
        <>
          <div className="mt-5 rounded-3xl bg-primario p-5 text-sobre-primario">
            <p className="text-sobre-primario/70">Este mes llevas</p>
            <p className="mt-1 text-4xl font-extrabold text-acento">
              {pesosMXN(datos.mes.total)}
            </p>
            <p className="mt-3 text-sm text-sobre-primario/70">
              Tatuajes: {pesos(datos.mes.tatuajes)}{' '}
              <span className="text-sobre-primario/60">(lo cobrado en tus sesiones)</span>
            </p>
            <p className="text-sm text-sobre-primario/70">
              Anticipos: {pesos(datos.mes.anticipos)} ({plural(datos.mes.nAnticipos, 'anticipo', 'anticipos')})
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <Tarjeta
              titulo="Hoy"
              valor={pesos(datos.hoy.total)}
              detalle={plural(datos.hoy.nSesiones, 'sesión', 'sesiones')}
            />
            <Tarjeta
              titulo="Esta semana"
              valor={pesos(datos.semana.total)}
              detalle={`${plural(datos.semana.nSesiones, 'sesión', 'sesiones')} + ${plural(
                datos.semana.nAnticipos,
                'anticipo',
                'anticipos'
              )}`}
            />
            <Tarjeta
              titulo="Este mes"
              valor={String(datos.mes.nSesiones)}
              detalle={datos.mes.nSesiones === 1 ? 'sesión' : 'sesiones'}
            />
            <Tarjeta
              titulo="Media por tatuaje"
              valor={pesos(datos.mes.mediaPrecio)}
              detalle="este mes"
            />
            <Tarjeta
              titulo="Citas dadas"
              valor={String(datos.mes.nAnticipos)}
              detalle="con anticipo este mes"
            />
            <Tarjeta
              titulo="Próximas citas"
              valor={String(datos.proximas)}
              detalle="ver agenda"
              to="/citas"
            />
          </div>
        </>
      )}

      <Link
        to="/citas/nueva"
        className="fixed inset-x-5 bottom-[calc(5rem+env(safe-area-inset-bottom))] mx-auto max-w-md rounded-2xl bg-primario py-4 text-center text-lg font-semibold text-sobre-primario shadow-lg"
      >
        + Nueva cita
      </Link>
    </div>
  )
}
