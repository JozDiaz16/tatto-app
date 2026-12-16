import { CABECERA, CABECERA_ASPECTO } from './cofeprisCabecera'
import { autorizacionParrafos, cartaParrafos, cuestionarioLineas } from './cofepris'
import type { DatosCofepris, Parrafo } from './cofepris'

// Quita emojis y símbolos que la tipografía estándar del PDF no soporta
const limpiar = (t: string) =>
  t
    .replace(/[\u2000-\u200B\u202F\u205F]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\n\u0020-\u00FF]/g, '')

type Item = { w: string; v: boolean; sp: boolean; g: number }

// Genera UN solo PDF: Carta de consentimiento + Cuestionario (+ Autorización si el cliente es menor)
export async function generarPdf(d: DatosCofepris): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const mx = 22
  const util = ancho - mx * 2
  const tam = 11
  const salto = 6.2

  function encabezado(titulo: string): number {
    const h = util / CABECERA_ASPECTO
    doc.addImage(CABECERA, 'JPEG', mx, 10, util, h)
    const y = 10 + h + 9
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text(titulo, ancho / 2, y, { align: 'center' })
    return y + 12
  }

  // Párrafo con texto normal y valores llenados (en negrita y subrayados)
  function parrafo(tokens: Parrafo, y: number, despues = 3.5): number {
    const items: Item[] = []
    for (const tk of tokens) {
      for (const parte of limpiar(tk.t).split(/(\s+)/)) {
        if (parte === '') continue
        if (/^\s+$/.test(parte)) {
          if (items.length) items[items.length - 1].sp = true
        } else {
          items.push({ w: parte, v: !!tk.v, sp: false, g: 0 })
        }
      }
      if (tk.g && items.length) items[items.length - 1].g += tk.g
    }

    doc.setFontSize(tam)
    doc.setFont('helvetica', 'normal')
    const espacio = doc.getTextWidth(' ')
    let x = mx
    items.forEach((it, i) => {
      doc.setFont('helvetica', it.v ? 'bold' : 'normal')
      const w = doc.getTextWidth(it.w)
      if (x + w > mx + util && x > mx) {
        x = mx
        y += salto
      }
      doc.text(it.w, x, y)
      if (it.v) {
        const continua = it.sp && items[i + 1]?.v
        doc.setLineWidth(0.2)
        doc.line(x, y + 0.9, x + w + (continua ? espacio : 0), y + 0.9)
      }
      x += w + (it.sp ? espacio : 0) + it.g
    })
    return y + salto + despues
  }

  function firma(img: string, nombre: string, titulo: string, cx: number, y: number, anchoLinea = 70) {
    const p = doc.getImageProperties(img)
    const escala = Math.min((anchoLinea - 10) / p.width, 16 / p.height)
    const w = p.width * escala
    const h = p.height * escala
    doc.addImage(img, 'PNG', cx - w / 2, y - h, w, h)
    doc.setLineWidth(0.3)
    doc.line(cx - anchoLinea / 2, y + 1, cx + anchoLinea / 2, y + 1)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    const nombreAjustado = doc.splitTextToSize(limpiar(nombre), anchoLinea) as string[]
    doc.text(nombreAjustado[0] ?? '', cx, y + 5.5, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(tam)
    let yy = y + 11
    if (titulo) {
      doc.text(titulo, cx, yy, { align: 'center' })
      yy += 5.5
    }
    doc.text('Nombre y Firma', cx, yy, { align: 'center' })
  }

  const izq = mx + util * 0.25
  const der = mx + util * 0.75
  const centro = ancho / 2
  const fechaHora = d.fecha.toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })

  // ---------- 1) Carta de consentimiento informado ----------
  let y = encabezado('CARTA DE CONSENTIMIENTO INFORMADO')
  const procedimiento = d.procedimiento
  for (const p of cartaParrafos({
    fecha: d.fecha,
    nombre: d.cliente.nombre,
    idTipo: d.cliente.idTipo,
    idOtro: d.cliente.idOtro,
    domicilio: d.cliente.domicilio,
    explicador: d.explicador,
    procedimiento,
  })) {
    y = parrafo(p, y)
  }
  y = Math.max(y + 18, 195)
  firma(d.firmas.cliente, d.cliente.nombre, 'CLIENTE', izq, y)
  firma(d.firmas.prestador, d.prestador, 'PRESTADOR DE SERVICIO', der, y)
  firma(d.firmas.testigo, d.testigo, 'TESTIGO', centro, y + 42)

  // ---------- 2) Cuestionario ----------
  doc.addPage()
  y = encabezado('CUESTIONARIO')
  for (const l of cuestionarioLineas({
    nombre: d.cliente.nombre,
    edad: d.cliente.edad,
    genero: d.cliente.genero,
    r: d.cuestionario,
  })) {
    y = parrafo(l, y, 2.5)
  }
  y = Math.max(y + 12, 222)
  firma(d.firmas.cliente, d.cliente.nombre, '', mx + 42, y)
  parrafo([{ t: 'Fecha: ' }, { t: d.fecha.toLocaleDateString('es-MX', { dateStyle: 'long' }), v: true }], y + 24, 0)

  // ---------- 3) Autorización (solo si el cliente es menor de edad) ----------
  if (d.tutor && d.firmas.tutor) {
    doc.addPage()
    y = encabezado('AUTORIZACIÓN')
    for (const p of autorizacionParrafos({
      fecha: d.fecha,
      nombre: d.tutor.nombre,
      idTipo: d.tutor.idTipo,
      idOtro: d.tutor.idOtro,
      domicilio: d.tutor.domicilio,
      caracter: d.tutor.caracter,
      parentesco: d.tutor.parentesco,
      procedimiento,
      explicador: d.explicador,
    })) {
      y = parrafo(p, y)
    }
    y = Math.max(y + 18, 160)
    firma(d.firmas.testigo, d.testigo, 'Testigo', izq, y)
    firma(d.firmas.prestador, d.prestador, 'Prestador de Servicio', der, y)
    firma(d.firmas.tutor, d.tutor.nombre, 'Padre o Tutor', centro, y + 42)
  }

  // ---------- Pie de página ----------
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(110)
    doc.text(
      `Folio ${d.folio}  -  Firmado electrónicamente el ${fechaHora}  -  Página ${i} de ${total}`,
      ancho / 2,
      alto - 8,
      { align: 'center' }
    )
    doc.setTextColor(0)
  }

  return doc.output('blob')
}
