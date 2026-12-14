import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fechaCorta } from '../lib/formato'
import { edadDe } from '../lib/clientes'
import Firma from '../components/Firma'
import { PREGUNTAS, TEXTO_BASE, generarPdf, nuevoId, sha256 } from '../lib/responsiva'
import type { RespuestaSalud } from '../lib/responsiva'

type Firmada = { id: string; firmada_en: string; url: string | null }
type Resp = { r: '' | 'Sí' | 'No'; d: string }

type FilaTatuaje = {
  client_id: string
  idea: string | null
  clients: { nombre: string; telefono: string | null; fecha_nacimiento: string | null } | null
}

export default function Responsiva() {
  const { id: tattooId } = useParams()

  const [cargado, setCargado] = useState(false)
  const [clienteId, setClienteId] = useState('')
  const [tatuador, setTatuador] = useState('')
  const [textoBase, setTextoBase] = useState(TEXTO_BASE)
  const [usaTextoBase, setUsaTextoBase] = useState(true)
  const [firmadas, setFirmadas] = useState<Firmada[]>([])

  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [nacimiento, setNacimiento] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [zona, setZona] = useState('')
  const [resp, setResp] = useState<Record<number, Resp>>({})
  const [acepta, setAcepta] = useState(false)
  const [fotos, setFotos] = useState(false)
  const [firma, setFirma] = useState<string | null>(null)
  const [firmaKey, setFirmaKey] = useState(0)

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState<{ blob: Blob; url: string; hash: string | null } | null>(null)

  const cargar = useCallback(async () => {
    if (!tattooId) return
    const [t, p, w] = await Promise.all([
      supabase
        .from('tattoos')
        .select('client_id, idea, clients(nombre, telefono, fecha_nacimiento)')
        .eq('id', tattooId)
        .maybeSingle(),
      supabase.from('profiles').select('nombre, texto_responsiva').maybeSingle(),
      supabase
        .from('waivers')
        .select('id, firmada_en, pdf_path')
        .eq('tattoo_id', tattooId)
        .order('firmada_en', { ascending: false }),
    ])

    const err = t.error?.message ?? p.error?.message ?? w.error?.message
    if (err) {
      setError(err)
      return
    }

    const fila = t.data as unknown as FilaTatuaje | null
    if (fila) {
      setClienteId(fila.client_id)
      setNombre((n) => n || fila.clients?.nombre || '')
      setTelefono((x) => x || fila.clients?.telefono || '')
      setNacimiento((x) => x || fila.clients?.fecha_nacimiento || '')
      setDescripcion((x) => x || fila.idea || '')
    }

    setTatuador(p.data?.nombre ?? '')
    const propio = p.data?.texto_responsiva as string | null | undefined
    setTextoBase(propio && propio.trim() ? propio : TEXTO_BASE)
    setUsaTextoBase(!(propio && propio.trim()))

    const filas = (w.data ?? []) as { id: string; firmada_en: string; pdf_path: string }[]
    const urls: Record<string, string> = {}
    if (filas.length) {
      const { data } = await supabase.storage
        .from('responsivas')
        .createSignedUrls(
          filas.map((f) => f.pdf_path),
          3600
        )
      for (const x of data ?? []) if (x.path && x.signedUrl) urls[x.path] = x.signedUrl
    }
    setFirmadas(filas.map((f) => ({ id: f.id, firmada_en: f.firmada_en, url: urls[f.pdf_path] ?? null })))
    setCargado(true)
  }, [tattooId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const respuesta = (i: number): Resp => resp[i] ?? { r: '', d: '' }
  const cambiar = (i: number, cambio: Partial<Resp>) =>
    setResp((anterior) => ({ ...anterior, [i]: { ...respuesta(i), ...cambio } }))

  const textoFinal = textoBase
    .replaceAll('{cliente}', nombre.trim() || '______')
    .replaceAll('{tatuador}', tatuador || 'el tatuador')

  async function firmar(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (!nacimiento) return setError('Falta la fecha de nacimiento.')
    const edad = edadDe(nacimiento)
    if (edad < 18) return setError('Esta responsiva es solo para mayores de 18 años.')
    if (!zona.trim()) return setError('Falta la zona del cuerpo.')
    if (PREGUNTAS.some((_, i) => !respuesta(i).r)) return setError('Responde todas las preguntas de salud.')
    if (!acepta) return setError('El cliente debe aceptar la responsiva.')
    if (!firma) return setError('Falta la firma.')

    setGuardando(true)
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setError('Tu sesión expiró. Vuelve a entrar.')
      setGuardando(false)
      return
    }

    const ahora = new Date()
    const folio = nuevoId()
    const salud: RespuestaSalud[] = PREGUNTAS.map((pregunta, i) => ({
      pregunta,
      respuesta: respuesta(i).r === 'Sí' ? 'Sí' : 'No',
      detalle: respuesta(i).d.trim(),
    }))

    const pdf = await generarPdf({
      folio,
      tatuador,
      firmadaEn: ahora,
      cliente: {
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        nacimiento: new Date(`${nacimiento}T12:00:00`).toLocaleDateString('es-MX', { dateStyle: 'long' }),
        edad,
      },
      tatuaje: { descripcion: descripcion.trim(), zona: zona.trim() },
      salud,
      autorizaFotos: fotos,
      texto: textoFinal,
      firmaPng: firma,
    })
    const hash = await sha256(pdf)

    const rutaPdf = `${uid}/${folio}.pdf`
    const rutaFirma = `${uid}/${folio}-firma.png`
    const firmaBlob = await (await fetch(firma)).blob()

    const subidaPdf = await supabase.storage
      .from('responsivas')
      .upload(rutaPdf, pdf, { contentType: 'application/pdf' })
    if (subidaPdf.error) {
      setError(`No se pudo guardar el PDF: ${subidaPdf.error.message}`)
      setGuardando(false)
      return
    }
    const subidaFirma = await supabase.storage
      .from('responsivas')
      .upload(rutaFirma, firmaBlob, { contentType: 'image/png' })
    if (subidaFirma.error) {
      setError(`No se pudo guardar la firma: ${subidaFirma.error.message}`)
      setGuardando(false)
      return
    }

    // Se actualizan los datos del cliente con lo que confirmó al firmar
    await supabase
      .from('clients')
      .update({ nombre: nombre.trim(), telefono: telefono.trim() || null, fecha_nacimiento: nacimiento })
      .eq('id', clienteId)

    const { error: errInsert } = await supabase.from('waivers').insert({
      id: folio,
      owner_id: uid,
      client_id: clienteId,
      tattoo_id: tattooId,
      respuestas_salud: { preguntas: salud, zona: zona.trim(), descripcion: descripcion.trim() },
      firma_path: rutaFirma,
      pdf_path: rutaPdf,
      firmada_en: ahora.toISOString(),
      texto: textoFinal,
      pdf_sha256: hash,
      autoriza_fotos: fotos,
    })
    if (errInsert) {
      setError(errInsert.message)
      setGuardando(false)
      return
    }

    setResultado({ blob: pdf, url: URL.createObjectURL(pdf), hash })
    setGuardando(false)
    cargar()
  }

  async function compartir() {
    if (!resultado) return
    const archivo = new File([resultado.blob], 'responsiva.pdf', { type: 'application/pdf' })
    try {
      await navigator.share({ files: [archivo], title: 'Responsiva' })
    } catch {
      /* el usuario canceló */
    }
  }

  const puedeCompartir =
    !!resultado &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([resultado.blob], 'responsiva.pdf', { type: 'application/pdf' })] })

  const campo =
    'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
  const etiqueta = 'mb-1 block text-sm font-medium text-suave'
  const tarjeta = 'mt-4 rounded-3xl border border-borde bg-tarjeta p-5'

  if (!cargado && !error) return <p className="text-suave">Cargando...</p>

  if (resultado) {
    return (
      <div>
        <h1 className="text-3xl font-extrabold">Responsiva firmada</h1>
        <p className="mt-2 text-suave">Se guardó el PDF de forma segura en tu cuenta.</p>
        <div className={`${tarjeta} space-y-3`}>
          <a
            href={resultado.url}
            target="_blank"
            rel="noreferrer"
            className="block rounded-2xl bg-primario py-4 text-center text-lg font-semibold text-sobre-primario"
          >
            Ver PDF
          </a>
          {puedeCompartir && (
            <button
              onClick={compartir}
              className="w-full rounded-2xl border border-borde py-4 text-lg font-semibold"
            >
              Compartir PDF
            </button>
          )}
          {resultado.hash && (
            <p className="break-all text-xs text-suave">Huella del documento (SHA-256): {resultado.hash}</p>
          )}
        </div>
        <Link to="/tatuajes" className="mt-4 inline-block font-semibold underline">
          Volver al seguimiento
        </Link>
      </div>
    )
  }

  return (
    <div>
      <Link to="/tatuajes" className="text-sm font-medium">
        ‹ Seguimiento
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold">Responsiva</h1>

      {usaTextoBase && (
        <p className="mt-3 rounded-2xl border border-borde bg-tarjeta p-3 text-sm text-suave">
          Estás usando el texto base. Antes de usarlo con clientes reales, que un abogado lo revise y
          ajústalo en Ajustes.
        </p>
      )}

      {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

      {firmadas.length > 0 && (
        <div className={tarjeta}>
          <h2 className="font-bold">Ya firmadas</h2>
          <div className="mt-3 space-y-2">
            {firmadas.map((f) => (
              <div key={f.id} className="flex items-center justify-between">
                <span className="text-sm">{fechaCorta(f.firmada_en)}</span>
                {f.url ? (
                  <a href={f.url} target="_blank" rel="noreferrer" className="text-sm font-semibold underline">
                    Ver PDF
                  </a>
                ) : (
                  <span className="text-sm text-suave">No disponible</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={firmar}>
        <div className={`${tarjeta} space-y-4`}>
          <h2 className="font-bold">Datos del cliente</h2>
          <label className="block">
            <span className={etiqueta}>Nombre completo</span>
            <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={etiqueta}>Fecha de nacimiento</span>
              <input
                className={campo}
                type="date"
                value={nacimiento}
                onChange={(e) => setNacimiento(e.target.value)}
                required
              />
            </label>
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
          </div>
        </div>

        <div className={`${tarjeta} space-y-4`}>
          <h2 className="font-bold">Tatuaje</h2>
          <label className="block">
            <span className={etiqueta}>Descripción</span>
            <input className={campo} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </label>
          <label className="block">
            <span className={etiqueta}>Zona del cuerpo</span>
            <input
              className={campo}
              placeholder="Antebrazo izquierdo"
              value={zona}
              onChange={(e) => setZona(e.target.value)}
              required
            />
          </label>
        </div>

        <div className={`${tarjeta} space-y-5`}>
          <h2 className="font-bold">Cuestionario de salud</h2>
          {PREGUNTAS.map((pregunta, i) => (
            <div key={pregunta}>
              <p className="text-sm font-medium">
                {i + 1}. {pregunta}
              </p>
              <div className="mt-2 flex gap-2">
                {(['Sí', 'No'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => cambiar(i, { r: op })}
                    className={`flex-1 rounded-xl py-2 font-semibold ${
                      respuesta(i).r === op
                        ? 'bg-primario text-sobre-primario'
                        : 'border border-borde bg-tarjeta'
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
              {respuesta(i).r === 'Sí' && (
                <input
                  className={`${campo} mt-2`}
                  placeholder="¿Cuál? Da más detalles"
                  value={respuesta(i).d}
                  onChange={(e) => cambiar(i, { d: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>

        <div className={tarjeta}>
          <h2 className="font-bold">Texto de la responsiva</h2>
          <div className="mt-3 max-h-64 overflow-y-auto whitespace-pre-line rounded-2xl border border-borde p-4 text-sm">
            {textoFinal}
          </div>

          <label className="mt-4 flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0"
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
            />
            <span className="text-sm">He leído y acepto esta responsiva.</span>
          </label>
          <label className="mt-3 flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0"
              checked={fotos}
              onChange={(e) => setFotos(e.target.checked)}
            />
            <span className="text-sm">Autorizo el uso de fotos de mi tatuaje en redes sociales (opcional).</span>
          </label>
        </div>

        <div className={tarjeta}>
          <h2 className="font-bold">Firma del cliente</h2>
          <p className="mb-3 text-sm text-suave">Firma con el dedo o con el Apple Pencil dentro del recuadro.</p>
          <Firma key={firmaKey} onCambio={setFirma} />
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="mt-5 w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
        >
          {guardando ? 'Generando PDF...' : 'Firmar y generar PDF'}
        </button>
        <button
          type="button"
          onClick={() => {
            setFirma(null)
            setFirmaKey((k) => k + 1)
          }}
          className="mt-3 w-full text-sm font-semibold underline"
        >
          Limpiar firma
        </button>
      </form>
    </div>
  )
}
