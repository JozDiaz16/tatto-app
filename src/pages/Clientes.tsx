import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fechaCorta } from '../lib/formato'
import { claseVeredicto, promedioCalif, veredicto } from '../lib/clientes'
import type { Calificacion } from '../lib/clientes'

type Fila = {
  id: string
  nombre: string
  telefono: string | null
  tattoos: { id: string; appointments: { inicio: string; estado: string }[] }[]
}

const filtros = [
  { meses: 3, texto: '3 meses' },
  { meses: 6, texto: '6 meses' },
  { meses: 12, texto: '1 año' },
  { meses: 0, texto: 'Todos' },
]

const ultimaVisita = (f: Fila): string | null => {
  const fechas = f.tattoos.flatMap((t) =>
    t.appointments.filter((a) => a.estado === 'hecha').map((a) => a.inicio)
  )
  return fechas.length ? fechas.sort().at(-1) ?? null : null
}

export default function Clientes() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [califs, setCalifs] = useState<Record<string, Calificacion[]>>({})
  const [filtro, setFiltro] = useState(0)
  const [busca, setBusca] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    async function cargar() {
      const [c, r] = await Promise.all([
        supabase
          .from('clients')
          .select('id, nombre, telefono, tattoos(id, appointments(inicio, estado))')
          .order('nombre'),
        supabase.from('client_ratings').select('client_id, puntualidad, trato, comportamiento'),
      ])
      const err = c.error?.message ?? r.error?.message
      if (err) {
        setError(err)
        return
      }
      setError('')
      setFilas((c.data ?? []) as unknown as Fila[])

      const porCliente: Record<string, Calificacion[]> = {}
      for (const x of r.data ?? []) {
        ;(porCliente[x.client_id] ??= []).push(x)
      }
      setCalifs(porCliente)
    }
    cargar()
  }, [])

  const limite = new Date()
  limite.setMonth(limite.getMonth() - filtro)

  const visibles = filas
    .filter((f) => f.nombre.toLowerCase().includes(busca.trim().toLowerCase()))
    .filter((f) => {
      if (filtro === 0) return true
      const u = ultimaVisita(f)
      return u !== null && new Date(u) < limite
    })
    .sort((a, b) =>
      filtro === 0 ? 0 : (ultimaVisita(a) ?? '').localeCompare(ultimaVisita(b) ?? '')
    )

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mis clientes</h1>
      <p className="mt-1 text-suave">
        {filas.length} {filas.length === 1 ? 'cliente' : 'clientes'} · se guardan solos con cada cita
      </p>

      <input
        className="mt-4 w-full rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto"
        placeholder="Buscar por nombre"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      <p className="mt-5 text-sm font-semibold text-suave">Clientes que no vuelven desde hace...</p>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {filtros.map((f) => (
          <button
            key={f.meses}
            onClick={() => setFiltro(f.meses)}
            className={`rounded-2xl py-3 text-sm font-semibold ${
              filtro === f.meses ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
            }`}
          >
            {f.texto}
          </button>
        ))}
      </div>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 space-y-3">
        {visibles.length === 0 && !error && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-5 text-center text-suave">
            {filtro > 0
              ? 'Ningún cliente en este grupo. ¡Buena señal!'
              : 'No hay clientes todavía. Se guardan solos al crear una cita.'}
          </p>
        )}

        {visibles.map((f) => {
          const u = ultimaVisita(f)
          const v = veredicto(promedioCalif(califs[f.id] ?? []))
          return (
            <Link
              key={f.id}
              to={`/clientes/${f.id}`}
              className="block rounded-2xl border border-borde bg-tarjeta p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-lg font-bold">{f.nombre}</p>
                {v && (
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${claseVeredicto(v)}`}>
                    {v}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-suave">
                {u ? `Última visita ${fechaCorta(u)}` : 'Aún sin tatuajes hechos'} · {f.tattoos.length}{' '}
                {f.tattoos.length === 1 ? 'tatuaje' : 'tatuajes'}
              </p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
