import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { TEXTO_BASE } from '../lib/responsiva'

export default function Ajustes() {
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [porcentaje, setPorcentaje] = useState('0')
  const [texto, setTexto] = useState(TEXTO_BASE)
  const [mensaje, setMensaje] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    async function cargar() {
      const { data: u } = await supabase.auth.getUser()
      setEmail(u.user?.email ?? '')
      const { data } = await supabase
        .from('profiles')
        .select('nombre, porcentaje_estudio, texto_responsiva')
        .maybeSingle()
      if (data) {
        setNombre(data.nombre ?? '')
        setPorcentaje(String(data.porcentaje_estudio ?? 0))
        setTexto(data.texto_responsiva && data.texto_responsiva.trim() ? data.texto_responsiva : TEXTO_BASE)
      }
    }
    cargar()
  }, [])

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
    const propio = texto.trim() && texto.trim() !== TEXTO_BASE.trim() ? texto : null
    const { error } = await supabase
      .from('profiles')
      .update({
        nombre: nombre.trim() || 'Tatuador',
        porcentaje_estudio: pct,
        texto_responsiva: propio,
      })
      .eq('id', uid)
    setMensaje(error ? error.message : 'Guardado.')
    setGuardando(false)
  }

  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'

  return (
    <div>
      <Link to="/" className="text-sm font-medium">
        ‹ Inicio
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Ajustes</h1>
      <p className="mt-1 text-suave">{email}</p>

      <form onSubmit={guardar} className="mt-5 space-y-4 rounded-3xl border border-borde bg-tarjeta p-5">
        <label className="block">
          <span className={etiqueta}>Tu nombre</span>
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} />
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
            Si trabajas por tu cuenta, déjalo en 0. Si el estudio se queda con un porcentaje de cada
            tatuaje, ponlo aquí y se descuenta en tus ingresos.
          </span>
        </label>

        <label className="block">
          <span className={etiqueta}>Texto de la responsiva</span>
          <textarea
            className={`${campo} text-sm`}
            rows={14}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <span className="mt-1 block text-sm text-suave">
            Es un texto base de ejemplo. Pide a un abogado que lo revise y pega aquí la versión final.
            Puedes usar {'{cliente}'} y {'{tatuador}'} y se reemplazan solos.
          </span>
        </label>
        <button
          type="button"
          onClick={() => setTexto(TEXTO_BASE)}
          className="text-sm font-semibold underline"
        >
          Restaurar texto base
        </button>

        {mensaje && <p className="text-sm">{mensaje}</p>}

        <button
          type="submit"
          disabled={guardando}
          className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
      </form>

      <button
        onClick={() => supabase.auth.signOut()}
        className="mt-6 w-full rounded-2xl border border-borde bg-tarjeta py-3 font-semibold"
      >
        Cerrar sesión
      </button>
    </div>
  )
}
