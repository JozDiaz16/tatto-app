import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { enlaceWhatsApp, hora } from '../lib/formato'

type Pendiente = {
  id: string
  inicio: string
  clients: { nombre: string; telefono: string | null } | null
  tattoos: { idea: string | null } | null
}

export default function ConfirmarCitas() {
  const [lista, setLista] = useState<Pendiente[]>([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('appointments')
      .select('id, inicio, clients(nombre, telefono), tattoos(idea)')
      .eq('estado', 'pendiente')
      .gte('inicio', new Date().toISOString())
      .order('inicio')
    if (err) setError(err.message)
    else {
      setError('')
      setLista((data ?? []) as unknown as Pendiente[])
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function marcarConfirmada(id: string) {
    const { error: err } = await supabase.from('appointments').update({ estado: 'confirmada' }).eq('id', id)
    if (err) setError(err.message)
    else cargar()
  }

  return (
    <div>
      <Link to="/citas" className="text-sm font-medium">
        ‹ Citas
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Confirmar citas</h1>
      <p className="mt-1 text-suave">
        Citas pendientes. Toca WhatsApp para enviar el mensaje ya escrito y luego marca "Ya confirmó".
      </p>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 space-y-3">
        {lista.length === 0 && !error && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-5 text-center text-suave">
            No hay citas pendientes por confirmar.
          </p>
        )}

        {lista.map((c) => {
          const nombre = c.clients?.nombre ?? ''
          const dia = new Date(c.inicio).toLocaleDateString('es-MX', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })
          const wa = enlaceWhatsApp(
            c.clients?.telefono ?? null,
            `Hola ${nombre}, te escribo para confirmar tu cita de tatuaje el ${dia} a las ${hora(c.inicio)}. ¿Me confirmas que sí vienes?`
          )
          return (
            <div key={c.id} className="rounded-2xl border border-borde bg-tarjeta p-4">
              <p className="text-lg font-bold">{nombre || 'Sin nombre'}</p>
              <p className="text-sm text-suave">
                <span className="first-letter:uppercase">{dia}</span> · {hora(c.inicio)}
                {c.tattoos?.idea && ` · ${c.tattoos.idea}`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {wa ? (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-primario px-3 py-2 text-sm font-semibold text-sobre-primario"
                  >
                    WhatsApp
                  </a>
                ) : (
                  <span className="rounded-xl border border-borde px-3 py-2 text-sm text-suave">
                    Sin teléfono
                  </span>
                )}
                <button
                  onClick={() => marcarConfirmada(c.id)}
                  className="rounded-xl border border-borde px-3 py-2 text-sm font-semibold"
                >
                  Ya confirmó
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
