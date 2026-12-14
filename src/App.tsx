import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import Inicio from './pages/Inicio'
import Ajustes from './pages/Ajustes'
import Citas from './pages/Citas'
import NuevaCita from './pages/NuevaCita'
import Historial from './pages/Historial'
import Gastos from './pages/Gastos'
import Tatuajes from './pages/Tatuajes'
import Clientes from './pages/Clientes'
import ClienteFicha from './pages/ClienteFicha'
import ConfirmarCitas from './pages/ConfirmarCitas'
import Anulaciones from './pages/Anulaciones'
import Responsiva from './pages/Responsiva'

function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCargando(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  return { session, cargando }
}

const pestanas = [
  { to: '/', texto: 'Inicio' },
  { to: '/citas', texto: 'Citas' },
  { to: '/clientes', texto: 'Clientes' },
  { to: '/historial', texto: 'Historial' },
  { to: '/gastos', texto: 'Gastos' },
]

function Layout() {
  return (
    <div className="min-h-dvh bg-fondo pb-40 text-texto">
      <main className="mx-auto max-w-md px-5 pt-[calc(2rem+env(safe-area-inset-top))]">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-borde bg-tarjeta pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-md">
          {pestanas.map((p) => (
            <NavLink
              key={p.to}
              to={p.to}
              end={p.to === '/'}
              className={({ isActive }) =>
                `flex-1 py-4 text-center text-sm font-semibold ${
                  isActive ? 'text-texto' : 'text-suave'
                }`
              }
            >
              {p.texto}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

function Protegida({ session }: { session: Session | null }) {
  return session ? <Layout /> : <Navigate to="/login" replace />
}

export default function App() {
  const { session, cargando } = useSession()

  if (cargando) return <p className="p-6">Cargando...</p>

  return (
    <BrowserRouter>
      {/* Franja oscura detrás de la barra de estado del iPhone (hora, batería) */}
      <div className="fixed inset-x-0 top-0 z-50 h-[env(safe-area-inset-top)] bg-primario" />
      <Routes>
        <Route path="/login" element={session ? <Navigate to="/" replace /> : <Login />} />
        <Route element={<Protegida session={session} />}>
          <Route path="/" element={<Inicio />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="/citas" element={<Citas />} />
          <Route path="/citas/nueva" element={<NuevaCita />} />
          <Route path="/citas/confirmar" element={<ConfirmarCitas />} />
          <Route path="/citas/anulaciones" element={<Anulaciones />} />
          <Route path="/tatuajes" element={<Tatuajes />} />
          <Route path="/responsiva/:id" element={<Responsiva />} />
          <Route path="/clientes" element={<Clientes />} />
          <Route path="/clientes/:id" element={<ClienteFicha />} />
          <Route path="/historial" element={<Historial />} />
          <Route path="/gastos" element={<Gastos />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
