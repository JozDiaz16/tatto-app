// Formatos oficiales de COFEPRIS: Carta de consentimiento informado, Cuestionario y Autorización (menores).
// El texto va EXACTAMENTE como en los formatos originales; solo se llenan los espacios en blanco.

export type Si = '' | 'SI' | 'NO'
export type TipoId = 'INE' | 'Pasaporte' | 'Otro'

// t = texto · v = valor llenado por el cliente (se resalta y subraya) · g = espacio extra (mm) después
export type Token = { t: string; v?: boolean; g?: number }
export type Parrafo = Token[]

export const tokensATexto = (tokens: Token[]) => tokens.map((x) => x.t).join('')

const meses = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

// Un valor llenado; si está vacío se deja la línea en blanco como en el formato
const campo = (valor: string, largo = 14, g = 0): Token => ({
  t: valor.trim() || '_'.repeat(largo),
  v: !!valor.trim(),
  g,
})

const fechaTokens = (f: Date): Parrafo => [
  { t: 'Ciudad de México a, ' },
  { t: String(f.getDate()), v: true },
  { t: ' de ' },
  { t: meses[f.getMonth()], v: true },
  { t: ' de ' },
  { t: String(f.getFullYear()), v: true },
]

const identificacion = (tipo: TipoId, otro: string): Token[] => [
  { t: '( IFE / INE )', v: tipo === 'INE' },
  { t: ' ' },
  { t: '(Pasaporte)', v: tipo === 'Pasaporte' },
  { t: ' Otro: Especifique ' },
  campo(tipo === 'Otro' ? otro : '', 18),
]

// ---------------- Carta de consentimiento informado ----------------

export type CamposCarta = {
  fecha: Date
  nombre: string
  idTipo: TipoId
  idOtro: string
  domicilio: string
  explicador: string
  procedimiento: string
}

export function cartaParrafos(c: CamposCarta): Parrafo[] {
  return [
    fechaTokens(c.fecha),
    [{ t: 'Yo ' }, campo(c.nombre, 30)],
    [{ t: 'Quien me identifico con ' }, ...identificacion(c.idTipo, c.idOtro), { t: ' y con domicilio en: ' }, campo(c.domicilio, 30)],
    [{ t: 'Declaro que me ha sido explicado ampliamente por el C. ' }, campo(c.explicador, 30)],
    [
      {
        t: 'Sobre los riesgos de cicatrización, infección, inflamación, intolerancia, sangrado, presencia de secreciones, complicaciones, medidas de aseo, limpieza y cuidados a seguir en caso de que el procedimiento de: ',
      },
      campo(c.procedimiento, 30),
      {
        t: ' me ocasione alguna manifestación de intolerancia, inflamación, infección que requiera de cambiar, tratar o eliminar, así como las medidas a seguir en caso de infección.',
      },
    ],
    [
      {
        t: 'Así mismo y para el caso de los procedimientos de micropigmentación o tatuajes, estoy consciente de que los mismos son irreversibles, y en caso de disminuir la percepción de éstos, deberá ser mediante prácticas médicas realizadas por profesionales especializados.',
      },
    ],
    [
      {
        t: 'Sin perjuicio de los procedimientos que se realizaran, declaro tener plena capacidad, conciencia y lucidez, para decidir y aceptar el procedimiento de: ',
      },
      campo(c.procedimiento, 30),
      { t: ' bajo mi completa responsabilidad.' },
    ],
  ]
}

// ---------------- Autorización (solo menores de edad) ----------------

export type CamposAutorizacion = {
  fecha: Date
  nombre: string // padre, madre o tutor
  idTipo: TipoId
  idOtro: string
  domicilio: string
  caracter: string
  parentesco: string
  procedimiento: string
  explicador: string
}

export function autorizacionParrafos(c: CamposAutorizacion): Parrafo[] {
  return [
    fechaTokens(c.fecha),
    [{ t: 'Yo ' }, campo(c.nombre, 30)],
    [{ t: 'Que me identifico con ' }, ...identificacion(c.idTipo, c.idOtro), { t: ' y con domicilio en: ' }, campo(c.domicilio, 30)],
    [
      { t: 'En mi carácter de ' },
      campo(c.caracter, 18),
      { t: ' del menor de edad, del cual soy ' },
      campo(c.parentesco, 18),
      {
        t: ' y habiendo constado las condiciones sanitarias del establecimiento; así como las capacidades del personal, autorizo que se le realice el procedimiento de: ',
      },
      campo(c.procedimiento, 30),
      { t: ' teniendo conocimiento pleno de los riesgos y complicaciones, explicadas ampliamente por el C. ' },
      campo(c.explicador, 30),
    ],
  ]
}

// ---------------- Cuestionario ----------------

export type Respuestas = {
  q1: Si; q2: Si; q3: Si
  diabetes: Si; queloide: Si; cancer: Si; hipertension: Si; epilepsia: Si; hemofilia: Si
  hepatitis: Si; vih: Si; gonorrea: Si; sifilis: Si; chancro: Si
  alergiaSustancias: Si; alergiaAlimentos: Si; alergiaMedicamentos: Si; alergiaAnestesicos: Si
  alergiaOtros: string
  medicamento: Si; medicamentoCual: string
  droga: Si
  cirugia: Si; cirugiaDetalle: string
  alimentos: Si; alcohol: Si; embarazo: Si
}

