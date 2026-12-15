import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { aFechaLocal, fechaCorta, meses, pesos } from '../lib/formato'
import { cargarCitasPeriodo, cargarPorcentaje, datosVacios, resumen } from '../lib/finanzas'
import type { DatosPeriodo } from '../lib/finanzas'

const categorias = {
  agujas_tintas_material: 'Agujas, tintas y material',
  estudio_alquiler: 'Estudio / alquiler',
  formacion: 'Formación',
  publicidad: 'Publicidad',
  otros: 'Otros',
}
type Categoria = keyof typeof categorias

// Si quedara algún gasto viejo con una categoría que ya no existe, se muestra como "Otros"
const etiquetaCategoria = (c: string) => (categorias as Record<string, string>)[c] ?? 'Otros'

type Gasto = {
  id: string
  importe: number
  dia: string
  concepto: string
  categoria: Categoria
}

export default function Gastos() {
  const [modo, setModo] = useState<'mes' | 'anio'>('mes')
  const [ref, setRef] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [gastos, setGastos] = useState<Gasto[]>([])
  const [citas, setCitas] = useState<DatosPeriodo>(datosVacios)
  const [pct, setPct] = useState(0)
  const [error, setError] = useState('')

  const [formAbierto, setFormAbierto] = useState(false)
  const [importe, setImporte] = useState('')
  const [dia, setDia] = useState(aFechaLocal(new Date()))
  const [concepto, setConcepto] = useState('')
  const [categoria, setCategoria] = useState<Categoria>('agujas_tintas_material')

  const y = ref.getFullYear()
  const m = ref.getMonth()
  const desde = modo === 'mes' ? new Date(y, m, 1) : new Date(y, 0, 1)
  const hasta = modo === 'mes' ? new Date(y, m + 1, 1) : new Date(y + 1, 0, 1)
  const desdeStr = aFechaLocal(desde)
  const hastaStr = aFechaLocal(hasta)

  const cargar = useCallback(async () => {
    const d1 = modo === 'mes' ? new Date(y, m, 1) : new Date(y, 0, 1)
    const d2 = modo === 'mes' ? new Date(y, m + 1, 1) : new Date(y + 1, 0, 1)

    const [g, p, porc] = await Promise.all([
      supabase
        .from('expenses')
        .select('id, importe, dia, concepto, categoria')
        .gte('dia', aFechaLocal(d1))
        .lt('dia', aFechaLocal(d2))
        .order('dia', { ascending: false }),
      cargarCitasPeriodo(d1, d2),
      cargarPorcentaje(),
    ])

    const err = g.error?.message ?? p.error
    if (err) {
      setError(err)
      return
    }
    setError('')
    setGastos(((g.data ?? []) as Gasto[]).map((x) => ({ ...x, importe: Number(x.importe) })))
    setCitas(p.citas)
    setPct(porc)
  }, [modo, y, m])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError('')
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setError('Tu sesión expiró. Vuelve a entrar.')
      return
    }
    const { error: err } = await supabase.from('expenses').insert({
      owner_id: uid,
      importe: Number(importe),
      dia,
      concepto: concepto.trim(),
      categoria,
    })
    if (err) {
      setError(err.message)
      return
    }
    setImporte('')
    setConcepto('')
    setFormAbierto(false)
    cargar()
  }

  async function borrar(id: string) {
    if (!window.confirm('¿Borrar este gasto?')) return
    const { error: err } = await supabase.from('expenses').delete().eq('id', id)
    if (err) setError(err.message)
    else cargar()
  }

  function mover(paso: number) {
    setRef(modo === 'mes' ? new Date(y, m + paso, 1) : new Date(y + paso, 0, 1))
  }

  const ganado = resumen(citas, desdeStr, hastaStr, pct).total
  const gastado = gastos.reduce((suma, g) => suma + g.importe, 0)
  const queda = ganado - gastado

  const porCategoria = Object.entries(
    gastos.reduce<Record<string, number>>((acc, g) => {
      acc[g.categoria] = (acc[g.categoria] ?? 0) + g.importe
      return acc
    }, {})
  ).sort((a, b) => b[1] - a[1])

  const porMes = Array.from({ length: 12 }, (_, i) => {
    const a = aFechaLocal(new Date(y, i, 1))
    const b = aFechaLocal(new Date(y, i + 1, 1))
    return {
      nombre: meses[i].slice(0, 3),
      ganado: Math.max(0, resumen(citas, a, b, pct).total),
      gastado: gastos.filter((g) => g.dia >= a && g.dia < b).reduce((s, g) => s + g.importe, 0),
    }
  })
  const maximo = Math.max(1, ...porMes.flatMap((x) => [x.ganado, x.gastado]))

  const boton = (activo: boolean) =>
    `flex-1 rounded-2xl py-3 font-semibold ${
      activo ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
    }`
  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mis gastos</h1>
      <p className="mt-1 text-suave">
        Agujas, tintas, material, estudio... para saber lo que te queda de verdad
      </p>

      <div className="mt-4 flex gap-3">
        <button className={boton(modo === 'mes')} onClick={() => setModo('mes')}>
          Mes
        </button>
        <button className={boton(modo === 'anio')} onClick={() => setModo('anio')}>
          Año
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <button
          onClick={() => mover(-1)}
          className="h-10 w-10 rounded-xl border border-borde bg-tarjeta text-lg"
          aria-label="Anterior"
        >
          ‹
        </button>
        <span className="font-bold">{modo === 'mes' ? `${meses[m]} ${y}` : y}</span>
        <button
          onClick={() => mover(1)}
          className="h-10 w-10 rounded-xl border border-borde bg-tarjeta text-lg"
          aria-label="Siguiente"
        >
          ›
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-5">
        <div className="flex justify-between text-suave">
          <span>Has ganado</span>
          <span className="font-bold text-texto">{pesos(ganado)}</span>
        </div>
        <div className="mt-1 flex justify-between text-suave">
          <span>Has gastado</span>
          <span className="font-bold text-peligro">{pesos(gastado)}</span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-borde pt-3">
          <span className="font-bold">Te queda</span>
          <span className={`text-3xl font-extrabold ${queda < 0 ? 'text-peligro' : 'text-positivo'}`}>
            {pesos(queda)}
          </span>
        </div>
      </div>

      {!formAbierto ? (
        <button
          onClick={() => setFormAbierto(true)}
          className="mt-4 w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario"
        >
          + Apuntar gasto
        </button>
      ) : (
        <form
          onSubmit={guardar}
          className="mt-4 space-y-4 rounded-3xl border border-borde bg-tarjeta p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Nuevo gasto</h2>
            <button type="button" onClick={() => setFormAbierto(false)} className="font-medium">
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={etiqueta}>Importe</span>
              <input
                className={campo}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="45"
                value={importe}
                onChange={(e) => setImporte(e.target.value)}
                required
              />
            </label>
            <label>
              <span className={etiqueta}>Día</span>
              <input
                className={campo}
                type="date"
                value={dia}
                onChange={(e) => setDia(e.target.value)}
                required
              />
            </label>
          </div>

          <label className="block">
            <span className={etiqueta}>Concepto</span>
            <input
              className={campo}
              placeholder="Cartuchos, tintas..."
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              required
            />
          </label>

          <label className="block">
            <span className={etiqueta}>Categoría</span>
            <select
              className={campo}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as Categoria)}
            >
              {Object.entries(categorias).map(([clave, texto]) => (
                <option key={clave} value={clave}>
                  {texto}
                </option>
              ))}
            </select>
          </label>

          <button
            type="submit"
            className="w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario"
          >
            Guardar gasto
          </button>
        </form>
      )}

      {modo === 'anio' && (
        <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-5">
          <h2 className="font-bold">Mes a mes</h2>
          <div className="mt-4 flex h-40 items-end gap-1">
            {porMes.map((x) => (
              <div key={x.nombre} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex w-full flex-1 items-end justify-center gap-[2px]">
                  <div
                    className="w-1/2 rounded-t bg-primario"
                    style={{ height: `${(x.ganado / maximo) * 100}%` }}
                  />
                  <div
                    className="w-1/2 rounded-t bg-peligro"
                    style={{ height: `${(x.gastado / maximo) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] text-suave">{x.nombre}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-sm text-suave">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-primario" /> Ganado
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-peligro" /> Gastado
            </span>
          </div>
        </div>
      )}

      <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-5">
        <h2 className="font-bold">Reparto por categorías</h2>
        {porCategoria.length === 0 ? (
          <p className="mt-3 text-suave">No hay gastos en este periodo.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {porCategoria.map(([clave, total]) => (
              <div key={clave}>
                <div className="flex justify-between text-sm">
                  <span>{etiquetaCategoria(clave)}</span>
                  <span className="font-semibold">{pesos(total)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-fondo">
                  <div
                    className="h-2 rounded-full bg-primario"
                    style={{ width: `${(total / Math.max(1, gastado)) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {gastos.length > 0 && (
        <div className="mt-4 rounded-3xl border border-borde bg-tarjeta p-5">
          <h2 className="font-bold">Gastos del periodo</h2>
          <div className="mt-3 space-y-4">
            {gastos.map((g) => (
              <div key={g.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{g.concepto}</p>
                  <p className="text-sm text-suave">
                    {fechaCorta(g.dia)} · {etiquetaCategoria(g.categoria)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{pesos(g.importe)}</p>
                  <button onClick={() => borrar(g.id)} className="text-sm text-peligro underline">
                    Borrar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
