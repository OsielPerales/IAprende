import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, deleteDoc, writeBatch, setDoc, updateDoc, getDoc, getDocs, collection, query, where } from 'firebase/firestore'
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Use npm run test:rules; production is never a test target.')
let env
const profile = (id, rol = 'alumno') => ({ id, rol, email: `${id}@example.test`, nombre: id, apellido: '', created_at: '2026-10-30' })
const user = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } }).firestore()
before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-iaprende', firestore: { rules: await readFile('firestore.rules', 'utf8') } }) })
after(async () => { await env?.cleanup() })
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    for (const [id, role] of [['a', 'alumno'], ['b', 'alumno'], ['t', 'maestro'], ['other', 'maestro'], ['admin', 'admin']]) await setDoc(doc(ctx.firestore(), 'usuarios', id), profile(id, role))
    await setDoc(doc(ctx.firestore(), 'notificaciones', 'n'), { destinatario_id: 'a', leida: false, cuerpo: 'Privado' })
    await setDoc(doc(ctx.firestore(), 'grupos', 'g'), { maestro_id: 't' })
    await setDoc(doc(ctx.firestore(), 'bloques', 'b'), { curso_id: 'c' })
    await setDoc(doc(ctx.firestore(), 'respuestas', 'r'), { alumno_id: 'a', calificacion: null, respuestas: {}, bloque_id: 'b', enviado_at: '2026-10-30' })
    await setDoc(doc(ctx.firestore(), 'alumno_analytics', 'a'), { summary: 'Privado' })
  })
})
test('registration cannot create admin or teacher, normal pupil succeeds', async () => {
  const db = user('new')
  await assertFails(setDoc(doc(db, 'usuarios', 'new'), profile('new', 'admin')))
  await assertFails(setDoc(doc(db, 'usuarios', 'new'), profile('new', 'maestro')))
  await assertSucceeds(setDoc(doc(db, 'usuarios', 'new'), profile('new')))
})
test('self profile edit preserves role, ID and email; admin may promote', async () => {
  const db = user('a')
  await assertSucceeds(updateDoc(doc(db, 'usuarios', 'a'), { nombre: 'Ana' }))
  for (const change of [{ rol: 'admin' }, { rol: 'maestro' }, { id: 'b' }, { email: 'other@test' }]) await assertFails(updateDoc(doc(db, 'usuarios', 'a'), change))
  await assertSucceeds(updateDoc(doc(user('admin'), 'usuarios', 'a'), { rol: 'maestro' }))
})
test('pupil queries work only for personal grades and requests', async () => {
  const db = user('a')
  await assertFails(getDocs(collection(db, 'respuestas')))
  await assertSucceeds(getDocs(query(collection(db, 'respuestas'), where('alumno_id', '==', 'a'))))
  await assertFails(getDoc(doc(user('b'), 'respuestas', 'r')))
  await assertSucceeds(getDoc(doc(user('t'), 'respuestas', 'r')))
  await assertFails(getDocs(collection(db, 'solicitudes_inscripcion')))
  await assertSucceeds(getDocs(query(collection(db, 'solicitudes_inscripcion'), where('alumno_id', '==', 'a'))))
})
test('notification read marking changes only leida and preserves body', async () => {
  await assertSucceeds(updateDoc(doc(user('a'), 'notificaciones', 'n'), { leida: true }))
  await assertFails(updateDoc(doc(user('a'), 'notificaciones', 'n'), { cuerpo: 'changed' }))
  await assertFails(updateDoc(doc(user('b'), 'notificaciones', 'n'), { leida: true }))
  await assertSucceeds(getDocs(query(collection(user('a'), 'notificaciones'), where('destinatario_id', '==', 'a'))))
})
test('analytics and AI quotas cannot be written from the client', async () => {
  await assertSucceeds(getDoc(doc(user('a'), 'alumno_analytics', 'a')))
  await assertFails(getDoc(doc(user('b'), 'alumno_analytics', 'a')))
  await assertSucceeds(getDoc(doc(user('b'), 'alumno_analytics', 'b'))) // absent personal document is readable
  await assertFails(setDoc(doc(user('admin'), 'alumno_analytics', 'a'), { summary: 'forged' }))
  await assertFails(setDoc(doc(user('a'), 'ai_usage', 'a'), { dayCount: 0 }))
})
async function setupClass() {
  const teacher = user('t')
  await setDoc(doc(teacher, 'grupo_alumnos', 'g_a'), { grupo_id: 'g', alumno_id: 'a' })
  await setDoc(doc(teacher, 'curso_grupos', 'c_g'), { grupo_id: 'g', curso_id: 'c' })
}
test('pupil cannot self-grade or impersonate another author', async () => {
  await setupClass()
  const db = user('a'), base = { alumno_id: 'a', bloque_id: 'b', respuestas: {}, calificacion: null, enviado_at: '2026' }
  await assertSucceeds(setDoc(doc(db, 'respuestas', 'new'), base))
  await assertFails(setDoc(doc(db, 'respuestas', 'forged'), { ...base, calificacion: 100 }))
  await assertFails(setDoc(doc(db, 'respuestas', 'forged'), { ...base, alumno_id: 'b' }))
  await assertFails(updateDoc(doc(db, 'respuestas', 'r'), { calificacion: 100 }))
  await assertSucceeds(updateDoc(doc(user('t'), 'respuestas', 'r'), { grupo_revision: 'g', calificacion: 80, feedback_maestro: 'Bien' }))
  await assertFails(updateDoc(doc(user('t'), 'respuestas', 'r'), { calificacion: 101 }))
})
test('progress ownership and course are immutable', async () => {
  const ref = doc(user('a'), 'progreso_alumno', 'a_c')
  await assertSucceeds(getDoc(ref)) // first visit must load a missing progress document
  await assertSucceeds(setDoc(ref, { userId: 'a', cursoId: 'c', bloques_completados: [] }))
  await assertSucceeds(updateDoc(ref, { bloques_completados: ['b'] }))
  await assertFails(updateDoc(ref, { userId: 'b' }))
  await assertFails(updateDoc(ref, { cursoId: 'other' }))
})
test('ethical responses preserve authorship across updates', async () => {
  const ref = doc(user('a'), 'caso_etico_respuestas', 'block_a')
  await assertSucceeds(setDoc(ref, { userId: 'a', bloque_id: 'block', respuestas: ['Respuesta'], created_at: '2026' }))
  await assertSucceeds(updateDoc(ref, { respuestas: ['Actualizada'] }))
  await assertFails(updateDoc(doc(user('b'), 'caso_etico_respuestas', 'block_a'), { respuestas: ['Falsa'] }))
  await assertFails(updateDoc(ref, { userId: 'b' }))
})
test('enrollment requires pending state; only staff decides; no reassignment', async () => {
  const ref = doc(user('a'), 'solicitudes_inscripcion', 'g_a')
  const base = { grupo_id: 'g', alumno_id: 'a', estado: 'pendiente', updated_at: '2026' }
  await assertFails(setDoc(ref, { ...base, estado: 'aprobada' }))
  await assertSucceeds(setDoc(ref, base))
  await assertFails(updateDoc(ref, { estado: 'aprobada' }))
  await assertFails(updateDoc(doc(user('t'), 'solicitudes_inscripcion', 'g_a'), { estado: 'aprobada', alumno_id: 'b' }))
  await assertSucceeds(updateDoc(doc(user('t'), 'solicitudes_inscripcion', 'g_a'), { estado: 'rechazada' }))
  await assertSucceeds(updateDoc(ref, { estado: 'pendiente', mensaje: 'Otra vez' }))
})
test('anonymous and signed-out clients cannot read data', async () => {
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'cursos')))
  const db = env.authenticatedContext('anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore()
  await assertFails(getDocs(collection(db, 'cursos')))
})
test('only staff may add feedback and it must be a string of up to 2000 characters', async () => {
  await setupClass()
  const response = doc(user('t'), 'respuestas', 'r')
  await assertFails(updateDoc(doc(user('a'), 'respuestas', 'r'), { feedback_maestro: 'Bien' }))
  await assertFails(updateDoc(response, { grupo_revision: 'g', feedback_maestro: { text: 'Bien' } }))
  await assertFails(updateDoc(response, { grupo_revision: 'g', feedback_maestro: 'a'.repeat(2001) }))
  await assertSucceeds(updateDoc(response, { grupo_revision: 'g', feedback_maestro: 'a'.repeat(2000) }))
})

