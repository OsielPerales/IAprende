// Shared state transitions for the authenticated endpoint and the isolated review build.
export type Actor = { uid: string; role: 'alumno' | 'maestro' | 'admin' }
export type Scope = { course: string; group: string; skill: string; block: string }
export type Work = { decision: string; source: string; verification: string }
export type Assessment = { checks: boolean[]; feedback: string }
export type Attempt = Work & {
  sent: string; libraryRevision: number | null
  review?: Assessment & { at: string; reviewer: string }
}
export type FileRow = { student: string; version: number; attempts: Attempt[] }
export type Operation =
  | { action: 'list' }
  | { action: 'submit'; version: number; work: Work; confirmed: true }
  | { action: 'withdraw'; version: number }
  | { action: 'review'; student: string; version: number; assessment: Assessment }

export const criteria = ['Decisión clara y pertinente', 'Dato respaldado por una fuente', 'Comprobación reproducible']
export function progress(row?: FileRow) {
  const last = row?.attempts.at(-1)
  if (!last) return 'Sin entrega'
  if (!last.review) return 'Por revisar'
  return last.review.checks.every(Boolean) ? 'Validada' : 'Por corregir'
}
export class EvidenceError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
function deny(): never { throw new EvidenceError(403, 'No tienes acceso a este expediente.') }
function invalid(): never { throw new EvidenceError(400, 'Revisa los campos de la evidencia.') }
function stale(): never { throw new EvidenceError(409, 'El expediente cambió. Actualiza antes de continuar.') }
function id(v: unknown): string {
  if (typeof v !== 'string' || !v.trim() || v.length > 200 || v.includes('/') || v === '.' || v === '..') invalid()
  return v
}
function field(v: unknown, limit: number) {
  if (typeof v !== 'string' || !v.trim() || v.length > limit) invalid()
  return v.trim()
}
const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('es')
type Data = Record<string, any>
export type EvidenceStore<T = FileRow> = {
  read(path: string): Promise<Data | undefined>
  list(path: string, groupFilter?: string): Promise<{ id: string; data: Data }[]>
  write(path: string, row: T): void
}

type Reader = Pick<EvidenceStore, 'read' | 'list'>
export async function authorizeScope(body: Record<string, unknown>, actor: Actor, store: Reader) {
  const course = id(body.course), group = id(body.group), block = id(body.block)
  const skill = normalize(field(body.skill, 80))
  const uid = id(actor.uid)
  const pupil = actor.role === 'alumno'
  const classroom = await store.read('grupos/' + group)
  if (!classroom || (!pupil && actor.role !== 'admin' &&
    (actor.role !== 'maestro' || classroom.maestro_id !== uid))) deny()
  const assignment = await store.read('curso_grupos/' + course + '_' + group)
  const courseDoc = await store.read('cursos/' + course)
  if (assignment?.curso_id !== course || assignment.grupo_id !== group || courseDoc?.publicado !== true) deny()
  const quiz = await store.read('bloques/' + block)
  const questions = quiz?.contenido?.preguntas
  if (quiz?.curso_id !== course || quiz.tipo !== 'cuestionario' || !Array.isArray(questions) ||
    !questions.some(q => q?.tipo === 'opcion_multiple' && typeof q.competencia === 'string' && normalize(q.competencia) === skill)) deny()

  const base = 'academy_transfer/' + group + '/courses/' + course + '/skills/s-' + encodeURIComponent(skill)
  return { base, course, group, uid, pupil }
}

export async function activeFiles(store: Reader, group: string, path: string) {
  const roster = await store.list('grupo_alumnos', group)
  const active = new Set(roster.filter(m => m.data.grupo_id === group &&
    m.id === group + '_' + m.data.alumno_id).map(m => m.data.alumno_id))
  const files = (await store.list(path)).filter(r => active.has(r.id) && r.data.student === r.id && r.data.attempts.length)
    .map(r => r.data as FileRow)
  return { files, enrolled: active.size }
}

// Only the server supplies identity and time. One file per group, course, skill and student.
// Version is monotonic even after withdrawal, so a stale tab cannot review a replacement.
export async function evidenceRequest(body: Record<string, unknown>, actor: Actor, store: EvidenceStore, now: string): Promise<FileRow[]> {
  const { base, course, group, uid, pupil } = await authorizeScope(body, actor, store)
  const path = base + '/students'
  if (body.action === 'list' && !pupil) return (await activeFiles(store, group, path)).files
  if (pupil) {
    if (body.student !== undefined || (body.action !== 'list' && body.action !== 'submit' && body.action !== 'withdraw')) deny()
  } else if (body.action !== 'review') deny()
  const student = pupil ? uid : id(body.student)
  const membership = await store.read('grupo_alumnos/' + group + '_' + student)
  if (membership?.grupo_id !== group || membership.alumno_id !== student) deny()
  const ref = path + '/' + student
  const before = await store.read(ref) as FileRow | undefined
  const row: FileRow = before ?? { student, attempts: [], version: 0 }
  if (row.student !== student) deny()
  if (body.action === 'list') return [row]
  if (body.version !== row.version) stale()
  const attempts = [...row.attempts]
  const last = attempts.at(-1)
  switch (body.action) {
    case 'submit': {
      if (!pupil || body.confirmed !== true) deny()
      if (last && progress(row) !== 'Por corregir') stale()
      const w = body.work as Work
      const revision = (await store.read('academy_origins/' + course))?.revision
      attempts.push({ decision: field(w?.decision, 600), source: field(w?.source, 400),
        verification: field(w?.verification, 400), sent: now,
        libraryRevision: Number.isSafeInteger(revision) && revision > 0 ? revision : null })
      break
    }
    case 'withdraw':
      if (!pupil || !last || last.review) stale()
      attempts.pop()
      break
    case 'review': {
      if (pupil) deny()
      if (!last || last.review) stale()
      const a = body.assessment as Assessment
      if (!Array.isArray(a?.checks) || a.checks.length !== criteria.length ||
        !a.checks.every(c => typeof c === 'boolean')) invalid()
      attempts[attempts.length - 1] = { ...last, review: {
        checks: [...a.checks], feedback: field(a.feedback, 600), reviewer: uid, at: now,
      } }
      break
    }
    default: invalid()
  }
  const next = { student, attempts, version: row.version + 1 }
  store.write(ref, next)
  return [next]
}
