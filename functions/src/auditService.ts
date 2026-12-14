import { cleanProcess, validProcess } from './opportunity.js'
import type { composeCourse } from './ai/courseGenerator.js'
import type { Design } from './ai/director.js'
import { createHash } from 'node:crypto'
import { db } from './firebaseAdmin.js'
import { evaluate, inspect, validBrief, type Brief } from './audit.js'
import { HttpError, documentId, requireAdmin, requireStaff, text, type Identity } from './security/http.js'

type Tx = FirebaseFirestore.Transaction
const collection = 'academy_reviews'
const now = () => new Date().toISOString()

async function readCourse(tx: Tx, id: string) {
  const course = await tx.get(db.collection('cursos').doc(id))
  if (!course.exists) throw new HttpError(404, 'Curso no disponible.')
  const snapshot = await tx.get(db.collection('bloques').where('curso_id', '==', id))
  const blocks = snapshot.docs.map(d => ({
    id: d.id, tipo: String(d.get('tipo')), contenido: d.get('contenido'), orden: d.get('orden'),
  })).sort((a, b) => a.orden - b.orden)
  const title = String(course.get('titulo') ?? '')
  const hash = createHash('sha256').update(JSON.stringify([title, course.get('descripcion')]))
  for (const b of snapshot.docs) hash.update(b.id + ':' + b.updateTime.valueOf())
  return { title, blocks, course, version: hash.digest('hex') }
}

export async function publishCourse(id: string, who: Identity) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const { title, blocks, course, version } = await readCourse(tx, id)
    if (who.role !== 'admin' && who.uid !== course.get('maestro_id')) throw new HttpError(403, 'Solo el titular o administración puede publicar.')
    const result = inspect(title, blocks)
    if (result.blocked) throw new HttpError(409, result.findings.find(f => f.error)!.action)
    tx.update(course.ref, { publicado: true })
    tx.create(db.collection('academy_publications').doc(), { cursoId: id, version, actor: who.uid, at: now(), avisos: result.findings.length })
    return { publicado: true }
  })
}

async function cohort(tx: Tx, id: string, examId: string) {
  const assigned = await tx.get(db.collection('curso_grupos').where('curso_id', '==', id))
  const enrolled = new Set<string>()
  for (const group of assigned.docs) {
    const members = await tx.get(db.collection('grupo_alumnos').where('grupo_id', '==', group.get('grupo_id')))
    for (const m of members.docs) enrolled.add(m.get('alumno_id'))
  }
  const submissions = await tx.get(db.collection('respuestas').where('bloque_id', '==', examId))
  return submissions.docs.filter(d => enrolled.has(d.get('alumno_id'))).map(d => ({
    alumno_id: d.get('alumno_id'), enviado_at: d.get('enviado_at'), respuestas: d.get('respuestas'), calificacion: d.get('calificacion'),
  }))
}

async function measure(tx: Tx, id: string, brief: Brief) {
  const { title, blocks, version } = await readCourse(tx, id)
  const { exam } = inspect(title, blocks)
  const entries = exam ? await cohort(tx, id, exam.id) : []
  const report = evaluate(title, blocks, brief, entries)
  const digest = createHash('sha256').update(JSON.stringify([version, report])).digest('hex')
  return { title, version, report, digest }
}

export async function runAudit(id: string, request?: { brief: Brief; actor: string; revision: number }) {
  const ref = db.collection(collection).doc(id)
  return db.runTransaction(async tx => {
    const previous = (await tx.get(ref)).data()
    if (!request && previous?.brief?.modo !== 'auto') return
    if (request && (previous?.revision ?? 0) !== request.revision) throw new HttpError(409, 'Hay otra revisión. Recarga antes de guardar.')
    const brief: Brief = request?.brief ?? previous?.brief
    const { version, report, digest } = await measure(tx, id, brief)
    const at = now()
    if (!request && previous?.digest === digest) {
      tx.update(ref, { checkedAt: at, errorAt: null })
      return
    }
    const revision = (previous?.revision ?? 0) + 1
    const comparable = previous?.version === version && previous?.brief?.meta === brief.meta &&
      previous?.brief?.muestra === brief.muestra && previous?.brief?.objetivo === brief.objetivo
    const record = { revision, brief, report, version, digest, comparable, actor: request?.actor ?? 'scheduler',
      at, checkedAt: at, previousPhase: previous?.report.phase ?? null, previousMean: previous?.report.mean ?? null }
    tx.set(ref, record)
    tx.create(ref.collection('history').doc(String(revision)), record)
    return { revision }
  })
}

