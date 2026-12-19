import { journalRequest, type Journal } from './learningPath.js'
import { activeFiles, authorizeScope, criteria, evidenceRequest, EvidenceError, progress,
  type Actor, type EvidenceStore, type FileRow } from './evidence.js'

export type Period = {
  start: string; end: string; source: string
  orders: number; minutes: number; errors: number; rework: number
}
export type Comparison = { process: string; before: Period; after: Period; comparable: boolean; minimum: number }
export type Cohort = { enrolled: number; validated: number; pending: number; revise: number; missed: number[] }
export type Measurement = { version: number; at: string; cohort: Cohort; input: Comparison }
export type ImpactData = { current: Cohort; history: Measurement[] }
export type ImpactAction = { action: 'impactRead' } | { action: 'impactSave'; version: number; input: Comparison }

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new EvidenceError(400, message)
}
function label(v: string) {
  check(typeof v === 'string' && v.trim() && v.length <= 120, 'Escribe el proceso y la fuente de cada periodo.')
  return v.trim()
}
function day(s: string) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s
}
const count = (v: number, max: number) => Number.isSafeInteger(v) && v >= 0 && v <= max
function period(p: Period, today: string): Period {
  check(day(p?.start) && day(p.end) && p.start <= p.end && p.end <= today, 'Revisa las fechas de cada periodo. Usa días ya observados.')
  check(count(p.orders, 1000000) && p.orders > 0 && Number.isFinite(p.minutes) && p.minutes > 0 && p.minutes <= 1e9,
    'Indica pedidos completos y minutos totales mayores que cero.')
  check(count(p.errors, p.orders) && count(p.rework, p.orders), 'Cuenta los pedidos afectados una sola vez en cada indicador, entre cero y el total.')
  return { start: p.start, end: p.end, source: label(p.source), orders: p.orders,
    minutes: p.minutes, errors: p.errors, rework: p.rework }
}
export function validateComparison(input: Comparison, today: string): Comparison {
  const process = label(input?.process)
  const before = period(input.before, today), after = period(input.after, today)
  check(before.end < after.start, 'El segundo periodo debe empezar después de terminar el primero.')
  check(count(input.minimum, 1000000) && input.minimum > 0, 'Define un mínimo de pedidos por periodo.')
  check(typeof input.comparable === 'boolean', 'Indica si son comparables.')
  return { process, before, after, minimum: input.minimum, comparable: input.comparable }
}

export function analyze(input: Comparison, cohort: Cohort) {
  const { before: a, after: b, minimum, comparable } = input
  const delta = (key: 'minutes' | 'errors' | 'rework') =>
    (b[key] * a.orders - a[key] * b.orders) / (a.orders * b.orders)
  const minutes = delta('minutes'), errorsPP = 100 * delta('errors'), reworkPP = 100 * delta('rework')
  const qualityRisk = errorsPP > 0 || reworkPP > 0
  const small = Math.min(a.orders, b.orders) < minimum
  const title = !comparable ? 'Confirma la comparabilidad' : qualityRisk ? 'Revisar la calidad' :
    small ? 'Ampliar la muestra' : minutes < 0 ? 'Menor tiempo por pedido' :
    minutes > 0 ? 'Mayor tiempo por pedido' : 'Mismo tiempo por pedido'
  const next = !comparable ? 'Separa los pedidos por complejidad y usa el mismo criterio de medición.' :
    qualityRisk ? 'Pausa la ampliación. Revisa los pedidos afectados y repite el piloto con un control de calidad.' :
    small ? 'Reúne al menos ' + minimum + ' pedidos en cada periodo antes de decidir.' :
    minutes < 0 ? 'Repite la medición en otro periodo para comprobar si se mantiene la mejora.' :
    'Compara los pasos del proceso y localiza en cuál se concentra el tiempo.'
  const gap = cohort.missed.indexOf(Math.max(...cohort.missed))
  const teaching = cohort.revise ? 'Practiquen el criterio con más correcciones pendientes «' + criteria[gap] + '». Pide un nuevo intento.' :
    cohort.pending ? 'Completa la revisión docente de las entregas pendientes.' :
    !cohort.validated ? 'Solicita una demostración voluntaria con un caso distinto antes de interpretar el aprendizaje.' :
    qualityRisk ? 'Contrasta una demostración validada con el procedimiento en el puesto. Busca qué control falta.' :
    'Comprueba si el equipo puede repetir la tarea sin ayuda en un caso nuevo.'
  return { minutes, errorsPP, reworkPP, qualityRisk, small, title, next, teaching }
}

// Store snapshots alongside the private skill records. No client-supplied evidence or rates.
export async function academyRequest(body: Record<string, unknown>, actor: Actor,
  store: EvidenceStore<FileRow | Measurement | Journal>, now: string): Promise<FileRow[] | ImpactData | Journal> {
  if (body.action === 'journalRead' || body.action === 'journalAdd' || body.action === 'journalClear')
    return journalRequest(body, actor, store, now)
  if (body.action !== 'impactRead' && body.action !== 'impactSave') return evidenceRequest(body, actor, store, now)
  if (actor.role !== 'admin') throw new EvidenceError(403, 'Acceso exclusivo de administración.')
  const { group, base } = await authorizeScope(body, actor, store)
  const { files, enrolled } = await activeFiles(store, group, base + '/students')
  const current: Cohort = { enrolled, validated: 0, pending: 0, revise: 0, missed: criteria.map(() => 0) }
  for (const file of files) {
    switch (progress(file)) {
      case 'Validada': current.validated++; break
      case 'Por revisar': current.pending++; break
      case 'Por corregir':
        current.revise++
        file.attempts.at(-1)?.review?.checks.forEach((met, i) => { if (!met) current.missed[i]++ })
    }
  }
  const path = base + '/measurements'
  const history = (await store.list(path)).map(r => r.data as Measurement).sort((a,b) => b.version - a.version)
  if (body.action === 'impactSave') {
    const input = validateComparison(body.input as Comparison, now.slice(0,10))
    const version = (history[0]?.version ?? 0) + 1
    const target = path + '/' + version
    if (body.version !== version - 1 || await store.read(target))
      throw new EvidenceError(409, 'Hay otra medición. Actualiza para consultar la versión más reciente.')
    const entry = { version, at: now, input, cohort: current }
    store.write(target, entry)
    history.unshift(entry)
  }
  return { current, history }
}
