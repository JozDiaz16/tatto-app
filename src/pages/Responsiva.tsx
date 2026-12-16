import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fechaCorta } from '../lib/formato'
import { edadDe } from '../lib/clientes'
import Firma from '../components/Firma'
import { descargarDataUrl, nuevoId, sha256 } from '../lib/responsiva'
import {
  autorizacionParrafos,
  cartaParrafos,
  faltanRespuestas,
  respuestasVacias,
  tokensATexto,
} from '../lib/cofepris'
import type { Respuestas, Si, TipoId } from '../lib/cofepris'

type Firmada = { id: string; firmada_en: string; url: string | null }

type FilaTatuaje = {
  client_id: string
  idea: string | null
  clients: { nombre: string; telefono: string | null; fecha_nacimiento: string | null } | null
}

const campo =
  'w-full min-w-0 rounded-2xl border border-borde bg-tarjeta px-4 py-3 text-base outline-none focus:border-texto'
const etiqueta = 'mb-1 block text-sm font-medium text-suave'
const tarjeta = 'mt-4 rounded-3xl border border-borde bg-tarjeta p-5'

function SiNo({ valor, onCambio }: { valor: Si; onCambio: (v: Si) => void }) {
  return (
    <div className="flex shrink-0 gap-2">
      {(['SI', 'NO'] as const).map((op) => (
        <button
          key={op}
          type="button"
          onClick={() => onCambio(op)}
          className={`w-14 rounded-xl py-2 text-sm font-semibold ${
            valor === op ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
          }`}
        >
          {op}
        </button>
      ))}
    </div>
  )
}

function Fila({ texto, valor, onCambio }: { texto: string; valor: Si; onCambio: (v: Si) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{texto}</span>
      <SiNo valor={valor} onCambio={onCambio} />
    </div>
  )
}

function SelectorId(props: {
  tipo: TipoId
  otro: string
  domicilio: string
  onTipo: (t: TipoId) => void
  onOtro: (v: string) => void
  onDomicilio: (v: string) => void
}) {
  const opciones: [TipoId, string][] = [
    ['INE', 'INE / IFE'],
    ['Pasaporte', 'Pasaporte'],
    ['Otro', 'Otro'],
  ]
  return (
    <div className="space-y-3">
      <div>
        <span className={etiqueta}>Se identifica con</span>
        <div className="flex gap-2">
          {opciones.map(([clave, texto]) => (
            <button
              key={clave}
              type="button"
              onClick={() => props.onTipo(clave)}
              className={`flex-1 rounded-xl py-2 text-sm font-semibold ${
                props.tipo === clave ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
              }`}
            >
              {texto}
            </button>
          ))}
        </div>
      </div>
      {props.tipo === 'Otro' && (
        <input
          className={campo}
          placeholder="Especifique"
          value={props.otro}
          onChange={(e) => props.onOtro(e.target.value)}
        />
      )}
      <label className="block">
        <span className={etiqueta}>Domicilio</span>
        <input className={campo} value={props.domicilio} onChange={(e) => props.onDomicilio(e.target.value)} />
      </label>
    </div>
  )
}