test('personal analytics are private even when the instructor teaches the pupil', async () => {
  await assertFails(getDoc(doc(user('t'), 'alumno_analytics', 'a')))
  await assertFails(getDocs(collection(user('t'), 'alumno_analytics')))
  await assertSucceeds(getDoc(doc(user('admin'), 'alumno_analytics', 'a')))
})
test('teachers manage their own groups and only admins can transfer them', async () => {
  const owner = user('t'), other = user('other')
  await assertSucceeds(setDoc(doc(owner, 'grupos', 'new'), { maestro_id: 't' }))
  await assertFails(setDoc(doc(owner, 'grupos', 'invalid'), { maestro_id: 'other' }))
  await assertFails(updateDoc(doc(other, 'grupos', 'g'), { maestro_id: 'other' }))
  await assertFails(updateDoc(doc(owner, 'grupos', 'g'), { maestro_id: 'other' }))
  await assertFails(deleteDoc(doc(other, 'grupos', 'g')))
  await assertSucceeds(updateDoc(doc(user('admin'), 'grupos', 'g'), { maestro_id: 'other' }))
  await assertFails(updateDoc(doc(owner, 'grupos', 'g'), { nombre: 'Anterior' }))
  await assertSucceeds(updateDoc(doc(other, 'grupos', 'g'), { nombre: 'Nuevo' }))
})
test('enrolment, course assignment and batch removal follow group ownership', async () => {
  const owner = user('t'), other = user('other')
  const batch = writeBatch(owner)
  for (const [name, id, data] of [
    ['grupo_alumnos', 'g_a', { grupo_id: 'g', alumno_id: 'a' }],
    ['curso_grupos', 'c_g', { grupo_id: 'g', curso_id: 'c' }],
  ]) {
    const ref = doc(owner, name, id)
    await assertFails(setDoc(doc(other, name, id), data))
    await assertFails(setDoc(doc(owner, name, 'invalid'), data))
    await assertSucceeds(setDoc(ref, data))
    await assertFails(updateDoc(ref, { grupo_id: 'h' }))
    await assertFails(deleteDoc(doc(other, name, id)))
    batch.delete(ref)
  }
  batch.delete(doc(owner, 'grupos', 'g'))
  await assertSucceeds(batch.commit())
})
test('a different instructor cannot approve the request', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'solicitudes_inscripcion', 'g_a'),
    { grupo_id: 'g', alumno_id: 'a', estado: 'pendiente' }))
  await assertFails(updateDoc(doc(user('other'), 'solicitudes_inscripcion', 'g_a'), { estado: 'aprobada' }))
  const owner = user('t'), batch = writeBatch(owner)
  batch.update(doc(owner, 'solicitudes_inscripcion', 'g_a'), { estado: 'aprobada' })
  batch.set(doc(owner, 'grupo_alumnos', 'g_a'), { grupo_id: 'g', alumno_id: 'a' })
  await assertSucceeds(batch.commit())
})
test('grading checks the current owner, pupil and course together on each write', async () => {
  const teacher = user('t'), other = user('other')
  const response = doc(teacher, 'respuestas', 'r')
  const review = { calificacion: 83, grupo_revision: 'g' }
  await setupClass()
  await assertFails(updateDoc(response, { calificacion: 83 }))
  await assertFails(updateDoc(doc(other, 'respuestas', 'r'), review))
  await assertSucceeds(updateDoc(response, review))
  await assertFails(updateDoc(doc(other, 'respuestas', 'r'), { feedback_maestro: 'Cambio' }))
  await assertSucceeds(deleteDoc(doc(teacher, 'curso_grupos', 'c_g')))
  await assertFails(updateDoc(response, { calificacion: 90 }))
  await assertSucceeds(setDoc(doc(teacher, 'curso_grupos', 'c_g'), { curso_id: 'c', grupo_id: 'g' }))
  await assertSucceeds(deleteDoc(doc(teacher, 'grupo_alumnos', 'g_a')))
  await assertFails(updateDoc(response, { calificacion: 91 }))
  await assertSucceeds(updateDoc(doc(user('admin'), 'respuestas', 'r'), { calificacion: 92 }))
})

