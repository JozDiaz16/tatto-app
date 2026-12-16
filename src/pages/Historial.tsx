import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cargarCitasPeriodo, cargarPorcentaje, datosVacios } from '../lib/finanzas'
import type { DatosPeriodo } from '../lib/finanzas'
import { aFechaLocal, fechaCorta, meses, pesos } from '../lib/formato'
import { normalizar } from '../lib/clientes'
import { reducirImagen } from '../lib/imagen'
import { nuevoId } from '../lib/responsiva'

type Entrada = { id: string; cliente: string; idea: string; dia: string; monto: number }
type Movimiento = { id: string; cliente: string; idea: string; fecha: string; monto: number }
type Foto = { id: string; path: string; url: string | null }
type Firmada = { id: string; firmada_en: string; url: string | null }

const letrasDias = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

export default function Historial() {
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [dia, setDia] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [datos, setDatos] = useState<DatosPeriodo>(datosVacios)
  const [pct, setPct] = useState(0)
  const [fotos, setFotos] = useState<Record<string, Foto[]>>({})
  const [firmadas, setFirmadas] = useState<Record<string, Firmada[]>>({})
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

  // Cobros del mes: una entrada por sesión hecha y por anticipo
  const entradas: Entrada[] = []
  for (const s of datos.sesiones) {
    const d = aFechaLocal(new Date(s.inicio))
    if (s.estado === 'hecha' && s.tattoos && d >= desdeStr && d < hastaStr) {
      entradas.push({
        id: s.tattoos.id,
        cliente: s.tattoos.clients?.nombre ?? 'Sin nombre',
        idea: s.tattoos.idea ?? 'Sin descripción',
        dia: d,
        monto: s.cobrado * factor,
      })
    }
  }
  for (const a of datos.anticipos) {
    if (a.anticipo > 0 && a.anticipo_fecha && a.anticipo_fecha >= desdeStr && a.anticipo_fecha < hastaStr) {
      entradas.push({
        id: a.id,
        cliente: a.clients?.nombre ?? 'Sin nombre',
        idea: a.idea ?? 'Sin descripción',
        dia: a.anticipo_fecha,
        monto: a.anticipo * factor,
      })
    }
  }

  // Tatuajes por día (para marcar el calendario)
  const porDia: Record<string, Set<string>> = {}
  for (const e of entradas) (porDia[e.dia] ??= new Set()).add(e.id)

  const q = normalizar(busca)
  const filtradas = entradas.filter((e) => (!dia || e.dia === dia) && (!q || normalizar(e.cliente).includes(q)))

  const mapa = new Map<string, Movimiento>()
  for (const e of filtradas) {
    const m = mapa.get(e.id) ?? { id: e.id, cliente: e.cliente, idea: e.idea, fecha: e.dia, monto: 0 }
    m.monto += e.monto
    if (e.dia > m.fecha) m.fecha = e.dia
    mapa.set(e.id, m)
  }
  const lista = [...mapa.values()].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const total = filtradas.reduce((suma, e) => suma + e.monto, 0)
  const claveIds = [...new Set(entradas.map((e) => e.id))].sort().join(',')

  // Fotos y responsivas de los tatuajes del mes
  const cargarAdjuntos = useCallback(async () => {
    const ids = claveIds ? claveIds.split(',') : []
    if (ids.length === 0) {
      setFotos({})
      setFirmadas({})
      return
    }
    const [f, w] = await Promise.all([
      supabase.from('tattoo_photos').select('id, tattoo_id, path').in('tattoo_id', ids).order('created_at'),
      supabase
        .from('waivers')
        .select('id, tattoo_id, firmada_en, pdf_path')
        .in('tattoo_id', ids)
        .order('firmada_en', { ascending: false }),
    ])
    const err = f.error?.message ?? w.error?.message
    if (err) {
      setError(err)
      return
    }
    const filasF = (f.data ?? []) as { id: string; tattoo_id: string; path: string }[]
    const filasW = (w.data ?? []) as { id: string; tattoo_id: string; firmada_en: string; pdf_path: string }[]

    const [uf, uw] = await Promise.all([
      filasF.length
        ? supabase.storage.from('fotos').createSignedUrls(filasF.map((x) => x.path), 3600)
        : Promise.resolve(null),
      filasW.length
        ? supabase.storage.from('responsivas').createSignedUrls(filasW.map((x) => x.pdf_path), 3600)
        : Promise.resolve(null),
    ])
    const urlsF: Record<string, string> = {}
    for (const x of uf?.data ?? []) if (x.path && x.signedUrl) urlsF[x.path] = x.signedUrl
    const urlsW: Record<string, string> = {}
    for (const x of uw?.data ?? []) if (x.path && x.signedUrl) urlsW[x.path] = x.signedUrl

    const nuevasFotos: Record<string, Foto[]> = {}
    for (const x of filasF) (nuevasFotos[x.tattoo_id] ??= []).push({ id: x.id, path: x.path, url: urlsF[x.path] ?? null })
    const nuevasFirmadas: Record<string, Firmada[]> = {}
    for (const x of filasW)
      (nuevasFirmadas[x.tattoo_id] ??= []).push({ id: x.id, firmada_en: x.firmada_en, url: urlsW[x.pdf_path] ?? null })
    setFotos(nuevasFotos)
    setFirmadas(nuevasFirmadas)
  }, [claveIds])

  useEffect(() => {
    cargarAdjuntos()
  }, [cargarAdjuntos])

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
      await cargarAdjuntos()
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
    cargarAdjuntos()
  }

  function cambiarMes(paso: number) {
    setMes(new Date(anio, numMes + paso, 1))
    setDia(null)
  }

  const relleno = (new Date(anio, numMes, 1).getDay() + 6) % 7
  const diasMes = new Date(anio, numMes + 1, 0).getDate()
  const celdas: (number | null)[] = [
    ...Array(relleno).fill(null),
    ...Array.from({ length: diasMes }, (_, i) => i + 1),
  ]

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Historial</h1>

      <input
        className="mt-4 w-full rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto"
        placeholder="Buscar por nombre del cliente"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => cambiarMes(-1)}
            className="h-10 w-10 rounded-xl border border-borde text-lg"
            aria-label="Mes anterior"
          >
            ‹
          </button>
          <span className="font-bold">
            {meses[numMes]} {anio}
          </span>
          <button
            onClick={() => cambiarMes(1)}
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
            const cuantos = porDia[fecha]?.size ?? 0
            const elegido = fecha === dia
            return (
              <button
                key={fecha}
                onClick={() => setDia(elegido ? null : fecha)}
                className={`mx-auto flex h-12 w-11 flex-col items-center justify-center rounded-xl text-base ${
                  elegido ? 'bg-primario text-sobre-primario' : cuantos > 0 ? 'bg-borde font-bold' : ''
                }`}
              >
                {n}
                {cuantos > 0 && <span className="text-[10px] leading-none">{cuantos}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 flex items-center justify-between rounded-3xl border border-borde bg-tarjeta p-5">
        <div>
          <p className="font-semibold">
            {dia
              ? new Date(`${dia}T12:00:00`).toLocaleDateString('es-MX', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })
              : `Todo ${meses[numMes].toLowerCase()}`}
          </p>
          <p className="text-sm text-suave">
            {lista.length} {lista.length === 1 ? 'tatuaje' : 'tatuajes'}
            {dia && (
              <>
                {' · '}
                <button onClick={() => setDia(null)} className="font-semibold underline">
                  Ver todo el mes
                </button>
              </>
            )}
          </p>
        </div>
        <span className="text-2xl font-extrabold">{pesos(total)}</span>
      </div>

      <div className="mt-4 space-y-3">
        {lista.length === 0 && (
          <p className="rounded-2xl border border-borde bg-tarjeta p-4 text-suave">
            No hay cobros {dia || busca ? 'con ese filtro' : 'este mes'}.
          </p>
        )}

        {lista.map((m) => {
          const rs = firmadas[m.id] ?? []
          return (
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

              <div className="mt-3 border-t border-borde pt-3">
                {rs.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">Responsivas firmadas</p>
                    {rs.map((r) =>
                      r.url ? (
                        <a
                          key={r.id}
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-sm font-semibold underline"
                        >
                          Ver PDF · {fechaCorta(r.firmada_en)}
                        </a>
                      ) : (
                        <span key={r.id} className="block text-sm text-suave">
                          PDF no disponible · {fechaCorta(r.firmada_en)}
                        </span>
                      )
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-suave">
                    Sin responsiva firmada ·{' '}
                    <Link to={`/responsiva/${m.id}`} className="font-semibold underline">
                      Firmar
                    </Link>
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <p className="mt-4 text-sm text-suave">
        Muestra lo cobrado por cada tatuaje (anticipo y sesiones), menos la parte del estudio, si trabajas en
        uno. Toca un día del calendario para ver solo ese día.
      </p>
    </div>
  )
}