export async function handleReview(body: Record<string, unknown>, who: Identity) {
  requireAdmin(who)
  if (body.action === 'intake') {
    const title = text(body, 'titulo', 120).trim()
    const necesidad = text(body, 'necesidad', 600).trim()
    const evidencia = text(body, 'evidencia', 300).trim()
    if (body.proceso !== undefined && !validProcess(body.proceso)) throw new HttpError(400, 'Datos de proceso inválidos.')
    const brief: Brief = { necesidad, evidencia, modo: 'semi', objetivo: 'auto', nivel: 'intermedio',
      ...(body.proceso && { proceso: cleanProcess(body.proceso) }),
      minutos: 45, meta: 80, muestra: 5, destino: 'academia' }
    if (body.destino !== undefined) brief.destino = body.destino as Brief['destino']
    if (!validBrief(brief)) throw new HttpError(400, 'Completa la necesidad y la evidencia.')
    const course = db.collection('cursos').doc()
    const ref = db.collection(collection).doc(course.id)
    const at = now()
    const version = createHash('sha256').update(JSON.stringify([title, ''])).digest('hex')
    const report = evaluate(title, [], brief, [])
    const digest = createHash('sha256').update(JSON.stringify([version, report])).digest('hex')
    const record = { revision: 1, actor: who.uid, brief, report, version, digest, at, checkedAt: at }
    const batch = db.batch()
    batch.create(course, { titulo: title, maestro_id: who.uid, descripcion: '', publicado: false, created_at: at })
    batch.create(ref, record)
    batch.create(ref.collection('history').doc('1'), record)
    await batch.commit()
    return { cursoId: course.id }
  }
  const id = documentId(body, 'cursoId')
  const revision = body.revision
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) throw new HttpError(400, 'Revisión inválida.')
  if (body.action === 'audit') {
    if (!validBrief(body.brief)) throw new HttpError(400, 'Revisa necesidad, evidencia, meta, muestra y duración.')
    const { nivel, minutos, evidencia, modo, necesidad, objetivo, meta, muestra, destino } = body.brief
    return runAudit(id, { actor: who.uid, revision, brief: {
      nivel, minutos, evidencia: evidencia.trim(), modo, necesidad: necesidad.trim(), objetivo, meta, muestra, destino,
      ...(body.brief.proceso && { proceso: cleanProcess(body.brief.proceso) }),
    } })
  }
  if (typeof body.action !== 'string' || !['aceptar', 'replantear', 'proyecto'].includes(body.action))
    throw new HttpError(400, 'Acción inválida.')
  const note = text(body, 'nota', 600).trim()
  const ref = db.collection(collection).doc(id)
  return db.runTransaction(async tx => {
    const record = (await tx.get(ref)).data()
    if (!record || record.revision !== revision || record.decision) throw new HttpError(409, 'Revisión vencida o ya atendida.')
    if (record.errorAt) throw new HttpError(409, 'La última revisión falló. Repite la auditoría antes de decidir.')
    const { digest, title } = await measure(tx, id, record.brief)
    if (record.digest !== digest) throw new HttpError(409, 'El contenido o los resultados cambiaron. Repite la auditoría.')
    const decision = { action: body.action, note, actor: who.uid, at: now() }
    tx.update(ref, { decision })
    tx.create(ref.collection('decisions').doc(String(revision)), decision)
    if (body.action === 'proyecto') {
      const project = db.collection('academy_projects').doc()
      tx.create(project, { cursoId: id, title, revision, brief: record.brief, decision, estado: 'propuesta',
        ...(record.report.oportunidad && { oportunidad: record.report.oportunidad }),
        estrategia: record.report.next, fase: record.report.phase, media: record.report.mean })
      return { projectId: project.id }
    }
    return { revision }
  })
}

export async function automaticAudits() {
  const active = await db.collection(collection).where('brief.modo', '==', 'auto').get()
  let errors = 0
  for (const ref of active.docs) {
    try { await runAudit(ref.id) }
    catch (err) {
      errors++
      await db.collection(collection).doc(ref.id).update({ errorAt: now() })
      if (err instanceof HttpError && err.status === 404) await ref.ref.update({ 'brief.modo': 'semi' })
    }
  }
  if (errors) throw Error('Auditorías pendientes de revisión: ' + errors)
}

// Keep a need attached to its original draft. Never replace an instructor's work.
export async function prepareDraft(id: string, who: Identity) {
  requireAdmin(who)
  const ref = db.collection('cursos').doc(id)
  const query = db.collection('bloques').where('curso_id', '==', id).limit(1)
  const [course, existing, review] = await Promise.all([ref.get(), query.get(), db.collection(collection).doc(id).get()])
  if (!course.exists || !review.exists || course.get('publicado') !== false || !existing.empty)
    throw new HttpError(409, 'Se requiere un borrador vacío con una ficha registrada.')
  return async ({ generated, focus }: Awaited<ReturnType<typeof composeCourse>>, design: Design) =>
    db.runTransaction(async tx => {
      const current = await tx.get(ref)
      const latest = await tx.get(review.ref)
      if (!current.updateTime?.isEqual(course.updateTime!) || !latest.updateTime?.isEqual(review.updateTime!) ||
          !(await tx.get(query)).empty) throw new HttpError(409, 'El borrador cambió. No se sustituyó su contenido.')
      const { nivel, minutos, evidencia } = design
      tx.update(ref, { objetivo_pedagogico: focus, generado_por_ia: true, diseno: { nivel, minutos, evidencia },
        descripcion: current.get('descripcion') || generated.descripcion })
      generated.bloques.forEach((block, i) => tx.create(db.collection('bloques').doc(), {
        curso_id: id, orden: i + 1, tipo: block.tipo, contenido: block.contenido, created_at: now(),
      }))
      return { cursoId: id, titulo: current.get('titulo'), bloquesCount: generated.bloques.length }
    })
}