test('read-only preflight counts legacy and incomplete references without printing identities', async () => {
  const { initializeApp, deleteApp } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  const { inspectLinks } = await import('../scripts/check-teaching-links.mjs')
  const app = initializeApp({ projectId: 'demo-iaprende' }, 'check-links')
  try {
    const db = getFirestore(app)
    await setupClass()
    await db.collection('grupo_alumnos').doc('legacy').set({ grupo_id: 'g', alumno_id: 'b' })
    await db.collection('curso_grupos').doc('incomplete').set({ grupo_id: 'g' })
    const { deepStrictEqual } = await import('node:assert/strict')
    deepStrictEqual(await inspectLinks(db), {
      grupo_alumnos: { total: 2, malformed: 0, nonCanonical: 1 },
      curso_grupos: { total: 2, malformed: 1, nonCanonical: 0 },
    })
  } finally { await deleteApp(app) }
})

test('only an admin can read a daily usage document and clients cannot change it', async () => {
  const ref = uid => doc(user(uid), 'ai_metrics', '2026-12-13')
  await assertFails(getDoc(ref('a')))
  await assertFails(getDoc(ref('t')))
  await assertSucceeds(getDoc(ref('admin')))
  await assertFails(getDocs(collection(user('admin'), 'ai_metrics')))
  await assertFails(setDoc(ref('admin'), { tutor: { requests: 0 } }))
})

