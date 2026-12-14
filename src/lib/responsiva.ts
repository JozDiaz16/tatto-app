// TEXTO BASE DE EJEMPLO: debe ser revisado por un abogado antes de usarse con clientes reales.
// Cada tatuador puede cambiarlo en Ajustes. {cliente} y {tatuador} se reemplazan solos.
export const TEXTO_BASE = `Yo, {cliente}, declaro bajo protesta de decir verdad que:

1. Soy mayor de 18 años y los datos que proporciono en este documento son verdaderos.

2. He respondido con sinceridad el cuestionario de salud. Entiendo que ocultar información puede poner en riesgo mi salud y el resultado del tatuaje, y libero a {tatuador} de responsabilidad por complicaciones derivadas de información que no haya declarado.

3. No me encuentro bajo los efectos del alcohol ni de drogas, y no he tomado medicamentos que alteren la coagulación sin informarlo.

4. Entiendo que un tatuaje es una modificación permanente de la piel. Su eliminación completa puede ser imposible, costosa y dejar marcas.

5. Conozco los riesgos del procedimiento, entre ellos: dolor, enrojecimiento e inflamación, sangrado, infección, reacciones alérgicas a las tintas o a otros materiales, mala cicatrización y diferencias de color o de trazo respecto al diseño original.

6. Se me explicó que la cicatrización depende de seguir los cuidados posteriores. Recibiré las indicaciones de cuidado y me comprometo a seguirlas; no hacerlo puede afectar el resultado y no es responsabilidad de {tatuador}.

7. Revisé y aprobé el diseño, el tamaño y la ubicación del tatuaje antes de iniciar. Entiendo que, una vez iniciado, no se puede deshacer.

8. Se usarán agujas y materiales nuevos, estériles y de un solo uso, y se aplicarán medidas de higiene durante el procedimiento.

9. Los retoques, el anticipo y las cancelaciones se rigen por lo que acordé con {tatuador} antes de la cita.

10. Autorizo el tratamiento de mis datos personales y de salud únicamente para la prestación del servicio, el seguimiento del tatuaje y el cumplimiento de obligaciones legales. Puedo solicitar acceso, corrección o eliminación de mis datos conforme al aviso de privacidad que se me entregó.

11. Firmo este documento de manera voluntaria, después de haber leído y entendido su contenido y de haber resuelto mis dudas.`

export const PREGUNTAS = [
  '¿Estás embarazada o en periodo de lactancia?',
  '¿Tienes diabetes?',
  '¿Tienes problemas de coagulación o tomas anticoagulantes?',
  '¿Tienes hepatitis, VIH u otra enfermedad infecciosa?',
  '¿Tienes problemas del corazón o epilepsia?',
  '¿Tienes alergias (látex, anestésicos, tintas, metales, medicamentos)?',
  '¿Tiendes a formar queloides o cicatrizas mal?',
  '¿Tienes alguna enfermedad de la piel en la zona (psoriasis, dermatitis) o quemaduras recientes?',
  '¿Tomas algún medicamento actualmente?',
  '¿Has tomado alcohol, drogas o aspirina en las últimas 24 horas?',
  '¿Te has desmayado o mareado antes al ver sangre o agujas?',
]

export type RespuestaSalud = { pregunta: string; respuesta: 'Sí' | 'No'; detalle: string }

export type DatosPdf = {
  folio: string
  tatuador: string
  firmadaEn: Date
  cliente: { nombre: string; telefono: string; nacimiento: string; edad: number }
  tatuaje: { descripcion: string; zona: string }
  salud: RespuestaSalud[]
  autorizaFotos: boolean
  texto: string
  firmaPng: string
}

// El PDF usa tipografía estándar: se quitan emojis y símbolos que no soporta
const limpiar = (t: string) =>
  t
    .replace(/[\u2000-\u200B\u202F\u205F]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\n\u0020-\u00FF]/g, '')

// jsPDF pesa bastante: se descarga solo cuando se genera la primera responsiva
export async function generarPdf(d: DatosPdf): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const margen = 18
  const util = ancho - margen * 2
  let y = margen

  const espacio = (h: number) => {
    if (y + h > alto - margen) {
      doc.addPage()
      y = margen
    }
  }

  const linea = (t: string, tam = 10, negrita = false) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal')
    doc.setFontSize(tam)
    const partes = doc.splitTextToSize(limpiar(t), util) as string[]
    for (const p of partes) {
      espacio(5)
      doc.text(p, margen, y)
      y += 5
    }
  }

  const seccion = (t: string) => {
    y += 3
    espacio(12)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text(limpiar(t), margen, y)
    y += 6
  }

  const fechaHora = d.firmadaEn.toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('RESPONSIVA Y CONSENTIMIENTO INFORMADO', margen, y)
  y += 8
  linea(`Tatuador: ${d.tatuador}`)
  linea(`Fecha y hora de firma: ${fechaHora}`)
  linea(`Folio: ${d.folio}`)

  seccion('Datos del cliente')
  linea(`Nombre: ${d.cliente.nombre}`)
  linea(`Fecha de nacimiento: ${d.cliente.nacimiento} (${d.cliente.edad} años)`)
  linea(`Teléfono: ${d.cliente.telefono || 'No indicado'}`)

  seccion('Tatuaje')
  linea(`Descripción: ${d.tatuaje.descripcion || 'No indicada'}`)
  linea(`Zona del cuerpo: ${d.tatuaje.zona}`)

  seccion('Cuestionario de salud')
  d.salud.forEach((s, i) => {
    linea(`${i + 1}. ${s.pregunta}  ->  ${s.respuesta}${s.detalle ? ` (${s.detalle})` : ''}`)
  })

  seccion('Responsiva')
  for (const parrafo of d.texto.split('\n')) {
    if (parrafo.trim() === '') {
      y += 2
      continue
    }
    linea(parrafo)
  }

  y += 3
  linea(`Autorizo el uso de fotos de mi tatuaje en redes sociales: ${d.autorizaFotos ? 'Sí' : 'No'}`, 10, true)

  // Firma
  const props = doc.getImageProperties(d.firmaPng)
  const anchoFirma = 70
  const altoFirma = Math.min(35, (anchoFirma * props.height) / props.width)
  espacio(altoFirma + 22)
  y += 4
  doc.addImage(d.firmaPng, 'PNG', margen, y, anchoFirma, altoFirma)
  y += altoFirma + 1
  doc.setDrawColor(0)
  doc.line(margen, y, margen + anchoFirma + 10, y)
  y += 5
  linea(d.cliente.nombre, 10, true)
  linea(`Firmado digitalmente el ${fechaHora}`, 9)

  // Pie de página
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(`Folio ${d.folio}  -  Página ${i} de ${total}`, margen, alto - 8)
  }

  return doc.output('blob')
}

// Huella SHA-256 del PDF (solo disponible en https o localhost)
export async function sha256(blob: Blob): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null
  const hash = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Identificador único (funciona también en http, por ejemplo al probar desde el celular)
export function nuevoId(): string {
  const b = new Uint8Array(16)
  globalThis.crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
