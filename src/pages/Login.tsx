import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [modo, setModo] = useState<'entrar' | 'registro'>('entrar')
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [cargando, setCargando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setCargando(true)
    setMensaje('')

    if (modo === 'registro') {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { nombre } },
      })
      if (error) setMensaje(error.message)
      else if (!data.session)
        setMensaje('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMensaje('Correo o contraseña incorrectos.')
    }

    setCargando(false)
  }

  const campo =
    'w-full rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'

  return (
    <div className="min-h-dvh bg-fondo px-5 pt-[calc(4rem+env(safe-area-inset-top))] text-texto">
      <div className="mx-auto max-w-md">
        <h1 className="text-4xl font-extrabold">
          {modo === 'entrar' ? 'Bienvenido' : 'Crea tu cuenta'}
        </h1>
        <p className="mt-2 text-suave">
          {modo === 'entrar'
            ? 'Entra para ver tu agenda y tus clientes.'
            : 'Solo tú verás tus clientes y tus datos.'}
        </p>

        <form onSubmit={enviar} className="mt-8 space-y-4">
          {modo === 'registro' && (
            <input
              className={campo}
              placeholder="Tu nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          )}
          <input
            className={campo}
            type="email"
            placeholder="Correo"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className={campo}
            type="password"
            placeholder="Contraseña (mínimo 6 caracteres)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />

          {mensaje && <p className="text-sm text-peligro">{mensaje}</p>}

          <button
            type="submit"
            disabled={cargando}
            className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
          >
            {cargando ? 'Un momento...' : modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setModo(modo === 'entrar' ? 'registro' : 'entrar')
            setMensaje('')
          }}
          className="mt-6 w-full text-center text-suave underline"
        >
          {modo === 'entrar' ? 'No tengo cuenta, quiero crear una' : 'Ya tengo cuenta, quiero entrar'}
        </button>
      </div>
    </div>
  )
}