test('academy decisions are server-only, reports are private and publishing requires the backend', async () => {
  for (const path of ['academy_reviews/c', 'academy_reviews/c/history/1', 'academy_reviews/c/decisions/1', 'academy_projects/p', 'academy_publications/p']) {
    await assertFails(getDoc(doc(user('a'), path)))
    await assertFails(getDoc(doc(user('t'), path)))
    await assertSucceeds(getDoc(doc(user('admin'), path)))
    await assertFails(setDoc(doc(user('admin'), path), { estado: 'autorizado' }))
  }
  const course = doc(user('t'), 'cursos/c')
  await assertFails(setDoc(course, { publicado: true }))
  await assertSucceeds(setDoc(course, { publicado: false, maestro_id: 't' }))
  await assertFails(updateDoc(course, { publicado: true }))
  await assertFails(updateDoc(doc(user('admin'), 'cursos/c'), { publicado: true }))
  await assertFails(updateDoc(doc(user('other'), 'cursos/c'), { maestro_id: 'other' }))
  await assertSucceeds(updateDoc(course, { titulo: 'Curso' }))
})

test('knowledge stays private and revisions separate approval from changes', async () => {
  const record = { title: 'Guía', area: 'Calidad', kind: 'procedimiento', body: 'Paso 1\nPaso 2', source: 'Manual', author: 'admin', revision: 1, updated: '2026-12-14', state: 'draft' }
  const ref = doc(user('admin'), 'academy_knowledge/r')
  await assertFails(setDoc(ref, { ...record, state: 'approved' }))
  await assertFails(setDoc(ref, { ...record, title: '  ' }))
  await assertFails(setDoc(ref, { ...record, body: 'x'.repeat(4001) }))
  await assertSucceeds(setDoc(ref, record))
  for (const uid of ['a','t']) {
    const db = user(uid)
    await assertFails(getDoc(doc(db,'academy_knowledge/r')))
    await assertFails(getDocs(collection(db,'academy_knowledge')))
    await assertFails(setDoc(doc(db,'academy_knowledge/test'), { ...record, author: uid }))
  }
  await assertFails(updateDoc(ref, { revision: 2, state: 'approved', body: 'Cambio' }))
  await assertSucceeds(updateDoc(ref, { revision: 2, state: 'approved' }))
  await assertFails(updateDoc(ref, { revision: 3, body: 'Cambio' }))
  await assertFails(updateDoc(ref, { revision: 2, state: 'draft' }))
  await assertSucceeds(updateDoc(ref, { revision: 3, state: 'draft' }))
  await assertSucceeds(updateDoc(ref, { revision: 4, body: 'Mejora' }))
  await assertFails(deleteDoc(ref))
})

test('transfer files are server-only, including for staff', async () => {
  for (const uid of ['a','t','admin']) {
    const journal = doc(user(uid), 'academy_transfer/a/memory/journal')
    await assertFails(setDoc(journal, { version: 1, events: [] }))
    await assertFails(getDoc(journal))
    const impact = doc(user(uid), 'academy_transfer/g/courses/c/skills/s-example/measurements/1')
    await assertFails(setDoc(impact, { version: 1 }))
    await assertFails(getDoc(impact))
    const ref = doc(user(uid), 'academy_transfer/g/courses/c/skills/s-example/students/a')
    await assertFails(setDoc(ref, { version: 1, student: 'a' }))
    await assertFails(getDoc(ref))
  }
})
test('only admin can freeze an approved resource revision with a new draft', async () => {
  const db = user('admin')
  const original = doc(db, 'academy_knowledge', 'k')
  await assertSucceeds(setDoc(original, { title: 'A', area: 'B', source: 'C', body: 'D',
    kind: 'documento', state: 'draft', author: 'admin', updated: '2026-12-18', revision: 1 }))
  function createDraft(revision) {
    const batch = writeBatch(db)
    batch.set(doc(db, 'cursos', 'new'), { maestro_id: 'admin', publicado: false })
    batch.set(doc(db, 'academy_origins', 'new'), { resource: 'k', revision })
    return batch.commit()
  }
  await assertFails(createDraft(1))
  await assertSucceeds(updateDoc(original, { state: 'approved', revision: 2 }))
  await assertFails(createDraft(1))
  await assertSucceeds(createDraft(2))
  await assertFails(getDoc(doc(user('a'), 'academy_origins', 'new')))
  await assertFails(getDoc(doc(user('t'), 'academy_origins', 'new')))
  await assertFails(updateDoc(doc(db, 'academy_origins', 'new'), { revision: 3 }))
})
