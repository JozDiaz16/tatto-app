import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { supabase } from '../lib/supabase'
import { cargarCitasPeriodo, cargarPorcentaje, datosVacios, resumen } from '../lib/finanzas'
import type { DatosPeriodo } from '../lib/finanzas'
import { aFechaLocal, fechaCorta, meses, pesos } from '../lib/formato'
import { reducirImagen } from '../lib/imagen'
import { nuevoId } from '../lib/responsiva'

type Movimiento = { id: string; cliente: string; idea: string; fecha: string; monto: number }
type Foto = { id: string; path: string; url: string | null }

export default function Historial() {
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [datos, setDatos] = useState<DatosPeriodo>(datosVacios)
  const [pct, setPct] = useState(0)
  const [fotos, setFotos] = useState<Record<string, Foto[]>>({})
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [error, setError] = useState('')

  const anio = mes.getFullYear()
  const numMes = mes.getMonth()
  const desdeStr = aFechaLocal(new Date(anio, numMes, 1))
  const hastaStr = aFechaLocal(new Date(anio, numMes + 1, 1))
  const factor = 1 - pct / 100

  useEffect(() => {
    async function cargar() {
      const [periodo, porc] = await Promise.all([
        cargarCitasPeriodo(new Date(anio, numMes, 1), new Date(anio, numMes + 1, 1)),
        cargarPorcentaje(),
      ])
      if (periodo.error) {
        setError(periodo.error)
        return
      }
      setError('')
      setDatos(periodo.citas)
      setPct(porc)
    }
    cargar()
  }, [anio, numMes])

  // Lo cobrado en el mes por cada tatuaje (anticipo + sesiones)
  const mapa = new Map<string, Movimiento>()
  const sumar = (id: string, cliente: string, idea: string, fecha: string, monto: number) => {
    const m = mapa.get(id) ?? { id, cliente, idea, fecha, monto: 0 }
    m.monto += monto
    if (fecha > m.fecha) m.fecha = fecha
    mapa.set(id, m)
  }
  for (const s of datos.sesiones) {
    const dia = aFechaLocal(new Date(s.inicio))
    if (s.estado === 'hecha' && s.tattoos && dia >= desdeStr && dia < hastaStr) {
      sumar(
        s.tattoos.id,
        s.tattoos.clients?.nombre ?? 'Sin nombre',
        s.tattoos.idea ?? 'Sin descripción',
        dia,
        s.cobrado * factor
      )
    }
  }
  for (const a of datos.anticipos) {
    if (a.anticipo > 0 && a.anticipo_fecha && a.anticipo_fecha >= desdeStr && a.anticipo_fecha < hastaStr) {
      sumar(a.id, a.clients?.nombre ?? 'Sin nombre', a.idea ?? 'Sin descripción', a.anticipo_fecha, a.anticipo * factor)
    }
  }
  const lista = [...mapa.values()].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const total = resumen(datos, desdeStr, hastaStr, pct).total
  const claveIds = lista.map((m) => m.id).join(',')

  const cargarFotos = useCallback(async () => {
    const ids = claveIds ? claveIds.split(',') : []
    if (ids.length === 0) {
      setFotos({})
      return
    }
    const { data, error: err } = await supabase
      .from('tattoo_photos')
      .select('id, tattoo_id, path')
      .in('tattoo_id', ids)
      .order('created_at')
    if (err) {
      setError(err.message)
      return
    }
    const filas = (data ?? []) as { id: string; tattoo_id: string; path: string }[]
    const urls: Record<string, string> = {}
    if (filas.length) {
      const r = await supabase.storage.from('fotos').createSignedUrls(
        filas.map((f) => f.path),
        3600
      )
      for (const x of r.data ?? []) if (x.path && x.signedUrl) urls[x.path] = x.signedUrl
    }
    const porTatuaje: Record<string, Foto[]> = {}
    for (const f of filas) (porTatuaje[f.tattoo_id] ??= []).push({ id: f.id, path: f.path, url: urls[f.path] ?? null })
    setFotos(porTatuaje)
  }, [claveIds])

  useEffect(() => {
    cargarFotos()
  }, [cargarFotos])

  async function subirFoto(tattooId: string, e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setSubiendo(tattooId)
    setError('')
    try {
      const { data: u } = await supabase.auth.getUser()
      const uid = u.user?.id
      if (!uid) throw new Error('Tu sesión expiró. Vuelve a entrar.')
      const blob = await reducirImagen(archivo)
      const ruta = `${uid}/${tattooId}/${nuevoId()}.jpg`
      const subida = await supabase.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg' })
      if (subida.error) throw new Error(subida.error.message)
      const { error: err } = await supabase
        .from('tattoo_photos')
        .insert({ owner_id: uid, tattoo_id: tattooId, path: ruta })
      if (err) throw new Error(err.message)
      await cargarFotos()
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'No se pudo subir la foto.')
    }
    setSubiendo(null)
  }

  async function borrarFoto(f: Foto) {
    if (!window.confirm('¿Borrar esta foto?')) return
    const { error: err } = await supabase.from('tattoo_photos').delete().eq('id', f.id)
    if (err) {
      setError(err.message)
      return
    }
    await supabase.storage.from('fotos').remove([f.path])
    cargarFotos()
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Historial</h1>

      <div className="mt-4 flex items-center justify-between">
        <button
          onClick={() => setMes(new Date(anio, numMes - 1, 1))}
          className="h-10 w-10 rounded-xl border border-borde bg-tarjeta text-lg"
          aria-label="Mes anterior"
        >
          ‹
        </button>
        <span className="font-bold">
          {meses[numMes]} {anio}
        </span>
        <button
          onClick={() => setMes(new Date(anio, numMes + 1, 1))}
          className="h-10 w-10 rounded-xl border border-borde bg-tarjeta text-lg"
          aria-label="Mes siguiente"
        >
          ›
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 flex items-center justify-between rounded-3xl border border-borde bg-tarjeta p-5">
        <span className="font-semibold text-suave">
          {lista.length} {lista.length === 1 ? 'tatuaje' : 'tatuajes'}
        </span>
        <span className="text-2xl font-extrabold">{pesos(total)}</span>
      </div>

      <div className="mt-4 space-y-3">
        {lista.length === 0 && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-4 text-suave">Aún no hay cobros este mes.</p>
        )}

        {lista.map((m) => (
          <div key={m.id} className="rounded-2xl border border-borde bg-tarjeta p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold">{m.cliente}</p>
                <p className="text-sm text-suave">
                  {fechaCorta(m.fecha)} · {m.idea}
                </p>
              </div>
              <span className="font-bold">{pesos(m.monto)}</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(fotos[m.id] ?? []).map((f) => (
                <div key={f.id} className="relative">
                  {f.url ? (
                    <a href={f.url} target="_blank" rel="noreferrer">
                      <img src={f.url} alt="Foto del tatuaje" className="h-20 w-20 rounded-xl object-cover" />
                    </a>
                  ) : (
                    <div className="h-20 w-20 rounded-xl bg-fondo" />
                  )}
                  <button
                    onClick={() => borrarFoto(f)}
                    className="absolute -right-1 -top-1 h-6 w-6 rounded-full bg-primario text-xs text-sobre-primario"
                    aria-label="Borrar foto"
                  >
                    ×
                  </button>
                </div>
              ))}

              <label className="cursor-pointer rounded-xl border border-borde px-3 py-2 text-sm font-semibold">
                {subiendo === m.id ? 'Subiendo...' : '+ Agregar foto'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={subiendo !== null}
                  onChange={(e) => subirFoto(m.id, e)}
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-sm text-suave">
        Muestra lo cobrado en el mes por cada tatuaje (anticipo y sesiones), menos la parte del estudio, si
        trabajas en uno.
      </p>
    </div>
  )
}
