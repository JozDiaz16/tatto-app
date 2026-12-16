import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { enlaceWhatsApp, fechaCorta, pesos } from '../lib/formato'
import { cargarTatuajes, cobradoTotal, saldo, sesionesHechas } from '../lib/finanzas'
import type { TatuajeConSesiones } from '../lib/finanzas'
import { claseVeredicto, edadDe, promedioCalif, veredicto } from '../lib/clientes'

type Rating = {
  id: string
  puntualidad: number | null
  trato: number | null
  comportamiento: number | null
  notas: string | null
  created_at: string
}

export default function ClienteFicha() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [cargado, setCargado] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [fechaNac, setFechaNac] = useState('')
  const [alergias, setAlergias] = useState('')
  const [notas, setNotas] = useState('')
  const [mensaje, setMensaje] = useState('')

  const [tatuajes, setTatuajes] = useState<TatuajeConSesiones[]>([])
  const [ratings, setRatings] = useState<Rating[]>([])
  const [puntualidad, setPuntualidad] = useState('5')
  const [trato, setTrato] = useState('5')
  const [comportamiento, setComportamiento] = useState('5')
  const [notaCalif, setNotaCalif] = useState('')
  const [error, setError] = useState('')
  const [otros, setOtros] = useState<{ id: string; nombre: string; telefono: string | null }[]>([])
  const [aFusionar, setAFusionar] = useState('')
  const [responsivas, setResponsivas] = useState<{ id: string; firmada_en: string; url: string | null }[]>([])

  const cargar = useCallback(async () => {
    if (!id) return
    const [c, r, t] = await Promise.all([
      supabase
        .from('clients')
        .select('nombre, telefono, fecha_nacimiento, alergias, notas')
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('client_ratings')
        .select('id, puntualidad, trato, comportamiento, notas, created_at')
        .eq('client_id', id)
        .order('created_at', { ascending: false }),
      cargarTatuajes(),
    ])
    const err = c.error?.message ?? r.error?.message ?? t.error
    if (err) {
      setError(err)
      return
    }
    setError('')
    if (c.data) {
      setNombre(c.data.nombre ?? '')
      setTelefono(c.data.telefono ?? '')
      setFechaNac(c.data.fecha_nacimiento ?? '')
      setAlergias(c.data.alergias ?? '')
      setNotas(c.data.notas ?? '')
    }
    setRatings((r.data ?? []) as Rating[])
    setTatuajes(t.tatuajes.filter((x) => x.client_id === id))
    setCargado(true)
  }, [id])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Responsivas firmadas de este cliente
  useEffect(() => {
    async function cargarResponsivas() {
      if (!id) return
      const { data } = await supabase
        .from('waivers')
        .select('id, firmada_en, pdf_path')
        .eq('client_id', id)
        .order('firmada_en', { ascending: false })
      const filas = (data ?? []) as { id: string; firmada_en: string; pdf_path: string }[]
      const urls: Record<string, string> = {}
      if (filas.length) {
        const r = await supabase.storage.from('responsivas').createSignedUrls(
          filas.map((f) => f.pdf_path),
          3600
        )
        for (const x of r.data ?? []) if (x.path && x.signedUrl) urls[x.path] = x.signedUrl
      }
      setResponsivas(filas.map((f) => ({ id: f.id, firmada_en: f.firmada_en, url: urls[f.pdf_path] ?? null })))
    }
    cargarResponsivas()
  }, [id])

  // Lista de los demás clientes (para unir duplicados)
  useEffect(() => {
    supabase
      .from('clients')
      .select('id, nombre, telefono')
      .order('nombre')
      .then(({ data }) =>
        setOtros(((data ?? []) as { id: string; nombre: string; telefono: string | null }[]).filter((x) => x.id !== id))
      )
  }, [id])

  async function guardarDatos(e: FormEvent) {
    e.preventDefault()
    setMensaje('')
    const { error: err } = await supabase
      .from('clients')
      .update({
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        fecha_nacimiento: fechaNac || null,
        alergias: alergias.trim() || null,
        notas: notas.trim() || null,
      })
      .eq('id', id)
    setMensaje(err ? err.message : 'Guardado.')
  }

  async function guardarCalificacion(e: FormEvent) {
    e.preventDefault()
    setError('')
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setError('Tu sesión expiró. Vuelve a entrar.')
      return
    }
    const { error: err } = await supabase.from('client_ratings').insert({
      owner_id: uid,
      client_id: id,
      puntualidad: Number(puntualidad),
      trato: Number(trato),
      comportamiento: Number(comportamiento),
      notas: notaCalif.trim() || null,
    })
    if (err) {
      setError(err.message)
      return
    }
    setNotaCalif('')
    cargar()
  }

  async function borrarCalificacion(rid: string) {
    if (!window.confirm('¿Borrar esta calificación?')) return
    const { error: err } = await supabase.from('client_ratings').delete().eq('id', rid)
    if (err) setError(err.message)
    else cargar()
  }

  async function eliminarCliente() {
    if (!id) return

    const { data: w } = await supabase.from('waivers').select('pdf_path, firma_path').eq('client_id', id)
    const responsivas = (w ?? []) as { pdf_path: string | null; firma_path: string | null }[]

    const idsTatuajes = tatuajes.map((t) => t.id)
    let fotos: { path: string }[] = []
    if (idsTatuajes.length) {
      const r = await supabase.from('tattoo_photos').select('path').in('tattoo_id', idsTatuajes)
      fotos = (r.data ?? []) as { path: string }[]
    }

    const ok = window.confirm(
      `¿Eliminar a ${nombre}?\n\nSe borrarán para siempre: ${tatuajes.length} tatuaje(s) con sus citas y el dinero cobrado (tus totales cambiarán), ${responsivas.length} responsiva(s) firmada(s), ${fotos.length} foto(s) y sus calificaciones.\n\nNo se puede deshacer.`
    )
    if (!ok) return

    // Primero se borran los archivos guardados (PDF, firmas y fotos)
    const rutasResponsivas = responsivas
      .flatMap((x) => [x.pdf_path, x.firma_path])
      .filter((p): p is string => !!p)
    if (rutasResponsivas.length) {
      const r = await supabase.storage.from('responsivas').remove(rutasResponsivas)
      if (r.error || (r.data?.length ?? 0) === 0) {
        setError('No se pudieron borrar los PDF guardados. Ejecuta el SQL de esta actualización y vuelve a intentarlo.')
        return
      }
    }
    if (fotos.length) {
      const r = await supabase.storage.from('fotos').remove(fotos.map((f) => f.path))
      if (r.error || (r.data?.length ?? 0) === 0) {
        setError('No se pudieron borrar las fotos guardadas. Ejecuta el SQL de esta actualización y vuelve a intentarlo.')
        return
      }
    }

    const { error: err } = await supabase.from('clients').delete().eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    navigate('/clientes')
  }

  async function fusionar() {
    if (!id || !aFusionar) return
    const otro = otros.find((x) => x.id === aFusionar)
    const ok = window.confirm(
      `¿Unir a "${otro?.nombre}" con ${nombre}? Sus tatuajes, citas, responsivas y calificaciones pasarán a este cliente y el otro registro se borra.`
    )
    if (!ok) return
    const { error: err } = await supabase.rpc('fusionar_clientes', { origen: aFusionar, destino: id })
    if (err) {
      setError(err.message)
      return
    }
    setOtros((lista) => lista.filter((x) => x.id !== aFusionar))
    setAFusionar('')
    cargar()
  }

  const prom = promedioCalif(ratings)
  const v = veredicto(prom)
  const edad = fechaNac ? edadDe(fechaNac) : null
  const wa = enlaceWhatsApp(telefono, `Hola ${nombre},`)

  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'
  const tarjeta = 'mt-4 rounded-3xl border border-borde bg-tarjeta p-5'

  if (!cargado && !error) return <p className="text-suave">Cargando...</p>

  return (
    <div>
      <Link to="/clientes" className="text-sm font-medium">
        ‹ Clientes
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">{nombre || 'Cliente'}</h1>
      {v && (
        <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${claseVeredicto(v)}`}>
          {v} · {prom?.toFixed(1)} de 5
        </span>
      )}

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <form onSubmit={guardarDatos} className={`${tarjeta} space-y-4`}>
        <h2 className="font-bold">Datos</h2>
        <label className="block">
          <span className={etiqueta}>Nombre</span>
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={etiqueta}>Teléfono</span>
            <input
              className={campo}
              type="tel"
              inputMode="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
            />
          </label>
          <label>
            <span className={etiqueta}>Fecha de nacimiento</span>
            <input className={campo} type="date" value={fechaNac} onChange={(e) => setFechaNac(e.target.value)} />
          </label>
        </div>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold underline">
            Abrir WhatsApp
          </a>
        )}
        {edad !== null && (
          <p className="text-sm text-suave">
            {edad} años
            {edad < 18 &&
              ' · Es menor de edad: revisa qué autorización necesitas de su madre, padre o tutor.'}
          </p>
        )}
        <label className="block">
          <span className={etiqueta}>Alergias</span>
          <textarea
            className={campo}
            rows={2}
            placeholder="Látex, anestésicos, tintas..."
            value={alergias}
            onChange={(e) => setAlergias(e.target.value)}
          />
        </label>
        <label className="block">
          <span className={etiqueta}>Notas</span>
          <textarea className={campo} rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>
        {mensaje && <p className="text-sm">{mensaje}</p>}
        <button
          type="submit"
          className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario"
        >
          Guardar datos
        </button>
      </form>

      <div className={tarjeta}>
        <h2 className="font-bold">Tatuajes</h2>
        {tatuajes.length === 0 && <p className="mt-2 text-suave">Aún no tiene tatuajes.</p>}
        <div className="mt-3 space-y-4">
          {tatuajes.map((t) => (
            <div key={t.id}>
              <p className="font-semibold">{t.idea ?? 'Sin descripción'}</p>
              <p className="text-sm text-suave">
                {t.estado === 'en_proceso' ? 'En curso' : t.estado === 'terminado' ? 'Terminado' : 'Cancelado'} ·{' '}
                {sesionesHechas(t)} de ~{t.sesiones_estimadas} sesiones · Cobrado {pesos(cobradoTotal(t))} de{' '}
                {pesos(t.precio)}
                {t.estado === 'en_proceso' && ` · Falta ${pesos(saldo(t))}`}
              </p>
            </div>
          ))}
        </div>
        <Link to="/tatuajes" className="mt-3 inline-block text-sm font-semibold underline">
          Ver seguimiento
        </Link>
      </div>

      <div className={tarjeta}>
        <h2 className="font-bold">Responsivas firmadas</h2>
        {responsivas.length === 0 && <p className="mt-2 text-suave">Aún no tiene responsivas.</p>}
        <div className="mt-3 space-y-2">
          {responsivas.map((r) => (
            <div key={r.id} className="flex items-center justify-between">
              <span className="text-sm">{fechaCorta(r.firmada_en)}</span>
              {r.url ? (
                <a href={r.url} target="_blank" rel="noreferrer" className="text-sm font-semibold underline">
                  Ver PDF
                </a>
              ) : (
                <span className="text-sm text-suave">No disponible</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={guardarCalificacion} className={`${tarjeta} space-y-4`}>
        <h2 className="font-bold">Calificación privada</h2>
        <p className="text-sm text-suave">
          Solo tú la ves. Anota hechos (llegó tarde, canceló, trato) para decidir si le das cita otra vez.
        </p>
        <div className="grid grid-cols-3 gap-3">
          {[
            ['Puntualidad', puntualidad, setPuntualidad],
            ['Trato', trato, setTrato],
            ['Conducta', comportamiento, setComportamiento],
          ].map(([texto, valor, cambiar]) => (
            <label key={texto as string}>
              <span className={etiqueta}>{texto as string}</span>
              <select
                className={campo}
                value={valor as string}
                onChange={(e) => (cambiar as (v: string) => void)(e.target.value)}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <textarea
          className={campo}
          rows={2}
          placeholder="Nota (opcional)"
          value={notaCalif}
          onChange={(e) => setNotaCalif(e.target.value)}
        />
        <button
          type="submit"
          className="w-full rounded-2xl bg-primario py-3 text-base font-semibold text-sobre-primario"
        >
          Guardar calificación
        </button>

        {ratings.length > 0 && (
          <div className="space-y-3 border-t border-borde pt-4">
            {ratings.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    {fechaCorta(r.created_at)} · Puntualidad {r.puntualidad} · Trato {r.trato} · Conducta{' '}
                    {r.comportamiento}
                  </p>
                  {r.notas && <p className="text-sm text-suave">{r.notas}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => borrarCalificacion(r.id)}
                  className="text-sm text-peligro underline"
                >
                  Borrar
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      <div className={tarjeta}>
        <h2 className="font-bold">¿Cliente duplicado?</h2>
        <p className="mt-1 text-sm text-suave">
          Si esta persona aparece dos veces, elige el otro registro y se unirá a este: sus tatuajes, citas,
          responsivas y calificaciones pasarán aquí, y el otro registro se borra.
        </p>
        <select className={`${campo} mt-3`} value={aFusionar} onChange={(e) => setAFusionar(e.target.value)}>
          <option value="">Elige el registro duplicado...</option>
          {otros.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
              {o.telefono ? ` · ${o.telefono}` : ''}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!aFusionar}
          onClick={fusionar}
          className="mt-3 w-full rounded-2xl border border-borde py-3 font-semibold disabled:opacity-50"
        >
          Unir con este cliente
        </button>
      </div>

      <div className={tarjeta}>
        <h2 className="font-bold">Eliminar cliente</h2>
        <p className="mt-1 text-sm text-suave">
          Borra a este cliente con sus tatuajes, citas, responsivas, fotos y calificaciones. Los totales de
          ingresos cambian porque se borra el dinero cobrado. No se puede deshacer.
        </p>
        <button
          type="button"
          onClick={eliminarCliente}
          className="mt-3 w-full rounded-2xl border border-peligro py-3 font-semibold text-peligro"
        >
          Eliminar cliente
        </button>
      </div>
    </div>
  )
}
