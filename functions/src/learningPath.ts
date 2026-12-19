import { authorizeScope, EvidenceError, type Actor, type EvidenceStore, type Scope } from './evidence.js'

export type Reflection = { course: string; skill: string; result: 'guided' | 'independent'; at: string }
export type Journal = { version: number; events: Reflection[] }
export type JournalOperation =
  | { action: 'journalRead' }
  | { action: 'journalClear'; version: number }
  | ({ action: 'journalAdd'; result: Reflection['result']; version: number } & Scope)

export async function journalRequest(body: Record<string, unknown>, actor: Actor, store: EvidenceStore<Journal>, now: string) {
  if (actor.role !== 'alumno' || !actor.uid || actor.uid.includes('/') ||
      actor.uid === '.' || actor.uid === '..' || 'student' in body)
    throw new EvidenceError(403, 'La ruta es personal.')
  const path = 'academy_transfer/' + actor.uid + '/memory/journal'
  const prior = (await store.read(path) as Journal | undefined) ?? { version: 0, events: [] }
  if (body.action === 'journalRead') return prior
  if (body.version !== prior.version) throw new EvidenceError(409, 'Tu ruta cambió. Actualiza antes de continuar.')
  const next: Journal = { version: prior.version + 1, events: [] }
  if (body.action === 'journalAdd') {
    const { course, group, uid } = await authorizeScope(body, actor, store)
    const enrollment = await store.read('grupo_alumnos/' + group + '_' + uid)
    if (enrollment?.grupo_id !== group || enrollment.alumno_id !== uid)
      throw new EvidenceError(403, 'Revisa tu inscripción en el grupo.')
    if (body.result !== 'guided' && body.result !== 'independent')
      throw new EvidenceError(400, 'Elige cómo resolviste la práctica.')
    const skill = (body.skill as string).trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('es')
    next.events = [...prior.events.slice(-59), { course, skill, result: body.result, at: now }]
  } else if (body.action !== 'journalClear') {
    throw new EvidenceError(400, 'Acción desconocida.')
  }
  // Keep a revision even when empty so an old tab cannot restore a cleared history.
  store.write(path, next)
  return next
}
