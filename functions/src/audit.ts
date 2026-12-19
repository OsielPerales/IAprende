import { validProcess, opportunity, type Process } from './opportunity.js'
import { grade } from './grade.js'
import { directCourse, isObjective, validDesign, type Design, type Objective } from './ai/director.js'

export type Brief = Design & {
  proceso?: Process
  modo: 'semi' | 'auto'
  necesidad: string
  objetivo: Objective
  meta: number
  muestra: number
  destino: 'academia' | 'desarrollo' | 'automatizacion'
}
export function validBrief(value: unknown): value is Brief {
  const b = value as Brief
  return validDesign(b) && (b.proceso === undefined || validProcess(b.proceso)) && (b.modo === 'semi' || b.modo === 'auto') && isObjective(b.objetivo)
    && typeof b.necesidad === 'string' && b.necesidad.trim().length >= 8 && b.necesidad.length <= 600
    && Number.isInteger(b.meta) && b.meta >= 1 && b.meta <= 100
    && Number.isInteger(b.muestra) && b.muestra >= 1 && b.muestra <= 1000
    && ['academia','desarrollo','automatizacion'].includes(b.destino)
}

type Block = { tipo: string; id: string; orden: number; contenido: Record<string, any> }
type Entry = { alumno_id: string; enviado_at: string; respuestas: Record<string, unknown>; calificacion: number | null }
type Finding = { block: string; number: number; error: boolean; action: string }
const filled = (s: unknown) => typeof s === 'string' && !!s.trim()
const normalized = (s: string) => s.toLowerCase().replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
const rows = (list: any, ...keys: string[]) => Array.isArray(list) && list.length > 0 &&
  list.every(x => keys.length ? keys.every(k => filled(x?.[k])) : filled(x))
function validQuestions(qs: any) {
  return rows(qs, 'id', 'texto') && new Set(qs.map((q: any) => q.id)).size === qs.length &&
    qs.every((q: any) => Number.isFinite(q.puntos) && q.puntos >= 0 &&
      (q.tipo === 'abierta' || (q.tipo === 'opcion_multiple' && rows(q.opciones) && q.opciones.length >= 2 &&
        new Set(q.opciones.map(normalized)).size === q.opciones.length &&
        Number.isInteger(q.correcta) && q.correcta >= 0 && q.correcta < q.opciones.length)))
}

export function inspect(title: string, blocks: Block[]) {
  const findings: Finding[] = []
  const seen = new Map<string, number>()
  let exam: Block | undefined
  function flag(i: number, action: string, error = true) {
    findings.push({ block: blocks[i]?.id ?? '', number: i + 1, action, error })
  }
  if (!filled(title)) flag(-1, 'Escribe el título del curso.')
  if (!blocks.length) flag(-1, 'Agrega contenido antes de publicar.')
  blocks.forEach((block, i) => {
    const c = block.contenido ?? {}
    let ok = true
    let key = ''
    switch (block.tipo) {
      case 'texto':
        key = filled(c.html) ? normalized(c.html) : ''
        ok = !!key && !key.includes('escribe aqui...')
        break
      case 'imagen':
        if (!filled(c.url)) flag(i, 'Genera o inserta la ilustración pendiente.')
        if (!filled(c.alt)) flag(i, 'Describe la imagen con texto alternativo.')
        break
      case 'multimedia': ok=filled(c.url)&&filled(c.transcripcion)&&filled(c.titulo); break
      case 'carrusel': ok = rows(c.imagenes, 'url'); break
      case 'simulador': ok = filled(c.html) && filled(c.instrucciones) && !c.html.includes('<h1>Hola</h1>'); break
      case 'infografia': ok = rows(c.pilares, 'titulo', 'descripcion'); break
      case 'tarjetas_flip': ok = rows(c.tarjetas, 'frente', 'reverso'); break
      case 'caso_etico': ok = filled(c.situacion) && rows(c.preguntas); break
      case 'checklist': ok = rows(c.items); break
      case 'tabla_editable': ok = rows(c.columnas); break
      case 'comparador': ok = filled(c.col_a_titulo) && filled(c.col_b_titulo) && rows(c.caracteristicas); break
      case 'campo_libre': ok = filled(c.descripcion) || filled(c.placeholder); break
      case 'simulador_prompt': ok = filled(c.instrucciones); break
      case 'mapa_ecosistema': ok = rows(c.categorias, 'nombre') && c.categorias.every((v: any) => rows(v.herramientas)); break
      case 'portada': case 'resumen_personal': ok = filled(c.titulo); break
      case 'cuestionario': {
        const qs = c.preguntas
        if (!validQuestions(qs)) flag(i, 'Revisa preguntas, identificadores, opciones distintas, respuesta correcta y puntos.')
        else {
          if (qs.some((q: any) => q.puntos > 0)) exam = block
          else flag(i, 'Confirma que este cuestionario sin puntos sea diagnóstico.', false)
          if (new Set(qs.map((q: any) => normalized(q.texto))).size < qs.length) flag(i, 'Sustituye las preguntas repetidas por casos diferentes.', false)
          if (qs.some((q: any) => q.tipo === 'opcion_multiple' && !filled(q.competencia))) flag(i, 'Asigna competencias a las preguntas para dirigir el repaso.', false)
        }
        break
      }
      default: ok = false
    }
    if (!ok) flag(i, 'Completa los campos del bloque de tipo ' + block.tipo + '.')
    key ||= JSON.stringify(c)
    if (seen.has(key)) flag(i, 'Revisa si repite el bloque ' + seen.get(key) + '.', false)
    else seen.set(key, i + 1)
  })
  if (!exam) flag(-1, 'Añade una evaluación con puntos para medir el objetivo.', false)
  if (!blocks.some(b => ['simulador','checklist','campo_libre','caso_etico','tabla_editable','simulador_prompt'].includes(b.tipo)))
    flag(-1, 'Incluye una práctica observable antes de evaluar.', false)
  return { findings, exam, blocked: findings.some(f => f.error) }
}

