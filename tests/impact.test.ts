import { expect, it } from 'vitest'
import { academyRequest, analyze, validateComparison, type Comparison, type ImpactData } from '../functions/src/impact'

const input: Comparison = {
  process: 'Preparación', minimum: 20, comparable: true,
  before: { start: '2026-02-01', end: '2026-02-14', source: 'A', orders: 40, minutes: 400, errors: 2, rework: 1 },
  after: { start: '2026-03-01', end: '2026-03-14', source: 'B', orders: 60, minutes: 480, errors: 3, rework: 6 },
}
const cohort = { enrolled: 2, validated: 1, pending: 0, revise: 0, missed: [0, 0, 0] }
const today = '2026-12-19'
it('normalizes different volumes and flags poorer quality even when faster', () => {
  const r = analyze(input, cohort)
  expect(r).toMatchObject({ minutes: -2, errorsPP: 0, reworkPP: 7.5, qualityRisk: true, title: 'Revisar la calidad' })
  expect(r.teaching).toContain('procedimiento')
})
it('handles zero baseline rates and independent warnings', () => {
  const r = analyze({ ...input, comparable: false, minimum: 50, before: { ...input.before, errors: 0 } }, cohort)
  expect(r).toMatchObject({ errorsPP: 5, small: true, title: 'Confirma la comparabilidad', qualityRisk: true })
})
it('requires enough observations for a favorable reading', () => {
  const clean = { ...input, after: { ...input.after, rework: 1 } }
  expect(analyze({ ...clean, minimum: 41 }, cohort).title).toBe('Ampliar la muestra')
  expect(analyze(clean, cohort).title).toBe('Menor tiempo por pedido')
  expect(analyze(clean, { ...cohort, pending: 1 }).teaching).toContain('revisión docente')
})
it('rejects incomplete, overlapping, impossible or future measurements', () => {
  for (const change of [{ start: '2026-02-14' }, { start: '2026-02-30' }, { end: '2026-12-20' },
    { orders: 0 }, { orders: 1.2 }, { errors: -1 }, { errors: 61 }, { rework: null }, { minutes: Infinity },
    { minutes: 0 }, { source: ' ' }, { start: '2026-03-21' }])
    expect(() => validateComparison({ ...input, after: { ...input.after, ...change } } as Comparison, today)).toThrow()
  expect(() => validateComparison({ ...input, minimum: 0 }, today)).toThrow()
})
function setup() {
  const docs: Record<string, any> = {
    'grupos/g': {}, 'curso_grupos/c_g': { curso_id: 'c', grupo_id: 'g' }, 'cursos/c': { publicado: true },
    'bloques/b': { curso_id: 'c', tipo: 'cuestionario', contenido: { preguntas: [{ tipo: 'opcion_multiple', competencia: 'Verificación' }] } },
    'grupo_alumnos/g_a': { alumno_id: 'a', grupo_id: 'g' }, 'grupo_alumnos/g_b': { alumno_id: 'b', grupo_id: 'g' },
  }
  const base = 'academy_transfer/g/courses/c/skills/s-verificaci%C3%B3n/students/'
  for (const student of ['a','retired']) docs[base + student] = { student, attempts: [
    { decision: 'secreto' }, { review: { feedback: 'privado', checks: [true, false, true] } },
  ] }
  function run(op: Record<string,unknown> = {}, role: 'admin' | 'maestro' | 'alumno' = 'admin') {
    return academyRequest({ action: 'impactRead', course: 'c', block: 'b', group: 'g', skill: ' VERIFICACIÓN ', ...op },
      { role, uid: 'u' }, {
        async read(key) { return docs[key] },
        async list(path) {
          return Object.entries(docs).filter(([k]) => k.startsWith(path + '/')).map(([k,data]) => ({ id: k.split('/').at(-1)!, data }))
        },
        write(key, data) { docs[key] = data },
      }, today + 'T12:00:00Z') as Promise<ImpactData>
  }
  return { run, docs, base }
}
const save = { action: 'impactSave', input, version: 0 }
it('limits both actions to admins with a published, assigned and tagged course', async () => {
  const { run, docs } = setup()
  await expect(run({}, 'maestro')).rejects.toMatchObject({ status: 403 })
  await expect(run(save, 'alumno')).rejects.toMatchObject({ status: 403 })
  for (const op of [{ skill: 'Otra' }, { course: 'otro' }, { group: 'otro' }, { block: 'otro' }])
    await expect(run({ ...save, ...op })).rejects.toMatchObject({ status: 403 })
  docs['cursos/c'].publicado = false
  await expect(run()).rejects.toMatchObject({ status: 403 })
})
it('freezes the active roster once, uses only latest attempts and discards private fields', async () => {
  const { run, docs, base } = setup()
  await run({ ...save, input: { ...input, student: 'secreto' }, cohort: { validated: 100 } })
  docs[base + 'a'].attempts.push({ decision: 'nuevo' })
  const data = await run()
  expect(data.current.pending).toBe(1)
  const snapshot = data.history[0].cohort
  expect(snapshot).toEqual({ enrolled: 2, validated: 0, pending: 0, revise: 1, missed: [0, 1, 0] })
  expect(analyze(input, snapshot).teaching).toContain('fuente')
  expect(JSON.stringify(data)).not.toMatch(/secreto|privado|student|retired/)
})
it('preserves prior measurements, rejects stale writes and derives counters on the server', async () => {
  const { run } = setup()
  await run(save)
  await expect(run(save)).rejects.toMatchObject({ status: 409 })
  await expect(run({ ...save, version: 1, input: {} })).rejects.toMatchObject({ status: 400 })
  expect((await run({ ...save, version: 1 })).history.map(x => x.version)).toEqual([2,1])
})
