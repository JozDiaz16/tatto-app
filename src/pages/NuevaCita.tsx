import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { aFechaLocal, pesos } from '../lib/formato'
import { cargarTatuajes, saldo, siguienteSesion } from '../lib/finanzas'
import type { TatuajeConSesiones } from '../lib/finanzas'
import { normalizar, ultimos10 } from '../lib/clientes'

type ClienteLite = { id: string; nombre: string; telefono: string | null }

const duraciones = [60, 90, 120, 150, 180, 240, 300, 360, 420, 480]
const etiquetaDuracion = (min: number) =>
  min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h 30 min`

export default function NuevaCita() {
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const [modo, setModo] = useState<'nuevo' | 'sesion'>(params.get('tatuaje') ? 'sesion' : 'nuevo')
  const [tatuajeId, setTatuajeId] = useState(params.get('tatuaje') ?? '')
  const [enCurso, setEnCurso] = useState<TatuajeConSesiones[]>([])

  const [dia, setDia] = useState(params.get('dia') ?? aFechaLocal(new Date()))
  const [horaTxt, setHoraTxt] = useState('10:30')
  const [duracion, setDuracion] = useState(180)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [idea, setIdea] = useState('')
  const [precio, setPrecio] = useState('')
  const [anticipo, setAnticipo] = useState('')
  const [sesiones, setSesiones] = useState('1')
  const [avisar, setAvisar] = useState(false)
  const [notas, setNotas] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [clientes, setClientes] = useState<ClienteLite[]>([])
  const [clienteElegidoId, setClienteElegidoId] = useState<string | null>(null)
  const [forzarNuevo, setForzarNuevo] = useState(false)

  useEffect(() => {
    cargarTatuajes().then((r) => setEnCurso(r.tatuajes.filter((t) => t.estado === 'en_proceso')))
    supabase
      .from('clients')
      .select('id, nombre, telefono')
      .order('nombre')
      .then(({ data }) => setClientes((data ?? []) as ClienteLite[]))
  }, [])

  const elegido = enCurso.find((t) => t.id === tatuajeId)

  // Clientes que se parecen a lo que se está escribiendo (nombre sin importar acentos/mayúsculas, o mismo teléfono)
  const nombreNorm = normalizar(nombre)
  const tel10 = ultimos10(telefono)
  const parecidos = clienteElegidoId
    ? []
    : clientes
        .filter((c) => {
          const mismoTel = tel10 !== '' && ultimos10(c.telefono) === tel10
          const palabras = nombreNorm.split(' ').filter((x) => x.length >= 2)
          const nombreC = normalizar(c.nombre)
          const mismoNombre =
            nombreNorm.length >= 3 && palabras.length > 0 && palabras.every((x) => nombreC.includes(x))
          return mismoTel || mismoNombre
        })
        .slice(0, 5)
  const parecidosExactos = parecidos.filter(
    (c) => normalizar(c.nombre) === nombreNorm || (tel10 !== '' && ultimos10(c.telefono) === tel10)
  )

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError('')

    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setError('Tu sesión expiró. Vuelve a entrar.')
      setGuardando(false)
      return
    }

    let clienteId: string
    let idTatuaje: string

    if (modo === 'sesion') {
      if (!elegido) {
        setError('Elige el tatuaje al que pertenece esta sesión.')
        setGuardando(false)
        return
      }
      clienteId = elegido.client_id
      idTatuaje = elegido.id
    } else {
      // 1) Usar el cliente elegido; si no hay, se crea uno nuevo
      const nombreLimpio = nombre.trim()
      const tel = telefono.trim()

      let cid: string | undefined = clienteElegidoId ?? undefined
      if (!cid) {
        if (!forzarNuevo && parecidosExactos.length > 0) {
          setError('Ya hay un cliente con ese nombre o teléfono. Elige si es la misma persona.')
          setGuardando(false)
          return
        }
        const { data: nuevo, error: errCliente } = await supabase
          .from('clients')
          .insert({ owner_id: uid, nombre: nombreLimpio, telefono: tel || null })
          .select('id')
          .single()
        if (errCliente || !nuevo) {
          setError(errCliente?.message ?? 'No se pudo crear el cliente.')
          setGuardando(false)
          return
        }
        cid = nuevo.id
      } else {
        const existente = clientes.find((c) => c.id === cid)
        if (tel && !existente?.telefono) {
          await supabase.from('clients').update({ telefono: tel }).eq('id', cid)
        }
      }
      clienteId = cid as string

      // 2) Crear el tatuaje (con su anticipo)
      const antNum = Number(anticipo) || 0
      const { data: tat, error: errTat } = await supabase
        .from('tattoos')
        .insert({
          owner_id: uid,
          client_id: clienteId,
          idea: idea.trim() || null,
          precio: Number(precio) || 0,
          anticipo: antNum,
          anticipo_fecha: antNum > 0 ? aFechaLocal(new Date()) : null,
          sesiones_estimadas: Math.max(1, Math.round(Number(sesiones) || 1)),
        })
        .select('id')
        .single()
      if (errTat || !tat) {
        setError(errTat?.message ?? 'No se pudo crear el tatuaje.')
        setGuardando(false)
        return
      }
      idTatuaje = tat.id
    }

    // 3) Guardar la sesión (cita)
    const { error: errCita } = await supabase.from('appointments').insert({
      owner_id: uid,
      client_id: clienteId,
      tattoo_id: idTatuaje,
      inicio: new Date(`${dia}T${horaTxt}`).toISOString(),
      duracion_min: duracion,
      avisar_si_falla: avisar,
      notas: notas.trim() || null,
    })
    if (errCita) {
      setError(errCita.message)
      setGuardando(false)
      return
    }

    navigate('/citas')
  }

  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'
  const pestana = (activa: boolean) =>
    `flex-1 rounded-xl py-2 text-sm font-semibold ${
      activa ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
    }`

  return (
    <div>
      <Link to="/citas" className="text-sm font-medium">
        ‹ Citas
      </Link>

      <form onSubmit={guardar} className="mt-3 space-y-4 rounded-3xl border border-borde bg-tarjeta p-5">
        <h1 className="text-xl font-bold">Nueva cita</h1>

        <div className="flex gap-2">
          <button type="button" className={pestana(modo === 'nuevo')} onClick={() => setModo('nuevo')}>
            Tatuaje nuevo
          </button>
          <button type="button" className={pestana(modo === 'sesion')} onClick={() => setModo('sesion')}>
            Otra sesión
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={etiqueta}>Día</span>
            <input className={campo} type="date" value={dia} onChange={(e) => setDia(e.target.value)} required />
          </label>
          <label>
            <span className={etiqueta}>Hora</span>
            <input className={campo} type="time" value={horaTxt} onChange={(e) => setHoraTxt(e.target.value)} required />
          </label>
        </div>

        <label className="block">
          <span className={etiqueta}>Duración</span>
          <select className={campo} value={duracion} onChange={(e) => setDuracion(Number(e.target.value))}>
            {duraciones.map((d) => (
              <option key={d} value={d}>
                {etiquetaDuracion(d)}
              </option>
            ))}
          </select>
        </label>

        {modo === 'nuevo' ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={etiqueta}>Cliente</span>
                <input
                  className={campo}
                  placeholder="Nombre y apellidos"
                  value={nombre}
                  onChange={(e) => {
                    setNombre(e.target.value)
                    setClienteElegidoId(null)
                    setForzarNuevo(false)
                  }}
                  required
                />
              </label>
              <label>
                <span className={etiqueta}>Teléfono (opcional)</span>
                <input
                  className={campo}
                  type="tel"
                  inputMode="tel"
                  value={telefono}
                  onChange={(e) => {
                    setTelefono(e.target.value)
                    setClienteElegidoId(null)
                    setForzarNuevo(false)
                  }}
                />
              </label>
            </div>
            {clienteElegidoId && (
              <div className="flex items-center justify-between rounded-2xl bg-fondo p-3 text-sm">
                <span>Cliente existente seleccionado</span>
                <button
                  type="button"
                  onClick={() => setClienteElegidoId(null)}
                  className="font-semibold underline"
                >
                  Cambiar
                </button>
              </div>
            )}

            {parecidos.length > 0 && (
              <div className="space-y-2 rounded-2xl bg-fondo p-3">
                <p className="text-sm font-medium">¿Es alguno de estos clientes?</p>
                {parecidos.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setClienteElegidoId(c.id)
                      setNombre(c.nombre)
                      setTelefono(c.telefono ?? '')
                    }}
                    className="block w-full rounded-xl border border-borde bg-tarjeta px-3 py-2 text-left text-sm"
                  >
                    <b>{c.nombre}</b>
                    {c.telefono ? ` · ${c.telefono}` : ''}
                  </button>
                ))}
                {parecidosExactos.length > 0 && !forzarNuevo && (
                  <button
                    type="button"
                    onClick={() => setForzarNuevo(true)}
                    className="text-sm font-semibold underline"
                  >
                    Es otra persona, crear cliente nuevo
                  </button>
                )}
              </div>
            )}


            <label className="block">
              <span className={etiqueta}>Idea del tatuaje (opcional)</span>
              <textarea
                className={campo}
                rows={3}
                placeholder="Rosa fine line en el antebrazo, 10 cm..."
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={etiqueta}>Precio total (aprox.)</span>
                <input
                  className={campo}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="2500"
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                />
              </label>
              <label>
                <span className={etiqueta}>Anticipo</span>
                <input
                  className={campo}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="500"
                  value={anticipo}
                  onChange={(e) => setAnticipo(e.target.value)}
                />
              </label>
            </div>

            <label className="block">
              <span className={etiqueta}>¿Cuántas sesiones calculas?</span>
              <input
                className={campo}
                type="number"
                inputMode="numeric"
                min="1"
                value={sesiones}
                onChange={(e) => setSesiones(e.target.value)}
              />
            </label>
          </>
        ) : (
          <div>
            <label className="block">
              <span className={etiqueta}>Tatuaje en curso</span>
              <select className={campo} value={tatuajeId} onChange={(e) => setTatuajeId(e.target.value)}>
                <option value="">Elige un tatuaje...</option>
                {enCurso.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.clients?.nombre ?? 'Sin nombre'} — {t.idea ?? 'sin descripción'}
                  </option>
                ))}
              </select>
            </label>
            {enCurso.length === 0 && (
              <p className="mt-2 text-sm text-suave">No tienes tatuajes en curso. Crea uno en "Tatuaje nuevo".</p>
            )}
            {elegido && (
              <p className="mt-2 text-sm text-suave">
                Será la sesión {siguienteSesion(elegido)} de ~{elegido.sesiones_estimadas}. Falta cobrar{' '}
                {pesos(saldo(elegido))}.
              </p>
            )}
          </div>
        )}

        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 shrink-0"
            checked={avisar}
            onChange={(e) => setAvisar(e.target.checked)}
          />
          <span>
            <span className="block font-medium">Avisar si falla alguien</span>
            <span className="block text-sm text-suave">Quiere adelantar: entra en la lista de anulaciones</span>
          </span>
        </label>

        <label className="block">
          <span className={etiqueta}>Notas (opcional)</span>
          <textarea className={campo} rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>

        {error && <p className="text-sm text-peligro">{error}</p>}

        <button
          type="submit"
          disabled={guardando}
          className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar cita'}
        </button>
      </form>
    </div>
  )
}
