import { isLessonHtml } from './lessonHtml.js'

export const labels = {
  portada: 'Portada', texto: 'Lección HTML', infografia: 'Infografía', imagen: 'Observación visual',
  tarjetas_flip: 'Tarjetas', simulador: 'Simulación HTML', checklist: 'Verificación',
  campo_libre: 'Reflexión', caso_etico: 'Dilema', tabla_editable: 'Bitácora', cuestionario: 'Evaluación',
}
export type Kind = keyof typeof labels

export function lessonPlan(count: number): Kind[] {
  if (!Number.isInteger(count) || count < 1 || count > 12) throw Error('Número de bloques inválido')
  const plan: Kind[] = []
  if (count >= 11) plan.push('portada')
  if (count >= 2) plan.push('texto')
  if (count >= 4) plan.push('infografia')
  if (count >= 5) plan.push('imagen')
  if (count >= 6) plan.push('tarjetas_flip')
  if (count >= 3) plan.push('simulador')
  if (count >= 7) plan.push('checklist')
  if (count >= 8) plan.push('campo_libre')
  if (count >= 9) plan.push('caso_etico')
  if (count >= 10) plan.push('tabla_editable')
  if (count === 12) plan.push('simulador')
  return [...plan, 'cuestionario']
}

function field(value: unknown, max = 600): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw Error('Contenido de lección inválido')
  return value.trim()
}
function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

type Pair = { frente: string; reverso: string }
function scenario(description: string, options: Pair[]) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>body{font:16px/1.45 system-ui;color:#20344b;margin:14px;overflow-wrap:anywhere}
details{background:#eef5f7;padding:12px;border-radius:12px;margin:10px 0}
summary{cursor:pointer;font-weight:600}details[open]{background:#d9f5e8}p{margin:8px 0}</style></head>
<body><p>${escape(description)}</p>${options.map(o =>
    `<details name="decision"><summary>${escape(o.frente)}</summary><p>${escape(o.reverso)}</p></details>`).join('')}</body></html>`
}

// Build native blocks from data only. No provider URLs, scripts or storage keys.
export function materialize(kind: Exclude<Kind, 'cuestionario'>, data: Record<string, unknown>): Record<string, unknown> {
  if (kind === 'texto') {
    if (!isLessonHtml(data?.html) || !data.html.replace(/<[^>]*>/g, '').trim()) throw Error('Contenido de lección inválido')
    return { html: field(data.html, 8000) }
  }
  const titulo = field(data?.titulo, 140), descripcion = field(data.descripcion)
  if (kind === 'portada') return { titulo, subtitulo: descripcion, modulo_numero: 1,
    gradient_from: '#2A4B7C', gradient_to: '#1a3456', icon_color: '#ffffff' }
  if (kind === 'imagen') return { alt: descripcion, caption: titulo, promptImagen: field(data.promptImagen, 1000),
    url: '', layout: 'completa', cuadros: [] }
  if (kind === 'campo_libre') return { titulo, descripcion, placeholder: 'Escribe tu reflexión…', template: '', progreso_field: 'rol_construido' }
  if (kind === 'tabla_editable') return { titulo, descripcion, columnas: ['Proceso', 'Tiempo/semana', '¿Se repite?', 'Candidato IA'],
    filas_default: [], progreso_field: 'bitacora' }
  if (!Array.isArray(data.elementos) || data.elementos.length < 2 || data.elementos.length > 6) throw Error('Lista incompleta')
  const items = data.elementos.map(e => field(e?.frente, 180))
  if (new Set(items).size !== items.length) throw Error('Elementos repetidos')
  if (kind === 'checklist') return { titulo, descripcion, items, progreso_field: 'auditoria_etica' }
  if (kind === 'caso_etico') return { titulo, situacion: descripcion, preguntas: items }
  const pairs = data.elementos.map((e, i) => ({ frente: items[i], reverso: field(e.reverso, 320) }))
  if (kind === 'simulador') return { titulo, instrucciones: 'Elige una acción y compara las consecuencias.',
    situacion: descripcion, altura_px: 380, html: scenario(descripcion, pairs) }
  if (kind === 'infografia') return { titulo, descripcion, pilares: pairs.map((p, i) => ({
    titulo: p.frente, descripcion: p.reverso, color: ['mint', 'lavender', 'orange'][i % 3], icono: ['📌', '💡', '🔎'][i % 3],
  })) }
  return { titulo, instrucciones: descripcion, tarjetas: pairs.map((p, i) => ({ ...p, color: i % 2 ? '#A64432' : '#2A4B7C' })) }
}