export default function Responsiva() {
  const { id: tattooId } = useParams()

  const [cargado, setCargado] = useState(false)
  const [clienteId, setClienteId] = useState('')
  const [prestador, setPrestador] = useState('')
  const [prestadorGuardado, setPrestadorGuardado] = useState<string | null>(null)
  const [testigoGuardado, setTestigoGuardado] = useState<{ nombre: string; firma: string } | null>(null)
  const [firmadas, setFirmadas] = useState<Firmada[]>([])

  // Cliente
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [nacimiento, setNacimiento] = useState('')
  const [genero, setGenero] = useState<'' | 'Fem' | 'Masc'>('')
  const [idTipo, setIdTipo] = useState<TipoId>('INE')
  const [idOtro, setIdOtro] = useState('')
  const [domicilio, setDomicilio] = useState('')
  // Procedimiento
  const [descripcion, setDescripcion] = useState('')
  const [zona, setZona] = useState('')
  const [explicador, setExplicador] = useState('')
  // Cuestionario
  const [r, setR] = useState<Respuestas>(respuestasVacias)
  // Tutor (solo menores)
  const [tutorNombre, setTutorNombre] = useState('')
  const [tutorIdTipo, setTutorIdTipo] = useState<TipoId>('INE')
  const [tutorIdOtro, setTutorIdOtro] = useState('')
  const [tutorDomicilio, setTutorDomicilio] = useState('')
  const [tutorCaracter, setTutorCaracter] = useState('')
  const [tutorParentesco, setTutorParentesco] = useState('')
  // Lectura y firmas
  const [acepta, setAcepta] = useState(false)
  const [firmaCliente, setFirmaCliente] = useState<string | null>(null)
  const [firmaTutor, setFirmaTutor] = useState<string | null>(null)
  const [usarPrestadorGuardado, setUsarPrestadorGuardado] = useState(true)
  const [firmaPrestadorNueva, setFirmaPrestadorNueva] = useState<string | null>(null)
  const [usarTestigoGuardado, setUsarTestigoGuardado] = useState(true)
  const [testigoNombreNuevo, setTestigoNombreNuevo] = useState('')
  const [firmaTestigoNueva, setFirmaTestigoNueva] = useState<string | null>(null)

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState<{ blob: Blob; url: string; hash: string | null; paginas: number } | null>(
    null
  )

  const cargar = useCallback(async () => {
    if (!tattooId) return
    const [t, p, w] = await Promise.all([
      supabase
        .from('tattoos')
        .select('client_id, idea, clients(nombre, telefono, fecha_nacimiento)')
        .eq('id', tattooId)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('nombre, firma_prestador_path, testigo_nombre, testigo_firma_path')
        .maybeSingle(),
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
      setNombre((x) => x || fila.clients?.nombre || '')
      setTelefono((x) => x || fila.clients?.telefono || '')
      setNacimiento((x) => x || fila.clients?.fecha_nacimiento || '')
      setDescripcion((x) => x || fila.idea || '')
    }

    const nombrePrestador: string = p.data?.nombre ?? ''
    setPrestador(nombrePrestador)
    setExplicador((x) => x || nombrePrestador)
    if (p.data?.firma_prestador_path) setPrestadorGuardado(await descargarDataUrl(p.data.firma_prestador_path))
    if (p.data?.testigo_nombre && p.data?.testigo_firma_path) {
      const f = await descargarDataUrl(p.data.testigo_firma_path)
      if (f) setTestigoGuardado({ nombre: p.data.testigo_nombre, firma: f })
    }

    const filas = (w.data ?? []) as { id: string; firmada_en: string; pdf_path: string }[]
    const urls: Record<string, string> = {}
    if (filas.length) {
      const { data } = await supabase.storage.from('responsivas').createSignedUrls(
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

  const poner = <K extends keyof Respuestas>(k: K, v: Respuestas[K]) => setR((a) => ({ ...a, [k]: v }))

  const edad = nacimiento ? edadDe(nacimiento) : null
  const esMenor = edad !== null && edad < 18
  const procedimiento = [
    'Tatuaje',
    descripcion.trim() && `: ${descripcion.trim()}`,
    zona.trim() && `, en ${zona.trim()}`,
  ]
    .filter(Boolean)
    .join('')

  const ahora = new Date()
  const textoCarta = cartaParrafos({
    fecha: ahora,
    nombre,
    idTipo,
    idOtro,
    domicilio,
    explicador,
    procedimiento,
  }).map(tokensATexto)
  const textoAutorizacion = autorizacionParrafos({
    fecha: ahora,
    nombre: tutorNombre,
    idTipo: tutorIdTipo,
    idOtro: tutorIdOtro,
    domicilio: tutorDomicilio,
    caracter: tutorCaracter,
    parentesco: tutorParentesco,
    procedimiento,
    explicador,
  }).map(tokensATexto)

  async function firmar(e: FormEvent) {
    e.preventDefault()
    setError('')

    const usaPrestador = !!prestadorGuardado && usarPrestadorGuardado
    const usaTestigo = !!testigoGuardado && usarTestigoGuardado
    const firmaPrestador = usaPrestador ? prestadorGuardado : firmaPrestadorNueva
    const testigoNombre = usaTestigo && testigoGuardado ? testigoGuardado.nombre : testigoNombreNuevo.trim()
    const firmaTestigo = usaTestigo && testigoGuardado ? testigoGuardado.firma : firmaTestigoNueva

    if (!nombre.trim()) return setError('Falta el nombre del cliente.')
    if (!nacimiento || edad === null) return setError('Falta la fecha de nacimiento.')
    if (!genero) return setError('Elige el género del cliente (Fem. o Masc.).')
    if (!domicilio.trim()) return setError('Falta el domicilio del cliente.')
    if (idTipo === 'Otro' && !idOtro.trim()) return setError('Especifica con qué se identifica el cliente.')
    if (!zona.trim()) return setError('Falta la zona del cuerpo.')
    if (!explicador.trim()) return setError('Falta el nombre de quien explicó los riesgos.')
    if (!prestador.trim()) return setError('Escribe tu nombre en Ajustes antes de generar responsivas.')
    if (faltanRespuestas(r)) return setError('Responde todas las preguntas del cuestionario (SI / NO).')
    if (r.medicamento === 'SI' && !r.medicamentoCual.trim()) return setError('Escribe qué medicamento toma.')
    if (esMenor) {
      if (!tutorNombre.trim() || !tutorDomicilio.trim() || !tutorCaracter.trim() || !tutorParentesco.trim())
        return setError('Completa los datos del padre, madre o tutor.')
      if (tutorIdTipo === 'Otro' && !tutorIdOtro.trim()) return setError('Especifica con qué se identifica el tutor.')
      if (!firmaTutor) return setError('Falta la firma del padre, madre o tutor.')
    }
    if (!acepta) return setError('El cliente debe confirmar que leyó la carta.')
    if (!firmaCliente) return setError('Falta la firma del cliente.')
    if (!firmaPrestador) return setError('Falta tu firma como prestador de servicio.')
    if (!testigoNombre) return setError('Falta el nombre del testigo.')
    if (!firmaTestigo) return setError('Falta la firma del testigo.')

    setGuardando(true)
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user?.id
    if (!uid) {
      setError('Tu sesión expiró. Vuelve a entrar.')
      setGuardando(false)
      return
    }

    const fecha = new Date()
    const folio = nuevoId()
    const tutor = esMenor
      ? {
          nombre: tutorNombre.trim(),
          idTipo: tutorIdTipo,
          idOtro: tutorIdOtro.trim(),
          domicilio: tutorDomicilio.trim(),
          caracter: tutorCaracter.trim(),
          parentesco: tutorParentesco.trim(),
        }
      : null

    // El generador de PDF (con jsPDF y el encabezado oficial) se descarga solo al firmar
    const { generarPdf } = await import('../lib/pdfCofepris')
    const pdf = await generarPdf({
      folio,
      fecha,
      cliente: {
        nombre: nombre.trim(),
        edad,
        genero,
        idTipo,
        idOtro: idOtro.trim(),
        domicilio: domicilio.trim(),
      },
      procedimiento,
      explicador: explicador.trim(),
      cuestionario: r,
      tutor,
      prestador: prestador.trim(),
      testigo: testigoNombre,
      firmas: { cliente: firmaCliente, prestador: firmaPrestador, testigo: firmaTestigo, tutor: firmaTutor },
    })
    const hash = await sha256(pdf)

    const rutaPdf = `${uid}/${folio}.pdf`
    const rutaFirma = `${uid}/${folio}-firma.png`
    const rutaFirmaTutor = tutor && firmaTutor ? `${uid}/${folio}-tutor.png` : null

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
      .upload(rutaFirma, await (await fetch(firmaCliente)).blob(), { contentType: 'image/png' })
    if (subidaFirma.error) {
      setError(`No se pudo guardar la firma: ${subidaFirma.error.message}`)
      setGuardando(false)
      return
    }
    if (rutaFirmaTutor && firmaTutor) {
      await supabase.storage
        .from('responsivas')
        .upload(rutaFirmaTutor, await (await fetch(firmaTutor)).blob(), { contentType: 'image/png' })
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
      respuestas_salud: {
        formato: 'cofepris',
        cliente: { nombre: nombre.trim(), edad, genero, idTipo, idOtro: idOtro.trim(), domicilio: domicilio.trim() },
        procedimiento,
        explicador: explicador.trim(),
        cuestionario: r,
        tutor,
        testigo: testigoNombre,
        firma_tutor_path: rutaFirmaTutor,
      },
      firma_path: rutaFirma,
      pdf_path: rutaPdf,
      firmada_en: fecha.toISOString(),
      texto: `COFEPRIS: Carta de consentimiento informado + Cuestionario${esMenor ? ' + Autorización (menor de edad)' : ''}`,
      pdf_sha256: hash,
      autoriza_fotos: false,
    })
    if (errInsert) {
      setError(errInsert.message)
      setGuardando(false)
      return
    }

    setResultado({ blob: pdf, url: URL.createObjectURL(pdf), hash, paginas: esMenor ? 3 : 2 })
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

  if (!cargado && !error) return <p className="text-suave">Cargando...</p>

  if (resultado) {
    return (
      <div>
        <h1 className="text-3xl font-extrabold">Responsiva firmada</h1>
        <p className="mt-2 text-suave">
          Se guardó el PDF de {resultado.paginas} páginas ({resultado.paginas === 3 ? 'carta, cuestionario y autorización' : 'carta y cuestionario'}) de forma segura en tu cuenta.
        </p>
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
            <button onClick={compartir} className="w-full rounded-2xl border border-borde py-4 text-lg font-semibold">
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
      <h1 className="mt-3 text-3xl font-extrabold">Responsiva COFEPRIS</h1>
      <p className="mt-1 text-sm text-suave">
        Carta de consentimiento informado y cuestionario{esMenor ? ', más la autorización del padre o tutor' : ''}.
      </p>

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
          {edad !== null && (
            <p className="text-sm text-suave">
              {edad} años{esMenor && ' · Es menor de edad: se agrega la autorización del padre, madre o tutor.'}
            </p>
          )}
          <div>
            <span className={etiqueta}>Género</span>
            <div className="flex gap-2">
              {(
                [
                  ['Fem', 'Fem.'],
                  ['Masc', 'Masc.'],
                ] as const
              ).map(([clave, texto]) => (
                <button
                  key={clave}
                  type="button"
                  onClick={() => {
                    setGenero(clave)
                    if (clave === 'Masc' && r.embarazo === '') poner('embarazo', 'NO')
                  }}
                  className={`flex-1 rounded-xl py-2 text-sm font-semibold ${
                    genero === clave ? 'bg-primario text-sobre-primario' : 'border border-borde bg-tarjeta'
                  }`}
                >
                  {texto}
                </button>
              ))}
            </div>
          </div>
          <SelectorId
            tipo={idTipo}
            otro={idOtro}
            domicilio={domicilio}
            onTipo={setIdTipo}
            onOtro={setIdOtro}
            onDomicilio={setDomicilio}
          />
        </div>

        <div className={`${tarjeta} space-y-4`}>
          <h2 className="font-bold">Procedimiento</h2>
          <label className="block">
            <span className={etiqueta}>Descripción del tatuaje</span>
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
          <label className="block">
            <span className={etiqueta}>Quien explicó los riesgos (el C.)</span>
            <input className={campo} value={explicador} onChange={(e) => setExplicador(e.target.value)} required />
          </label>
        </div>

        <div className={`${tarjeta} space-y-4`}>
          <h2 className="font-bold">Cuestionario</h2>
          <Fila texto="1.- ¿Le han practicado algún tatuaje, perforación o micro pigmentación?" valor={r.q1} onCambio={(v) => poner('q1', v)} />
          <Fila texto="2.- ¿Le han realizado algún procedimiento dental (endodoncia)?" valor={r.q2} onCambio={(v) => poner('q2', v)} />
          <Fila texto="3.- ¿Le han realizado alguna transfusión sanguínea en los últimos seis meses?" valor={r.q3} onCambio={(v) => poner('q3', v)} />

          <p className="pt-2 text-sm font-semibold">4.- Antecedentes de enfermedades:</p>
          <Fila texto="Diabetes" valor={r.diabetes} onCambio={(v) => poner('diabetes', v)} />
          <Fila texto="Cicatriz queloide" valor={r.queloide} onCambio={(v) => poner('queloide', v)} />
          <Fila texto="Cáncer" valor={r.cancer} onCambio={(v) => poner('cancer', v)} />
          <Fila texto="Hipertensión" valor={r.hipertension} onCambio={(v) => poner('hipertension', v)} />
          <Fila texto="Epilepsia" valor={r.epilepsia} onCambio={(v) => poner('epilepsia', v)} />
          <Fila texto="Hemofilia" valor={r.hemofilia} onCambio={(v) => poner('hemofilia', v)} />

          <p className="pt-2 text-sm font-semibold">5.- Antecedentes de enfermedades transmisibles:</p>
          <Fila texto="Hepatitis" valor={r.hepatitis} onCambio={(v) => poner('hepatitis', v)} />
          <Fila texto="VIH" valor={r.vih} onCambio={(v) => poner('vih', v)} />
          <Fila texto="Gonorrea" valor={r.gonorrea} onCambio={(v) => poner('gonorrea', v)} />
          <Fila texto="Sífilis" valor={r.sifilis} onCambio={(v) => poner('sifilis', v)} />
          <Fila texto="Chancro" valor={r.chancro} onCambio={(v) => poner('chancro', v)} />

          <p className="pt-2 text-sm font-semibold">6.- ¿Padece alguna alergia a...?</p>
          <Fila texto="Sustancias" valor={r.alergiaSustancias} onCambio={(v) => poner('alergiaSustancias', v)} />
          <Fila texto="Alimentos" valor={r.alergiaAlimentos} onCambio={(v) => poner('alergiaAlimentos', v)} />
          <Fila texto="Medicamentos" valor={r.alergiaMedicamentos} onCambio={(v) => poner('alergiaMedicamentos', v)} />
          <Fila texto="Anestésicos" valor={r.alergiaAnestesicos} onCambio={(v) => poner('alergiaAnestesicos', v)} />
          <label className="block">
            <span className={etiqueta}>u otros. Especifique (opcional)</span>
            <input className={campo} value={r.alergiaOtros} onChange={(e) => poner('alergiaOtros', e.target.value)} />
          </label>

          <Fila texto="7.- ¿Actualmente toma algún medicamento?" valor={r.medicamento} onCambio={(v) => poner('medicamento', v)} />
          {r.medicamento === 'SI' && (
            <input
              className={campo}
              placeholder="¿Cuál?"
              value={r.medicamentoCual}
              onChange={(e) => poner('medicamentoCual', e.target.value)}
            />
          )}
          <Fila texto="8.- ¿Consume alguna droga?" valor={r.droga} onCambio={(v) => poner('droga', v)} />
          <Fila texto="9.- ¿Le han realizado alguna intervención quirúrgica en los últimos seis meses?" valor={r.cirugia} onCambio={(v) => poner('cirugia', v)} />
          {r.cirugia === 'SI' && (
            <input
              className={campo}
              placeholder="¿Cuál? (opcional)"
              value={r.cirugiaDetalle}
              onChange={(e) => poner('cirugiaDetalle', e.target.value)}
            />
          )}
          <Fila texto="10.- ¿Ha tomado alimentos en las últimas 4 horas?" valor={r.alimentos} onCambio={(v) => poner('alimentos', v)} />
          <Fila texto="11.- ¿Ha ingerido bebidas alcohólicas en las últimas 8 horas?" valor={r.alcohol} onCambio={(v) => poner('alcohol', v)} />
          <Fila texto="12.- ¿Está embarazada o en periodo de lactancia?" valor={r.embarazo} onCambio={(v) => poner('embarazo', v)} />
        </div>

        {esMenor && (
          <div className={`${tarjeta} space-y-4`}>
            <h2 className="font-bold">Autorización: padre, madre o tutor</h2>
            <label className="block">
              <span className={etiqueta}>Nombre completo del padre, madre o tutor</span>
              <input className={campo} value={tutorNombre} onChange={(e) => setTutorNombre(e.target.value)} />
            </label>
            <SelectorId
              tipo={tutorIdTipo}
              otro={tutorIdOtro}
              domicilio={tutorDomicilio}
              onTipo={setTutorIdTipo}
              onOtro={setTutorIdOtro}
              onDomicilio={setTutorDomicilio}
            />
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={etiqueta}>En su carácter de</span>
                <input
                  className={campo}
                  placeholder="Padre, madre, tutor"
                  value={tutorCaracter}
                  onChange={(e) => setTutorCaracter(e.target.value)}
                />
              </label>
              <label>
                <span className={etiqueta}>Del cual es</span>
                <input
                  className={campo}
                  placeholder="Parentesco"
                  value={tutorParentesco}
                  onChange={(e) => setTutorParentesco(e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        <div className={tarjeta}>
          <h2 className="font-bold">Lectura antes de firmar</h2>
          <div className="mt-3 max-h-72 space-y-3 overflow-y-auto rounded-2xl border border-borde p-4 text-sm">
            <p className="font-bold">CARTA DE CONSENTIMIENTO INFORMADO</p>
            {textoCarta.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {esMenor && (
              <>
                <p className="pt-2 font-bold">AUTORIZACIÓN</p>
                {textoAutorizacion.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </>
            )}
          </div>
          <label className="mt-4 flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0"
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
            />
            <span className="text-sm">El cliente leyó y entendió la carta{esMenor ? ' y la autorización' : ''}.</span>
          </label>
        </div>

        <div className={tarjeta}>
          <h2 className="font-bold">Firmas</h2>

          <p className="mt-4 text-sm font-semibold">Cliente</p>
          <p className="mb-2 text-sm text-suave">Firma una vez; se usa en la carta y en el cuestionario.</p>
          <Firma onCambio={setFirmaCliente} />

          {esMenor && (
            <>
              <p className="mt-6 text-sm font-semibold">Padre o tutor</p>
              <div className="mt-2">
                <Firma onCambio={setFirmaTutor} />
              </div>
            </>
          )}

          <p className="mt-6 text-sm font-semibold">Prestador de servicio</p>
          {prestadorGuardado && usarPrestadorGuardado ? (
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-fondo p-3">
              <img src={prestadorGuardado} alt="Tu firma guardada" className="h-12 rounded bg-white" />
              <button
                type="button"
                onClick={() => setUsarPrestadorGuardado(false)}
                className="text-sm font-semibold underline"
              >
                Firmar de nuevo
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <Firma onCambio={setFirmaPrestadorNueva} />
              {prestadorGuardado && (
                <button
                  type="button"
                  onClick={() => setUsarPrestadorGuardado(true)}
                  className="mt-2 text-sm font-semibold underline"
                >
                  Usar mi firma guardada
                </button>
              )}
              {!prestadorGuardado && (
                <p className="mt-2 text-sm text-suave">
                  Para no firmar cada vez, guarda tu firma en{' '}
                  <Link to="/ajustes" className="font-semibold underline">
                    Ajustes
                  </Link>
                  .
                </p>
              )}
            </div>
          )}

          <p className="mt-6 text-sm font-semibold">Testigo</p>
          {testigoGuardado && usarTestigoGuardado ? (
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-fondo p-3">
              <div>
                <p className="text-sm font-semibold">{testigoGuardado.nombre}</p>
                <img src={testigoGuardado.firma} alt="Firma del testigo" className="mt-1 h-10 rounded bg-white" />
              </div>
              <button
                type="button"
                onClick={() => setUsarTestigoGuardado(false)}
                className="text-sm font-semibold underline"
              >
                Otro testigo
              </button>
            </div>
          ) : (
            <div className="mt-2 space-y-3">
              <input
                className={campo}
                placeholder="Nombre del testigo"
                value={testigoNombreNuevo}
                onChange={(e) => setTestigoNombreNuevo(e.target.value)}
              />
              <Firma onCambio={setFirmaTestigoNueva} />
              {testigoGuardado && (
                <button
                  type="button"
                  onClick={() => setUsarTestigoGuardado(true)}
                  className="text-sm font-semibold underline"
                >
                  Usar mi testigo habitual
                </button>
              )}
            </div>
          )}
        </div>

        {error && <p className="mt-4 text-sm text-peligro">{error}</p>}

        <button
          type="submit"
          disabled={guardando}
          className="mt-5 w-full rounded-2xl bg-primario py-4 text-lg font-semibold text-sobre-primario disabled:opacity-50"
        >
          {guardando ? 'Generando PDF...' : 'Firmar y generar PDF'}
        </button>
      </form>
    </div>
  )
}
