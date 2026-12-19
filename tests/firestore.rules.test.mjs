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
  await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'cursos','c'),{maestro_id:'t',publicado:true});await updateDoc(doc(ctx.firestore(),'bloques','b'),{tipo:'cuestionario'})})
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


test('published courses and blocks are immutable; versioned submissions pin the instrument', async()=>{
  await setupClass()
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore()
    await setDoc(doc(db,'cursos','c'),{maestro_id:'t',publicado:true,familia_id:'c',numero_version:1,version_hash:'hash-v1'})
    await updateDoc(doc(db,'bloques','b'),{tipo:'cuestionario',orden:1,contenido:{}})
    await setDoc(doc(db,'cursos','draft'),{maestro_id:'t',publicado:false,familia_id:'c',base_version:'c'})
  })
  for(const uid of ['t','other','admin']){
    const db=user(uid)
    await assertFails(updateDoc(doc(db,'cursos','c'),{titulo:'alterado'}))
    await assertFails(updateDoc(doc(db,'cursos','c'),{publicado:false}))
    await assertFails(deleteDoc(doc(db,'cursos','c')))
    await assertFails(updateDoc(doc(db,'bloques','b'),{curso_id:'draft'}))
    await assertFails(deleteDoc(doc(db,'bloques','b')))
    await assertFails(setDoc(doc(db,'bloques','new'),{curso_id:'c',tipo:'texto'}))
    await assertFails(setDoc(doc(db,'academy_course_versions','c'),{hash:'fake'}))
  }
  await assertSucceeds(setDoc(doc(user('t'),'bloques','new'),{curso_id:'draft',tipo:'texto'}))
  await assertFails(updateDoc(doc(user('other'),'bloques','new'),{tipo:'imagen'}))
  await assertFails(updateDoc(doc(user('t'),'cursos','draft'),{base_version:'fake'}))
  await assertFails(deleteDoc(doc(user('t'),'cursos','draft')))
  const base={alumno_id:'a',bloque_id:'b',respuestas:{},calificacion:null,enviado_at:'2026',curso_id:'c',version_hash:'hash-v1',grupo_id_entrega:'g'}
  const ref=doc(user('a'),'respuestas',JSON.stringify(['a','b']))
  await assertFails(setDoc(ref,{...base,version_hash:'fake'}))
  await assertFails(setDoc(ref,{...base,grupo_id_entrega:'fake'}))
  await assertFails(setDoc(doc(user('a'),'respuestas','duplicate'),base))
  await assertSucceeds(setDoc(ref,base))
  await assertFails(updateDoc(ref,{version_hash:'fake'}))
  await assertFails(updateDoc(doc(user('admin'),'respuestas',JSON.stringify(['a','b'])),{version_hash:'fake'}))
})

test('a batch can create course and first block, but cannot write discarded drafts or forge version fields', async()=>{
  const t=user('t')
  const batch=writeBatch(t)
  batch.set(doc(t,'cursos','fresh'),{maestro_id:'t',publicado:false,titulo:'Borrador'})
  batch.set(doc(t,'bloques','fresh'),{curso_id:'fresh',tipo:'texto',orden:1})
  await assertSucceeds(batch.commit())
  await assertFails(setDoc(doc(t,'cursos','fake'),{maestro_id:'t',publicado:false,familia_id:'c'}))
  await assertFails(setDoc(doc(t,'bloques','fake'),{curso_id:'fresh',origen_bloque:'b',tipo:'texto'}))
  await assertFails(updateDoc(doc(t,'cursos','fresh'),{maestro_id:'other'}))
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'cursos','discarded'),{maestro_id:'t',publicado:false,familia_id:'c',version_discarded:true})
    await setDoc(doc(ctx.firestore(),'bloques','discarded'),{curso_id:'discarded',tipo:'texto',orden:1})
  })
  await assertFails(updateDoc(doc(t,'bloques','discarded'),{tipo:'imagen'}))
  await assertFails(deleteDoc(doc(t,'bloques','discarded')))
  await assertFails(setDoc(doc(t,'curso_grupos','discarded_g'),{curso_id:'discarded',grupo_id:'g'}))
})

test('expedientes de actualización y evidencia son privados incluso para titulares y administrador; no se escriben ni leen directamente', async()=>{
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'academy_update_tasks','task'),{pupil:'a',owner:'t',status:'pending',revision:0})
    await setDoc(doc(ctx.firestore(),'academy_update_tasks','task','history','1'),{action:'submit',evidence:'sintética'})
  })
  for(const uid of ['a','t','admin']){
    const client=user(uid),task=doc(client,'academy_update_tasks','task'),event=doc(client,'academy_update_tasks','task','history','1')
    await assertFails(getDoc(task));await assertFails(getDoc(event));await assertFails(updateDoc(task,{status:'accepted'}))
    await assertFails(setDoc(event,{action:'review'}));await assertFails(deleteDoc(event))
  }
})
