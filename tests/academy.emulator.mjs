import assert from 'node:assert/strict'
import { test } from 'node:test'
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw Error('Local Firestore emulator required')
process.env.GCLOUD_PROJECT = 'demo-iaprende'
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON
const { db } = await import('../functions/lib/firebaseAdmin.js')
const { handleReview, automaticAudits, publishCourse, prepareDraft } = await import('../functions/lib/auditService.js')
const who = { uid: 'admin', role: 'admin' }
const proceso = { area: 'Área interna', paso: 'Registro doble', causa: 'repeticion', casosMes: 120, minutosActuales: 15, minutosMeta: 5, fuente: 'Bitácora de marzo' }
const brief = { proceso, necesidad: 'Mejorar tiempos', evidencia: 'Registro de pasos', modo: 'semi', nivel: 'inicial',
  objetivo: 'procedimiento', minutos: 40, meta: 85, muestra: 1, destino: 'automatizacion' }
test('real transactions, approval history, automatic refresh and scoped results', async () => {
  const intake = await handleReview({ action: 'intake', proceso, destino: 'desarrollo', titulo: 'Taller', necesidad: brief.necesidad, evidencia: brief.evidencia }, who)
  const draft = (await db.doc('cursos/' + intake.cursoId).get()).data()
  assert.equal(draft.publicado, false)
  assert(!JSON.stringify(draft).includes(proceso.area))
  assert(!JSON.stringify(draft).includes(brief.necesidad))
  const initial = (await db.doc('academy_reviews/' + intake.cursoId).get()).data()
  assert.equal(initial.brief.necesidad, brief.necesidad)
  assert.equal(initial.report.phase, 'corregir')
  assert.equal(initial.brief.destino, 'desarrollo')
  assert.equal(initial.report.oportunidad.monthlyHours, 20)
  await assert.rejects(handleReview({ action: 'audit', cursoId: intake.cursoId, revision: 1, brief: { ...brief, proceso: { ...proceso, minutosMeta: 20 } } }, who), { status: 400 })
  const fill = await prepareDraft(intake.cursoId, who)
  const content = { generated: { descripcion: 'Caso', bloques: [{ tipo: 'texto', contenido: { html: '<p>Caso</p>' } }] }, focus: 'integral' }
  await fill(content, brief)
  await assert.rejects(fill(content, brief), { status: 409 })
  await assert.rejects(prepareDraft(intake.cursoId, who), { status: 409 })
  assert.equal((await db.collection('bloques').where('curso_id', '==', intake.cursoId).get()).size, 1)
  assert.equal((await db.doc('cursos/' + intake.cursoId).get()).get('diseno').necesidad, undefined)
  const id = db.collection('cursos').doc().id
  const course = db.doc('cursos/' + id), block = db.doc('bloques/' + id)
  const ref = db.doc('academy_reviews/' + id)
  const read = async () => (await ref.get()).data()
  await course.set({ maestro_id: 't', publicado: false, titulo: 'Proceso' })
  await assert.rejects(publishCourse(id, who), { status: 409 })
  await block.set({ curso_id: id, tipo: 'cuestionario', orden: 1, contenido: { preguntas: [
    { id: 'a', texto: 'Paso', tipo: 'abierta', puntos: 10 },
  ] } })
  await assert.rejects(publishCourse(id, { role: 'maestro', uid: 'other' }), { status: 403 })
  await publishCourse(id, { role: 'maestro', uid: 't' })
  assert.equal((await course.get()).get('publicado'), true)
  const request = { action: 'audit', cursoId: id, revision: 0, brief }
  await handleReview(request, who)
  assert.equal((await read()).report.phase, 'recopilar')
  await assert.rejects(handleReview(request, who), { status: 409 })
  await db.doc('curso_grupos/' + id).set({ curso_id: id, grupo_id: id })
  await db.doc('grupo_alumnos/' + id).set({ grupo_id: id, alumno_id: 'student' })
  const entry = { alumno_id: 'student', bloque_id: id, enviado_at: '2026-11-01', calificacion: 72, respuestas: { a: 'privado' } }
  const submission = db.doc('respuestas/' + id)
  await submission.set(entry)
  await db.doc('respuestas/' + id + '-outside').set({ ...entry, alumno_id: 'outsider', calificacion: 10 })
  await automaticAudits()
  assert.equal((await read()).revision, 1)
  await handleReview({ ...request, revision: 1, brief: { ...brief, modo: 'auto' } }, who)
  assert.equal((await read()).report.mean, 72)
  assert.equal((await read()).report.phase, 'reforzar')
  assert(!JSON.stringify(await read()).includes('privado'))
  await automaticAudits()
  assert.equal((await read()).revision, 2)
  await submission.update({ calificacion: 92 })
  await assert.rejects(handleReview({ action: 'aceptar', cursoId: id, revision: 2, nota: 'De acuerdo' }, who), { status: 409 })
  await automaticAudits()
  const record = await read()
  assert.equal(record.revision, 3)
  assert.deepEqual(record.brief.proceso, proceso)
  assert.equal(record.previousMean, 72)
  assert.equal(record.report.phase, 'transferir')
  const decision = { action: 'proyecto', cursoId: id, revision: 3, nota: 'Prototipo de registro' }
  const { projectId } = await handleReview(decision, who)
  const project = (await db.doc('academy_projects/' + projectId).get()).data()
  assert.equal(project.estado, 'propuesta')
  assert.equal(project.oportunidad.monthlyHours, 20)
  assert.deepEqual(project.brief.proceso, proceso)
  await assert.rejects(handleReview(decision, who), { status: 409 })
  assert.equal((await ref.collection('history').get()).size, 3)
  assert.equal((await ref.collection('decisions').get()).size, 1)
  await block.update({ orden: 2 })
  await automaticAudits()
  await block.update({ orden: 3 })
  await assert.rejects(handleReview({ ...decision, revision: 4 }, who), { status: 409 })
  await db.terminate()
})
