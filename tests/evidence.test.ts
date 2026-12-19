import { expect, it } from 'vitest'
import { evidenceRequest, progress, type Actor, type EvidenceStore } from '../functions/src/evidence'

const pupil: Actor = { uid: 'a', role: 'alumno' }
const teacher: Actor = { uid: 't', role: 'maestro' }
const admin: Actor = { uid: 'boss', role: 'admin' }
const scope = { group: 'g', course: 'c', block: 'b', skill: 'Verificar medidas' }
const list = { action: 'list' }
const work = { decision: 'Aparté doce piezas', source: 'Pedido autorizado', verification: 'Conté las piezas con el supervisor' }
const submit = { action: 'submit', version: 0, confirmed: true, work }
const assessment = { checks: [true, true, true], feedback: 'Criterios demostrados' }
const review = { action: 'review', version: 1, student: 'a', assessment }

function fixture() {
  const docs: Record<string, any> = {
    'grupos/g': { maestro_id: 't' }, 'grupo_alumnos/g_a': { grupo_id: 'g', alumno_id: 'a' },
    'grupo_alumnos/g_b': { grupo_id: 'g', alumno_id: 'b' }, 'cursos/c': { publicado: true },
    'curso_grupos/c_g': { grupo_id: 'g', curso_id: 'c' }, 'academy_origins/c': { resource: 'private', revision: 2 },
    'bloques/b': { curso_id: 'c', tipo: 'cuestionario', contenido: { preguntas: [
      { tipo: 'opcion_multiple', competencia: ' VERIFICAR  medidas ' },
    ] } },
  }
  const store: EvidenceStore = {
    async read(key) { return docs[key] },
    async list(path, group) {
      return Object.entries(docs).filter(([k,d]) => k.startsWith(path + '/') && (!group || d.grupo_id === group))
        .map(([k,data]) => ({ id: k.split('/').at(-1)!, data }))
    },
    write(key, row) { docs[key] = row },
  }
  const run = (who: Actor, command: Record<string, unknown>) =>
    evidenceRequest({ ...scope, ...command }, who, store, '2026-12-18T18:00:00Z')
  return { docs, run }
}

it('persists the three selected fields and a frozen library revision without sending private practice or grades', async () => {
  const { run, docs } = fixture()
  expect(progress((await run(pupil, list))[0])).toBe('Sin entrega')
  const [row] = await run(pupil, { ...submit, work: { ...work, calificacion: 100, reason: 'secreto' }, review })
  expect(progress(row)).toBe('Por revisar')
  docs['academy_origins/c'].revision++
  const [saved] = await run(teacher, list)
  expect(saved.attempts).toEqual([{ ...work, sent: '2026-12-18T18:00:00Z', libraryRevision: 2 }])
  expect(await run(admin, list)).toEqual([saved])
  expect(Object.keys(docs).filter(k => k.startsWith('respuestas/'))).toHaveLength(0)
})
it('retains feedback through a correction, then closes an accepted file', async () => {
  const { run } = fixture()
  await run(pupil, submit)
  const [revision] = await run(teacher, { ...review, assessment: { checks: [true,false,true], feedback: 'Cita la orden' } })
  expect(progress(revision)).toBe('Por corregir')
  await run(pupil, { ...submit, version: 2, work: { ...work, source: 'Orden de prueba 12' } })
  const [accepted] = await run(teacher, { ...review, version: 3 })
  expect(progress(accepted)).toBe('Validada')
  expect(accepted.attempts).toHaveLength(2)
  expect(accepted.attempts[0].review?.feedback).toBe('Cita la orden')
  expect(accepted.attempts[1].review?.reviewer).toBe('t')
  expect((await run(pupil, list))[0]).toEqual(accepted)
  await expect(run(pupil, { ...submit, version: 4 })).rejects.toMatchObject({ status: 409 })
  await expect(run(pupil, { action: 'withdraw', version: 4 })).rejects.toMatchObject({ status: 409 })
})
it('prevents duplicate submissions, withdrawals after review and stale reviews of a replacement', async () => {
  const { run } = fixture()
  await run(pupil, submit)
  await expect(run(pupil, submit)).rejects.toMatchObject({ status: 409 })
  await expect(run(pupil, { ...submit, version: 1 })).rejects.toMatchObject({ status: 409 })
  await run(pupil, { action: 'withdraw', version: 1 })
  expect(await run(teacher, list)).toEqual([])
  await run(pupil, { ...submit, version: 2 })
  await expect(run(teacher, review)).rejects.toMatchObject({ status: 409 })
  await run(teacher, { ...review, version: 3 })
  await expect(run(admin, { ...review, version: 3 })).rejects.toMatchObject({ status: 409 })
})
it('limits the data to the enrolled student and assigned staff', async () => {
  const { run, docs } = fixture()
  await run(pupil, submit)
  expect((await run({ ...pupil, uid: 'b' }, list))[0].attempts).toEqual([])
  await expect(run(pupil, { ...list, student: 'b' })).rejects.toMatchObject({ status: 403 })
  await expect(run(pupil, { ...review, student: undefined })).rejects.toMatchObject({ status: 403 })
  await expect(run(teacher, submit)).rejects.toMatchObject({ status: 403 })
  for (const op of [list, review]) await expect(run({ ...teacher, uid: 'other' }, op)).rejects.toMatchObject({ status: 403 })
  delete docs['grupo_alumnos/g_a']
  await expect(run(pupil, list)).rejects.toMatchObject({ status: 403 })
  expect(await run(teacher, list)).toEqual([])
  await expect(run(teacher, review)).rejects.toMatchObject({ status: 403 })
})
it('requires exact assignment, published course, enrollment and competency', async () => {
  const { run, docs } = fixture()
  for (const key of ['group','course','skill','block'])
    await expect(run(pupil, { ...submit, [key]: 'other' })).rejects.toMatchObject({ status: 403 })
  await expect(run(pupil, { ...submit, course: 'a/b' })).rejects.toMatchObject({ status: 400 })
  docs['cursos/c'].publicado = false
  await expect(run(pupil, submit)).rejects.toMatchObject({ status: 403 })
  docs['cursos/c'].publicado = true
  docs['curso_grupos/c_g'].grupo_id = 'other'
  await expect(run(pupil, submit)).rejects.toMatchObject({ status: 403 })
})
it('requires consent, bounded fields and three explicit decisions plus a comment', async () => {
  const { run } = fixture()
  await expect(run(pupil, { ...submit, confirmed: false })).rejects.toMatchObject({ status: 403 })
  for (const source of ['  ', 8, 'x'.repeat(401)]) {
    await expect(run(pupil, { ...submit, work: { ...work, source } })).rejects.toMatchObject({ status: 400 })
  }
  await run(pupil, submit)
  for (const invalid of [{ checks: [true] }, { checks: ['yes',true,false] }, { feedback: '  ' }])
    await expect(run(teacher, { ...review, assessment: { ...assessment, ...invalid } })).rejects.toMatchObject({ status: 400 })
})
