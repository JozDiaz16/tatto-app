import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { descargarDataUrl, nuevoId } from '../lib/responsiva'
import Firma from '../components/Firma'

type Columna = 'firma_prestador_path' | 'testigo_firma_path'

function BloqueFirma(props: {
  actual: string | null
  ayuda: string
  ocupado: boolean
  onGuardar: (png: string) => Promise<void>
  onQuitar: () => Promise<void>
}) {
  const [nueva, setNueva] = useState<string | null>(null)
  const [clave, setClave] = useState(0)

  return (
    <div className="mt-3">
      {props.actual && (
        <div className="flex items-center justify-between rounded-2xl bg-fondo p-3">
          <img src={props.actual} alt="Firma guardada" className="h-14 rounded bg-white" />
          <button type="button" onClick={props.onQuitar} className="text-sm font-semibold text-peligro underline">
            Quitar
          </button>
        </div>
      )}
      <p className="mt-3 text-sm text-suave">{props.actual ? 'Para cambiarla, firma de nuevo:' : props.ayuda}</p>
      <div className="mt-2">
        <Firma key={clave} onCambio={setNueva} />
      </div>
      <button
        type="button"
        disabled={!nueva || props.ocupado}
        onClick={async () => {
          if (!nueva) return
          await props.onGuardar(nueva)
          setNueva(null)
          setClave((k) => k + 1)
        }}
        className="mt-3 w-full rounded-2xl border border-borde py-3 font-semibold disabled:opacity-50"
      >
        Guardar firma
      </button>
    </div>
  )
}

export default function Ajustes() {
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [porcentaje, setPorcentaje] = useState('0')
  const [testigoNombre, setTestigoNombre] = useState('')
  const [rutaPrestador, setRutaPrestador] = useState<string | null>(null)
  const [rutaTestigo, setRutaTestigo] = useState<string | null>(null)
  const [firmaPrestador, setFirmaPrestador] = useState<string | null>(null)
  const [firmaTestigo, setFirmaTestigo] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser()
    setEmail(u.user?.email ?? '')
    const { data } = await supabase
      .from('profiles')
      .select('nombre, porcentaje_estudio, firma_prestador_path, testigo_nombre, testigo_firma_path')
      .maybeSingle()
    if (!data) return
    setNombre(data.nombre ?? '')
    setPorcentaje(String(data.porcentaje_estudio ?? 0))
    setTestigoNombre(data.testigo_nombre ?? '')
    setRutaPrestador(data.firma_prestador_path ?? null)
    setRutaTestigo(data.testigo_firma_path ?? null)
    setFirmaPrestador(data.firma_prestador_path ? await descargarDataUrl(data.firma_prestador_path) : null)
    setFirmaTestigo(data.testigo_firma_path ? await descargarDataUrl(data.testigo_firma_path) : null)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setMensaje('')
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setMensaje('Tu sesión expiró. Vuelve a entrar.')
      setGuardando(false)
      return
    }
    const pct = Math.min(100, Math.max(0, Number(porcentaje) || 0))
    const { error } = await supabase
      .from('profiles')
      .update({
        nombre: nombre.trim() || 'Tatuador',
        porcentaje_estudio: pct,
        testigo_nombre: testigoNombre.trim() || null,
      })
      .eq('id', uid)
    setMensaje(error ? error.message : 'Guardado.')
    setGuardando(false)
  }

  async function guardarFirma(columna: Columna, png: string) {
    setMensaje('')
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setMensaje('Tu sesión expiró. Vuelve a entrar.')
      return
    }
    const anterior = columna === 'firma_prestador_path' ? rutaPrestador : rutaTestigo
    const prefijo = columna === 'firma_prestador_path' ? 'prestador' : 'testigo'
    const ruta = `${uid}/perfil/${prefijo}-${nuevoId()}.png`

    const subida = await supabase.storage
      .from('responsivas')
      .upload(ruta, await (await fetch(png)).blob(), { contentType: 'image/png' })
    if (subida.error) {
      setMensaje(subida.error.message)
      return
    }
    const { error } = await supabase.from('profiles').update({ [columna]: ruta }).eq('id', uid)
    if (error) {
      setMensaje(error.message)
      return
    }
    if (anterior) await supabase.storage.from('responsivas').remove([anterior])
    setMensaje('Firma guardada.')
    cargar()
  }

  async function quitarFirma(columna: Columna) {
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) return
    const anterior = columna === 'firma_prestador_path' ? rutaPrestador : rutaTestigo
    const { error } = await supabase.from('profiles').update({ [columna]: null }).eq('id', uid)
    if (error) {
      setMensaje(error.message)
      return
    }
    if (anterior) await supabase.storage.from('responsivas').remove([anterior])
    cargar()
  }

  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'
  const tarjeta = 'mt-5 rounded-3xl border border-borde bg-tarjeta p-5'

  return (
    <div>
      <Link to="/" className="text-sm font-medium">
        ‹ Inicio
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Ajustes</h1>
      <p className="mt-1 text-suave">{email}</p>

      <form onSubmit={guardar} className={`${tarjeta} space-y-4`}>
        <label className="block">
          <span className={etiqueta}>Tu nombre (prestador de servicio)</span>
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <span className="mt-1 block text-sm text-suave">Sale tal cual en las responsivas.</span>
        </label>

        <label className="block">
          <span className={etiqueta}>Parte del estudio (%)</span>
          <input
            className={campo}
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            value={porcentaje}
            onChange={(e) => setPorcentaje(e.target.value)}
          />
          <span className="mt-1 block text-sm text-suave">
            Si trabajas por tu cuenta, déjalo en 0. Si el estudio se queda con un porcentaje de cada tatuaje,
            ponlo aquí y se descuenta en tus ingresos.
          </span>
        </label>

        <label className="block">
          <span className={etiqueta}>Nombre del testigo habitual (opcional)</span>
          <input className={campo} value={testigoNombre} onChange={(e) => setTestigoNombre(e.target.value)} />
        </label>

        {mensaje && <p className="text-sm">{mensaje}</p>}

        <button
          type="submit"
          disabled={guardando}
          className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
      </form>

      <div className={tarjeta}>
        <h2 className="font-bold">Mi firma (prestador de servicio)</h2>
        <p className="mt-1 text-sm text-suave">
          Se guarda una vez y se pone sola en las responsivas, para no firmar cada vez.
        </p>
        <BloqueFirma
          actual={firmaPrestador}
          ayuda="Firma con el dedo o el Apple Pencil:"
          ocupado={guardando}
          onGuardar={(png) => guardarFirma('firma_prestador_path', png)}
          onQuitar={() => quitarFirma('firma_prestador_path')}
        />
      </div>

      <div className={tarjeta}>
        <h2 className="font-bold">Firma del testigo habitual</h2>
        <p className="mt-1 text-sm text-suave">
          Opcional. Si siempre firma la misma persona, guarda aquí su firma (con su nombre arriba) y se usa sola.
        </p>
        <BloqueFirma
          actual={firmaTestigo}
          ayuda="Que firme el testigo en el recuadro:"
          ocupado={guardando}
          onGuardar={(png) => guardarFirma('testigo_firma_path', png)}
          onQuitar={() => quitarFirma('testigo_firma_path')}
        />
      </div>

      <button
        onClick={() => supabase.auth.signOut()}
        className="mt-6 w-full rounded-2xl border border-borde bg-tarjeta py-3 font-semibold"
      >
        Cerrar sesión
      </button>
    </div>
  )
}
