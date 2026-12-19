import { createHash } from 'node:crypto'

export type BlockContent = { id: string; tipo: string; orden: number; contenido: Record<string, any>; inicio_pagina?: boolean; origen_bloque?: string }
export type CourseContent = { titulo: string; descripcion?: string; objetivo_pedagogico?: string; diseno?: unknown; portada_url?: string; bloques: BlockContent[] }
export type Policy = 'none' | 'recommended' | 'required'

// Canonical JSON for the JSON-only content authored in iAprende. Reject rather than
// silently hash unsupported Firestore values or non-finite numbers.
export function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype) {
    const record = value as Record<string, unknown>
    return '{' + Object.keys(record).sort().map(k => JSON.stringify(k) + ':' + canonical(record[k])).join(',') + '}'
  }
  throw Error('Contenido no serializable o no finito')
}
export function digest(value: unknown) { return createHash('sha256').update(canonical(value)).digest('hex') }
export function ordered(blocks: BlockContent[]) { return [...blocks].sort((a,b) => a.orden - b.orden || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) }
export function metadata(c: CourseContent) {
  return { titulo: c.titulo, descripcion: c.descripcion ?? '', objetivo_pedagogico: c.objetivo_pedagogico ?? null,
    diseno: c.diseno ?? null, portada_url: c.portada_url ?? null }
}
function payload(b: BlockContent) { return { tipo: b.tipo, orden: b.orden, contenido: b.contenido, inicio_pagina: b.inicio_pagina === true } }
export function fingerprint(c: CourseContent) {
  return digest({ ...metadata(c), bloques: ordered(c.bloques).map(b => ({ id: b.id, ...payload(b), origen_bloque: b.origen_bloque ?? b.id })) })
}
export function comparison(before: CourseContent, after: CourseContent) {
  const prev = new Map(before.bloques.map(b => [b.origen_bloque ?? b.id, b]))
  const next = new Map(after.bloques.map(b => [b.origen_bloque ?? b.id, b]))
  if (prev.size !== before.bloques.length || next.size !== after.bloques.length) throw Error('Linaje de bloques duplicado')
  const added = [...next.keys()].filter(k => !prev.has(k))
  const removed = [...prev.keys()].filter(k => !next.has(k))
  const changed = [...next.keys()].filter(k => prev.has(k) && digest(payload(prev.get(k)!)) !== digest(payload(next.get(k)!)))
  const evaluationChanged = [...added, ...removed, ...changed].some(k => prev.get(k)?.tipo === 'cuestionario' || next.get(k)?.tipo === 'cuestionario')
  const metadataChanged = digest(metadata(before)) !== digest(metadata(after))
  return { added, removed, changed, evaluationChanged, metadataChanged, identical: !added.length && !removed.length && !changed.length && !metadataChanged }
}
export function isCompleted(blockIds: string[], completed: unknown, examIds: string[], submittedExamIds: Set<string>) {
  if (!blockIds.length || !Array.isArray(completed) || !examIds.every(id => submittedExamIds.has(id))) return false
  const visited = new Set(completed.filter(x => typeof x === 'string'))
  return blockIds.every(id => visited.has(id))
}
export function notificationId(courseId: string, pupil: string) { return digest(['course-update', courseId, pupil]) }
export function makeNotification(courseId: string, pupil: string, title: string, version: number, policy: Exclude<Policy,'none'>, note: string, at: string) {
  return { destinatario_id: pupil, tipo: 'curso_actualizado', titulo: `Material ${policy === 'required' ? 'requerido' : 'nuevo'}: ${title}`,
    cuerpo: `Versión ${version}. ${note} Tu evaluación anterior se conserva.`, leida: false, created_at: at,
    cursoId: courseId, version, politica: policy }
}
