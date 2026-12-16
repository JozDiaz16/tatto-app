import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { aFechaLocal, hora, meses, pesos } from '../lib/formato'
import { cargarTatuajes, nombreEstado, numeroSesion, saldo } from '../lib/finanzas'
import type { Estado, TatuajeConSesiones } from '../lib/finanzas'

type Cita = {
  id: string
  inicio: string
  duracion_min: number
  avisar_si_falla: boolean
  estado: Estado
  tattoo_id: string
  clients: { nombre: string; telefono: string | null } | null
}

const letrasDias = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

export default function Citas() {
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [dia, setDia] = useState(aFechaLocal(new Date()))
  const [citas, setCitas] = useState<Cita[]>([])
  const [tatuajes, setTatuajes] = useState<TatuajeConSesiones[]>([])
  const [conResponsiva, setConResponsiva] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [conteos, setConteos] = useState({ pendientes: 0, anulaciones: 0 })

  // Panel de "marcar hecha"
  const [abierta, setAbierta] = useState<string | null>(null)
  const [cobro, setCobro] = useState('')
  const [terminado, setTerminado] = useState(false)

  const cargar = useCallback(async () => {
    const desde = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const hasta = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)

    const [c, t, w] = await Promise.all([
      supabase
        .from('appointments')
        .select('id, inicio, duracion_min, avisar_si_falla, estado, tattoo_id, clients(nombre, telefono)')
        .gte('inicio', desde.toISOString())
        .lt('inicio', hasta.toISOString())
        .order('inicio'),
      cargarTatuajes(),
      supabase.from('waivers').select('tattoo_id'),
    ])

    const err = c.error?.message ?? t.error
    if (err) {
      setError(err)
      return
    }
    setError('')
    setCitas((c.data ?? []) as unknown as Cita[])
    setTatuajes(t.tatuajes)
    setConResponsiva(
      new Set(
        ((w.data ?? []) as { tattoo_id: string | null }[])
          .map((x) => x.tattoo_id)
          .filter((x): x is string => !!x)
      )
    )
  }, [mes])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Contadores de los botones "Confirmar citas" y "Lista de anulaciones"
  useEffect(() => {
    const ahora = new Date().toISOString()
    Promise.all([
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('estado', 'pendiente')
        .gte('inicio', ahora),
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('avisar_si_falla', true)
        .in('estado', ['pendiente', 'confirmada'])
        .gte('inicio', ahora),
    ]).then(([p, an]) => setConteos({ pendientes: p.count ?? 0, anulaciones: an.count ?? 0 }))
  }, [])

  const tatuajePorId = useMemo(() => new Map(tatuajes.map((t) => [t.id, t])), [tatuajes])

  async function cambiarEstado(id: string, estado: Estado) {
    const { error: err } = await supabase.from('appointments').update({ estado }).eq('id', id)
    if (err) setError(err.message)
    else cargar()
  }

  function abrirHecha(c: Cita) {
    if (
      !conResponsiva.has(c.tattoo_id) &&
      !window.confirm(
        'Este tatuaje NO tiene responsiva firmada (carta de consentimiento y cuestionario).\n\n¿Marcar como hecha de todos modos?'
      )
    )
      return
    const t = tatuajePorId.get(c.tattoo_id)
    setAbierta(c.id)
    setCobro(t ? String(saldo(t)) : '')
    setTerminado(t ? numeroSesion(t, c.id) >= t.sesiones_estimadas : true)
  }

  async function guardarHecha(c: Cita) {
    const { error: e1 } = await supabase
      .from('appointments')
      .update({ estado: 'hecha', cobrado: Number(cobro) || 0 })
      .eq('id', c.id)
    if (e1) {
      setError(e1.message)
      return
    }
    if (terminado) {
      const { error: e2 } = await supabase.from('tattoos').update({ estado: 'terminado' }).eq('id', c.tattoo_id)
      if (e2) {
        setError(e2.message)
        return
      }
    }
    setAbierta(null)
    cargar()
  }

  // Cuántas citas hay por día (sin contar las canceladas)
  const porDia = useMemo(() => {
    const conteo: Record<string, number> = {}
    for (const c of citas) {
      if (c.estado === 'cancelada') continue
      const f = aFechaLocal(new Date(c.inicio))
      conteo[f] = (conteo[f] ?? 0) + 1
    }
    return conteo
  }, [citas])

  const totalMes = Object.values(porDia).reduce((a, b) => a + b, 0)
  const citasDia = citas.filter((c) => aFechaLocal(new Date(c.inicio)) === dia)

  const anio = mes.getFullYear()
  const numMes = mes.getMonth()
  const relleno = (new Date(anio, numMes, 1).getDay() + 6) % 7
  const diasMes = new Date(anio, numMes + 1, 0).getDate()
  const celdas: (number | null)[] = [
    ...Array(relleno).fill(null),
    ...Array.from({ length: diasMes }, (_, i) => i + 1),
  ]

  const botonChico = 'rounded-xl border border-borde px-3 py-2 text-sm font-semibold'

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mis citas</h1>
      <p className="mt-1 text-suave">
        {totalMes} {totalMes === 1 ? 'cita' : 'citas'} en {meses[numMes].toLowerCase()} {anio}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link
          to="/citas/confirmar"
          className="rounded-2xl border border-borde bg-tarjeta px-3 py-3 text-center text-sm font-semibold"
        >
          Confirmar citas ({conteos.pendientes})
        </Link>
        <Link
          to="/citas/anulaciones"
          className="rounded-2xl border border-borde bg-tarjeta px-3 py-3 text-center text-sm font-semibold"
        >
          Lista de anulaciones ({conteos.anulaciones})
        </Link>
      </div>

      <Link
        to="/tatuajes"
        className="mt-3 block rounded-2xl border border-borde bg-tarjeta px-4 py-3 font-semibold"
      >
        Seguimiento de tatuajes ›
      </Link>

      <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setMes(new Date(anio, numMes - 1, 1))}
            className="h-10 w-10 rounded-xl border border-borde text-lg"
            aria-label="Mes anterior"
          >
            ‹
          </button>
          <span className="font-bold">
            {meses[numMes]} {anio}
          </span>
          <button
            onClick={() => setMes(new Date(anio, numMes + 1, 1))}
            className="h-10 w-10 rounded-xl border border-borde text-lg"
            aria-label="Mes siguiente"
          >
            ›
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 text-center text-xs font-semibold text-suave">
          {letrasDias.map((l) => (
            <div key={l} className="py-1">
              {l}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {celdas.map((n, i) => {
            if (n === null) return <div key={`v${i}`} />
            const fecha = aFechaLocal(new Date(anio, numMes, n))
            const cuantas = porDia[fecha] ?? 0
            const elegido = fecha === dia
            return (
              <button
                key={fecha}
                onClick={() => setDia(fecha)}
                className={`mx-auto flex h-12 w-11 flex-col items-center justify-center rounded-xl text-base ${
                  elegido ? 'bg-primario text-sobre-primario' : cuantas > 0 ? 'bg-borde font-bold' : ''
                }`}
              >
                {n}
                {cuantas > 0 && <span className="text-[10px] leading-none">{cuantas}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <h2 className="mt-6 text-sm font-semibold text-suave">
        {new Date(dia + 'T12:00:00').toLocaleDateString('es-MX', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
      </h2>

      <div className="mt-2 space-y-3">
        {citasDia.length === 0 && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-4 text-suave">No hay citas este día.</p>
        )}

        {citasDia.map((c) => {
          const t = tatuajePorId.get(c.tattoo_id)
          const n = t ? numeroSesion(t, c.id) : 0
          const activa = c.estado === 'pendiente' || c.estado === 'confirmada'

          return (
            <div key={c.id} className="rounded-2xl border border-borde bg-tarjeta p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">{c.clients?.nombre ?? 'Sin nombre'}</p>
                  <p className="text-sm text-suave">
                    {hora(c.inicio)} · {c.duracion_min / 60} h
                  </p>
                </div>
                <span className="rounded-full bg-fondo px-3 py-1 text-xs font-semibold">
                  {nombreEstado[c.estado]}
                </span>
              </div>

              {t?.idea && <p className="mt-2 text-sm">{t.idea}</p>}

              {t && (
                <p className="mt-2 text-sm text-suave">
                  {n > 0 && `Sesión ${n} de ~${t.sesiones_estimadas} · `}
                  Precio {pesos(t.precio)} · Falta cobrar {pesos(saldo(t))}
                  {c.avisar_si_falla && ' · Lista de anulaciones'}
                </p>
              )}

              {activa && abierta !== c.id && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.estado === 'pendiente' && (
                    <button onClick={() => cambiarEstado(c.id, 'confirmada')} className={botonChico}>
                      Confirmar
                    </button>
                  )}
                  <button onClick={() => abrirHecha(c)} className={botonChico}>
                    Marcar hecha
                  </button>
                  <button onClick={() => cambiarEstado(c.id, 'cancelada')} className={`${botonChico} text-peligro`}>
                    Cancelar
                  </button>
                  <Link to={`/responsiva/${c.tattoo_id}`} className={botonChico}>
                    Responsiva
                  </Link>
                </div>
              )}

              {abierta === c.id && (
                <div className="mt-3 space-y-3 rounded-2xl bg-fondo p-3">
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-suave">¿Cuánto cobraste hoy?</span>
                    <input
                      className="w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={cobro}
                      onChange={(e) => setCobro(e.target.value)}
                    />
                  </label>
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0"
                      checked={terminado}
                      onChange={(e) => setTerminado(e.target.checked)}
                    />
                    <span className="text-sm">Con esta sesión el tatuaje queda terminado</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => guardarHecha(c)}
                      className="flex-1 rounded-xl bg-primario py-3 font-semibold text-sobre-primario"
                    >
                      Guardar
                    </button>
                    <button onClick={() => setAbierta(null)} className="rounded-xl border border-borde px-4 py-3 font-semibold">
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Link
        to={`/citas/nueva?dia=${dia}`}
        className="fixed inset-x-5 bottom-[calc(5rem+env(safe-area-inset-bottom))] mx-auto max-w-md rounded-2xl bg-primario py-4 text-center text-lg font-semibold text-sobre-primario shadow-lg"
      >
        + Nueva cita
      </Link>
    </div>
  )
}