export const respuestasVacias: Respuestas = {
  q1: '', q2: '', q3: '',
  diabetes: '', queloide: '', cancer: '', hipertension: '', epilepsia: '', hemofilia: '',
  hepatitis: '', vih: '', gonorrea: '', sifilis: '', chancro: '',
  alergiaSustancias: '', alergiaAlimentos: '', alergiaMedicamentos: '', alergiaAnestesicos: '',
  alergiaOtros: '',
  medicamento: '', medicamentoCual: '',
  droga: '',
  cirugia: '', cirugiaDetalle: '',
  alimentos: '', alcohol: '', embarazo: '',
}

// Preguntas de SI / NO que deben estar contestadas
const CLAVES_SI: (keyof Respuestas)[] = [
  'q1', 'q2', 'q3',
  'diabetes', 'queloide', 'cancer', 'hipertension', 'epilepsia', 'hemofilia',
  'hepatitis', 'vih', 'gonorrea', 'sifilis', 'chancro',
  'alergiaSustancias', 'alergiaAlimentos', 'alergiaMedicamentos', 'alergiaAnestesicos',
  'medicamento', 'droga', 'cirugia', 'alimentos', 'alcohol', 'embarazo',
]

export const faltanRespuestas = (r: Respuestas) => CLAVES_SI.some((k) => r[k] === '')

const val = (v: string, largo = 8, g = 0): Token => ({ t: v || '_'.repeat(largo), v: !!v, g })
const sn = (v: Si): Token[] => [{ t: '(SI)', v: v === 'SI' }, { t: ' ' }, { t: '(NO)', v: v === 'NO' }]
const conDetalle = (v: Si, detalle: string) => (v === 'SI' && detalle.trim() ? `SI, ${detalle.trim()}` : v)

export function cuestionarioLineas(c: {
  nombre: string
  edad: number
  genero: 'Fem' | 'Masc' | ''
  r: Respuestas
}): Parrafo[] {
  const { r } = c
  return [
    [{ t: 'Nombre: ' }, val(c.nombre.trim(), 40)],
    [
      { t: 'Edad: ' },
      val(String(c.edad), 6, 12),
      { t: 'Genero Fem. ' },
      val(c.genero === 'Fem' ? 'X' : '', 6, 12),
      { t: 'Masc. ' },
      val(c.genero === 'Masc' ? 'X' : '', 6),
    ],
    [{ t: '1.- Le han practicado algún tatuaje, perforación o Micro pigmentación: ' }, ...sn(r.q1)],
    [{ t: '2.- Le han realizado algún procedimiento dental (endodoncia): ' }, ...sn(r.q2)],
    [{ t: '3.- Le han realizado alguna transfusión sanguínea en los últimos seis meses: ' }, ...sn(r.q3)],
    [{ t: '4.- Tiene usted antecedentes de enfermedades como:' }],
    [
      { t: 'Diabetes: ' }, val(r.diabetes, 8, 10),
      { t: 'Cicatriz Queloide: ' }, val(r.queloide, 8, 10),
      { t: 'Cáncer: ' }, val(r.cancer, 8),
    ],
    [
      { t: 'Hipertensión: ' }, val(r.hipertension, 8, 10),
      { t: 'Epilepsia: ' }, val(r.epilepsia, 8, 10),
      { t: 'Hemofilia: ' }, val(r.hemofilia, 8),
    ],
    [{ t: '5.- Tiene usted antecedentes de enfermedades transmisibles como:' }],
    [
      { t: 'Hepatitis: ' }, val(r.hepatitis, 6, 7),
      { t: 'VIH: ' }, val(r.vih, 6, 7),
      { t: 'Gonorrea: ' }, val(r.gonorrea, 6, 7),
      { t: 'Sífilis ' }, val(r.sifilis, 6, 7),
      { t: 'Chancro: ' }, val(r.chancro, 6),
    ],
    [
      { t: '6.- Padece usted alguna alergia a Sustancias: ' }, val(r.alergiaSustancias, 6),
      { t: ', Alimentos: ' }, val(r.alergiaAlimentos, 6),
      { t: ', Medicamentos: ' }, val(r.alergiaMedicamentos, 6),
    ],
    [
      { t: 'Anestésicos: ' }, val(r.alergiaAnestesicos, 6),
      { t: ' u otros. Especifique: ' }, val(r.alergiaOtros.trim(), 24),
    ],
    [
      { t: '7.- Actualmente toma usted algún medicamento ' }, ...sn(r.medicamento),
      { t: ' ¿Cuál?: ' }, val(r.medicamento === 'SI' ? r.medicamentoCual.trim() : '', 20),
    ],
    [{ t: '8.- Consume usted alguna droga: ' }, ...sn(r.droga)],
    [
      { t: '9.- Le han realizado alguna intervención quirúrgica en los últimos seis meses: ' },
      val(conDetalle(r.cirugia, r.cirugiaDetalle), 14),
    ],
    [{ t: '10.- He tomado alimentos en las últimas 4 horas: ' }, val(r.alimentos, 14)],
    [{ t: '11.- Ha ingerido bebidas alcohólicas en las últimas 8 horas: ' }, val(r.alcohol, 14)],
    [{ t: '12.- Esta embarazada o en periodo de lactancia: ' }, val(r.embarazo, 14)],
  ]
}

// ---------------- Paquete completo que se firma ----------------

export type DatosCofepris = {
  folio: string
  fecha: Date
  cliente: {
    nombre: string
    edad: number
    genero: 'Fem' | 'Masc'
    idTipo: TipoId
    idOtro: string
    domicilio: string
  }
  procedimiento: string
  explicador: string
  cuestionario: Respuestas
  // Solo si el cliente es menor de edad
  tutor: null | {
    nombre: string
    idTipo: TipoId
    idOtro: string
    domicilio: string
    caracter: string
    parentesco: string
  }
  prestador: string
  testigo: string
  firmas: { cliente: string; prestador: string; testigo: string; tutor: string | null }
}