export function evaluate(title: string, blocks: Block[], brief: Brief, entries: Entry[]) {
  if (!validBrief(brief)) throw Error('Ficha inválida')
  const { findings, exam, blocked } = inspect(title, blocks)
  const design = directCourse(title, Math.max(4, Math.min(12, Math.round(brief.minutos / 6))), brief.objetivo, brief)
  const latest = new Map<string, Entry>()
  if (exam) for (const e of entries) {
    if (!filled(e.alumno_id) || !Number.isFinite(Date.parse(e.enviado_at))) continue
    if (Date.parse(latest.get(e.alumno_id)?.enviado_at ?? '') >= Date.parse(e.enviado_at)) continue
    latest.set(e.alumno_id, e)
  }
  const scores = [...latest.values()].map(e => grade(exam!.contenido.preguntas, e)).filter((n): n is number => n !== null)
  const pending = latest.size - scores.length
  const mean = scores.length ? scores.reduce((a,b) => a + b, 0) / scores.length : null
  const phase = blocked ? 'corregir' : !exam ? 'instrumentar' : pending ? 'calificar' :
    mean === null || scores.length < brief.muestra ? 'recopilar' : mean < brief.meta ? 'reforzar' : 'transferir'
  const strategy = {
    corregir: 'Corrige los bloqueos y repite la auditoría antes de publicar.',
    instrumentar: 'Diseña una evaluación que mida la evidencia solicitada.',
    calificar: 'Resuelve las entregas pendientes antes de interpretar el promedio.',
    recopilar: 'Obtén más entregas calificadas para alcanzar la muestra mínima.',
    reforzar: 'Ensaya un caso guiado, cambia el ejemplo y vuelve a medir sin sustituir la nota original.',
    transferir: 'Solicita evidencia del puesto a las 72 horas. Revisa la rúbrica antes de ampliar el piloto.',
  }[phase]
  const next = {
    academia: 'Documentar el ejemplo como recurso reutilizable para la academia.',
    desarrollo: 'Definir una hipótesis, un prototipo y un criterio de aceptación.',
    automatizacion: 'Mapear entradas, reglas, excepciones y revisión humana antes de automatizar.',
  }[brief.destino]
  const missing = design.plan.filter(t => !blocks.some(b => b.tipo === t))
  return { ...(brief.proceso && { oportunidad: opportunity(brief.proceso) }), phase: phase as typeof phase, strategy, next, missing, design, examId: exam?.id ?? null,
    mean, pending, graded: scores.length, blocked, findings: findings.slice(0, 100), total: findings.length }
}
export type Report = ReturnType<typeof evaluate>
