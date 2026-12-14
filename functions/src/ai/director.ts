import { lessonPlan, type Kind } from './lessonBlocks.js'

export const objectives = {
  auto: 'Sugerir según el tema',
  integral: 'Combinar teoría y práctica',
  visual: 'Reconocer y distinguir',
  procedimiento: 'Ejecutar un procedimiento',
  decision: 'Resolver un dilema',
}
export type Objective = keyof typeof objectives
type Focus = Exclude<Objective, 'auto'>
export const objectiveSchema = { type: 'string', enum: Object.keys(objectives), default: 'auto' }

export function isObjective(value: unknown): value is Objective {
  return typeof value === 'string' && Object.hasOwn(objectives, value)
}

const guidance: Record<Focus, string> = {
  integral: 'Conecta una explicación con un ejemplo aplicado y comprueba la comprensión.',
  visual: 'Presenta indicios observables y pide distinguir casos parecidos justificando las diferencias.',
  procedimiento: 'Ordena los pasos y pide comprobar el resultado de la tarea con criterios observables.',
  decision: 'Plantea un conflicto y pide justificar una decisión considerando sus consecuencias.',
}

function infer(topic: string): Focus {
  const words = topic.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  if (/\b(dilemas?|etica|privacidad|decisiones|decision|conflictos?)\b/.test(words)) return 'decision'
  if (/\b(reconocer|identificar|distinguir|visuales?|visual|senales|defectos|imagenes)\b/.test(words)) return 'visual'
  if (/\b(procedimientos?|protocolos?|pasos|ejecutar|ensamblar|instalar|operar|registrar)\b/.test(words)) return 'procedimiento'
  return 'integral'
}

// Preserve one instance of each activity with a shared progress field.
const priorities: Record<Exclude<Focus, 'integral'>, Kind[]> = {
  visual: ['imagen', 'infografia', 'tarjetas_flip', 'texto', 'simulador', 'checklist', 'campo_libre', 'caso_etico', 'tabla_editable'],
  procedimiento: ['checklist', 'simulador', 'texto', 'imagen', 'tabla_editable', 'infografia', 'campo_libre', 'tarjetas_flip', 'caso_etico'],
  decision: ['caso_etico', 'simulador', 'campo_libre', 'texto', 'infografia', 'imagen', 'tarjetas_flip', 'checklist', 'tabla_editable'],
}

export function directCourse(topic: string, count: number, objective: unknown = 'auto', design?: Design) {
  if (!isObjective(objective)) throw Error('Objetivo inválido')
  const focus = objective === 'auto' ? infer(topic) : objective
  const plan = lessonPlan(count)
  if (focus !== 'integral' && count > 1) {
    const start = count >= 11 ? 1 : 0
    const length = Math.min(9, count - 1 - start)
    plan.splice(start, length, ...priorities[focus].slice(0, length))
  }
  if (!design) return { focus, plan, guidance: guidance[focus] }
  if (!validDesign(design)) throw Error('Diseño inválido')
  const { nivel, minutos, evidencia } = design
  const start = plan[0] === 'portada' ? 1 : 0
  const first: Kind = nivel === 'inicial' ? 'texto' : 'simulador'
  if (nivel !== 'intermedio' && count - start >= 4) {
    const i = plan.indexOf(first, start)
    plan.splice(i < 0 ? plan.length - 2 : i, 1)
    plan.splice(start, 0, first)
  }
  const strategy = {
    inicial: 'Modela un ejemplo resuelto antes de pedir una práctica guiada.',
    intermedio: 'Pide aplicar el procedimiento a una variante y explica los errores frecuentes.',
    avanzado: 'Abre con una decisión difícil y exige justificar alternativas y excepciones.',
  }[nivel]
  const assessment = Math.max(2, Math.round(minutos * 0.2))
  const practice = Math.round(minutos * (nivel === 'avanzado' ? 0.6 : 0.45))
  const pacing = count === 1 ? 'Evaluación de ' + minutos + ' min.' :
    `Distribución sugerida en minutos para explicación (${minutos - practice - assessment}), práctica (${practice}) y evaluación (${assessment}).`
  return { focus, plan, guidance: [guidance[focus], strategy, pacing, 'Evidencia esperada', evidencia.trim()].join(' ') }

}

export const levels = { inicial: 'Inicial', intermedio: 'Intermedio', avanzado: 'Avanzado' }
export type Design = { nivel: keyof typeof levels; minutos: number; evidencia: string }
export const designSchema = {
  type: 'object', required: ['nivel', 'minutos', 'evidencia'],
  properties: { nivel: { type: 'string', enum: Object.keys(levels) }, minutos: { type: 'integer', minimum: 10, maximum: 480 },
    evidencia: { type: 'string', minLength: 5, maxLength: 300 } },
}
export function validDesign(value: unknown): value is Design {
  const d = value as Design
  return !!d && typeof d.nivel === 'string' && Object.hasOwn(levels, d.nivel) &&
    Number.isInteger(d.minutos) && d.minutos >= 10 && d.minutos <= 480 &&
    typeof d.evidencia === 'string' && d.evidencia.trim().length >= 5 && d.evidencia.length <= 300
}
