import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { enlaceWhatsApp, hora } from '../lib/formato'

type Espera = {
  id: string
  inicio: string
  clients: { nombre: string; telefono: string | null } | null
}

export default function Anulaciones() {
  const [lista, setLista] = useState<Espera[]>([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('appointments')
      .select('id, inicio, clients(nombre, telefono)')
      .eq('avisar_si_falla', true)
      .in('estado', ['pendiente', 'confirmada'])
      .gte('inicio', new Date().toISOString())
      .order('inicio')
    if (err) setError(err.message)
    else {
      setError('')
      setLista((data ?? []) as unknown as Espera[])
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function quitar(id: string) {
    const { error: err } = await supabase.from('appointments').update({ avisar_si_falla: false }).eq('id', id)
    if (err) setError(err.message)
    else cargar()
  }

  return (
    <div>
      <Link to="/citas" className="text-sm font-medium">
        ‹ Citas
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Lista de anulaciones</h1>
      <p className="mt-1 text-suave">
        Clientes que quieren adelantar su cita si se libera un espacio. Cuando alguien cancele, avísales.
      </p>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 space-y-3">
        {lista.length === 0 && !error && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-5 text-center text-suave">
            Nadie en la lista por ahora.
          </p>
        )}

        {lista.map((c) => {
          const nombre = c.clients?.nombre ?? ''
          const dia = new Date(c.inicio).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })
          const wa = enlaceWhatsApp(
            c.clients?.telefono ?? null,
            `Hola ${nombre}, se liberó un espacio en mi agenda antes de tu cita. ¿Te gustaría adelantarla? Avísame y lo vemos.`
          )
          return (
            <div key={c.id} className="rounded-2xl border border-borde bg-tarjeta p-4">
              <p className="text-lg font-bold">{nombre || 'Sin nombre'}</p>
              <p className="text-sm text-suave">
                Su cita actual: {dia} a las {hora(c.inicio)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {wa ? (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-primario px-3 py-2 text-sm font-semibold text-sobre-primario"
                  >
                    Avisar por WhatsApp
                  </a>
                ) : (
                  <span className="rounded-xl border border-borde px-3 py-2 text-sm text-suave">
                    Sin teléfono
                  </span>
                )}
                <button
                  onClick={() => quitar(c.id)}
                  className="rounded-xl border border-borde px-3 py-2 text-sm font-semibold"
                >
                  Quitar de la lista
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
