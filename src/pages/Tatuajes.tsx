import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fechaCorta, pesos } from '../lib/formato'
import { cargarTatuajes, cobradoTotal, nombreEstado, saldo, sesionesHechas } from '../lib/finanzas'
import type { EstadoTatuaje, TatuajeConSesiones } from '../lib/finanzas'

export default function Tatuajes() {
  const [lista, setLista] = useState<TatuajeConSesiones[]>([])
  const [error, setError] = useState('')
  const [firmadas, setFirmadas] = useState<Set<string>>(new Set())

  const cargar = useCallback(async () => {
    const [r, w] = await Promise.all([
      cargarTatuajes(),
      supabase.from('waivers').select('tattoo_id'),
    ])
    if (r.error) setError(r.error)
    else {
      setError('')
      setLista(r.tatuajes)
      setFirmadas(new Set((w.data ?? []).map((x) => x.tattoo_id as string)))
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function cambiarEstado(id: string, estado: EstadoTatuaje) {
    const { error: err } = await supabase.from('tattoos').update({ estado }).eq('id', id)
    if (err) setError(err.message)
    else cargar()
  }

  async function cambiarPrecio(t: TatuajeConSesiones) {
    const v = window.prompt('Nuevo precio total del tatuaje', String(t.precio))
    if (v === null) return
    const n = Number(v)
    if (Number.isNaN(n) || n < 0) {
      setError('Precio no válido.')
      return
    }
    const { error: err } = await supabase.from('tattoos').update({ precio: n }).eq('id', t.id)
    if (err) setError(err.message)
    else cargar()
  }

  const enCurso = lista.filter((t) => t.estado === 'en_proceso')
  const otros = lista.filter((t) => t.estado !== 'en_proceso')
  const botonChico = 'rounded-xl border border-borde px-3 py-2 text-sm font-semibold'

  function tarjeta(t: TatuajeConSesiones) {
    const cobrado = cobradoTotal(t)
    const avance = t.precio > 0 ? Math.min(100, (cobrado / t.precio) * 100) : 0

    return (
      <div key={t.id} className="rounded-2xl border border-borde bg-tarjeta p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold">{t.clients?.nombre ?? 'Sin nombre'}</p>
            <p className="text-sm text-suave">{t.idea ?? 'Sin descripción'}</p>
          </div>
          <span className="rounded-full bg-fondo px-3 py-1 text-xs font-semibold">
            {t.estado === 'en_proceso' ? 'En curso' : t.estado === 'terminado' ? 'Terminado' : 'Cancelado'}
          </span>
        </div>

        <p className="mt-3 text-sm">
          Sesiones hechas: <b>{sesionesHechas(t)}</b> de ~{t.sesiones_estimadas}
        </p>

        <div className="mt-2 h-2 rounded-full bg-fondo">
          <div className="h-2 rounded-full bg-positivo" style={{ width: `${avance}%` }} />
        </div>
        <p className="mt-1 text-sm text-suave">
          Cobrado {pesos(cobrado)} de {pesos(t.precio)} · Falta {pesos(saldo(t))}
          {t.anticipo > 0 && ` · Anticipo ${pesos(t.anticipo)}`}
        </p>

        <div className="mt-3 space-y-1">
          {t.appointments.map((s) => (
            <p key={s.id} className="text-sm text-suave">
              {fechaCorta(s.inicio)} · {nombreEstado[s.estado]}
              {s.estado === 'hecha' && ` · cobrado ${pesos(s.cobrado)}`}
            </p>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {t.estado === 'en_proceso' && (
            <Link to={`/citas/nueva?tatuaje=${t.id}`} className={botonChico}>
              + Otra sesión
            </Link>
          )}
          <Link to={`/responsiva/${t.id}`} className={botonChico}>
            {firmadas.has(t.id) ? 'Responsiva ✓' : 'Responsiva'}
          </Link>
          <button onClick={() => cambiarPrecio(t)} className={botonChico}>
            Cambiar precio
          </button>
          {t.estado === 'en_proceso' ? (
            <button onClick={() => cambiarEstado(t.id, 'terminado')} className={botonChico}>
              Marcar terminado
            </button>
          ) : (
            <button onClick={() => cambiarEstado(t.id, 'en_proceso')} className={botonChico}>
              Reabrir
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <Link to="/citas" className="text-sm font-medium">
        ‹ Citas
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Seguimiento de tatuajes</h1>
      <p className="mt-1 text-suave">Cada tatuaje con sus sesiones y lo que falta por cobrar</p>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <h2 className="mt-6 text-sm font-semibold text-suave">En curso ({enCurso.length})</h2>
      <div className="mt-2 space-y-3">
        {enCurso.length === 0 && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-4 text-suave">
            No tienes tatuajes en curso.
          </p>
        )}
        {enCurso.map(tarjeta)}
      </div>

      {otros.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-semibold text-suave">Terminados y cancelados ({otros.length})</h2>
          <div className="mt-2 space-y-3">{otros.map(tarjeta)}</div>
        </>
      )}
    </div>
  )
}
