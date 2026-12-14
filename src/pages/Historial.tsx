import { useEffect, useState } from 'react'
import { cargarCitasPeriodo, cargarPorcentaje, datosVacios, resumen } from '../lib/finanzas'
import type { DatosPeriodo } from '../lib/finanzas'
import { aFechaLocal, fechaCorta, meses, pesos } from '../lib/formato'

export default function Historial() {
  const [tab, setTab] = useState<'tatuajes' | 'anticipos'>('tatuajes')
  const [mes, setMes] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [datos, setDatos] = useState<DatosPeriodo>(datosVacios)
  const [pct, setPct] = useState(0)
  const [error, setError] = useState('')

  const anio = mes.getFullYear()
  const numMes = mes.getMonth()
  const desdeStr = aFechaLocal(new Date(anio, numMes, 1))
  const hastaStr = aFechaLocal(new Date(anio, numMes + 1, 1))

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

  const r = resumen(datos, desdeStr, hastaStr, pct)
  const factor = 1 - pct / 100

  const sesiones = datos.sesiones
    .filter((s) => {
      const dia = aFechaLocal(new Date(s.inicio))
      return s.estado === 'hecha' && dia >= desdeStr && dia < hastaStr
    })
    .sort((a, b) => b.inicio.localeCompare(a.inicio))

  const anticipos = datos.anticipos
    .filter((a) => a.anticipo > 0 && a.anticipo_fecha && a.anticipo_fecha >= desdeStr && a.anticipo_fecha < hastaStr)
    .sort((a, b) => (b.anticipo_fecha ?? '').localeCompare(a.anticipo_fecha ?? ''))

  const boton = (activo: boolean) =>
    `flex-1 rounded-2xl py-3 font-semibold ${
      activo ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
    }`

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Historial</h1>

      <div className="mt-4 flex gap-3">
        <button className={boton(tab === 'tatuajes')} onClick={() => setTab('tatuajes')}>
          Tatuajes
        </button>
        <button className={boton(tab === 'anticipos')} onClick={() => setTab('anticipos')}>
          Anticipos
        </button>
      </div>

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

      <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-5">
        {tab === 'tatuajes' ? (
          <>
            <div className="flex items-center justify-between text-suave">
              <span className="font-semibold">
                {r.nSesiones} {r.nSesiones === 1 ? 'sesión' : 'sesiones'}
              </span>
              <span className="font-bold text-texto">{pesos(r.tatuajes)}</span>
            </div>
            <div className="mt-3 space-y-4">
              {sesiones.length === 0 && <p className="text-suave">Aún no hay sesiones hechas este mes.</p>}
              {sesiones.map((s) => (
                <div key={s.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{s.tattoos?.clients?.nombre ?? 'Sin nombre'}</p>
                    <p className="text-sm text-suave">
                      {fechaCorta(s.inicio)} · {s.tattoos?.idea ?? 'Sin descripción'}
                    </p>
                  </div>
                  <span className="font-bold">{pesos(s.cobrado * factor)}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between text-suave">
              <span className="font-semibold">
                {r.nAnticipos} {r.nAnticipos === 1 ? 'anticipo' : 'anticipos'}
              </span>
              <span className="font-bold text-texto">{pesos(r.anticipos)}</span>
            </div>
            <div className="mt-3 space-y-4">
              {anticipos.length === 0 && <p className="text-suave">No hay anticipos este mes.</p>}
              {anticipos.map((a) => (
                <div key={a.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{a.clients?.nombre ?? 'Sin nombre'}</p>
                    <p className="text-sm text-suave">
                      Dado el {fechaCorta(a.anticipo_fecha ?? '')} · {a.idea ?? 'Sin descripción'}
                    </p>
                  </div>
                  <span className="font-bold">{pesos(a.anticipo * factor)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <p className="mt-4 text-sm text-suave">
        Los anticipos suman el día que se cobran; cada sesión suma lo que cobraste ese día (menos la
        parte del estudio, si trabajas en uno).
      </p>
    </div>
  )
}
