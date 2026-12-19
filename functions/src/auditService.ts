import { continuousSummary } from './continuousService.js'
import { cleanProcess, validProcess } from './opportunity.js'
import type { composeCourse } from './ai/courseGenerator.js'
import type { Design } from './ai/director.js'
import { digest, fingerprint } from './courseVersionCore.js'
import { versionContent, publishVersion } from './courseVersionService.js'
import { db } from './firebaseAdmin.js'
import { evaluate, inspect, validBrief, type Brief } from './audit.js'
import { HttpError, documentId, requireAdmin, text, type Identity } from './security/http.js'

type Tx = FirebaseFirestore.Transaction
const collection = 'academy_reviews'
const now = () => new Date().toISOString()

async function readCourse(tx: Tx, id: string) {
  const v = await versionContent(tx,id)
  return { title:v.content.titulo, blocks:v.content.bloques, course:v.course, version:v.hash, verified:v.manifest.exists }
}

export async function publishCourse(id: string, who: Identity, request: Record<string, unknown> = {}) {
  return publishVersion(id,who,request)
}

async function cohort(tx: Tx, id: string, examId: string, version: string) {
  const submissions = await tx.get(db.collection('respuestas').where('bloque_id','==',examId))
  // New responses pin the release and enrollment at submission. Legacy data is retained
  // but is not evidence of performance against a provably identical instrument.
  return submissions.docs.filter(d => d.get('curso_id') === id && d.get('version_hash') === version && typeof d.get('grupo_id_entrega') === 'string').map(d => ({
    alumno_id:d.get('alumno_id'), enviado_at:d.get('enviado_at'), respuestas:d.get('respuestas'), calificacion:d.get('calificacion'),
  }))
}

async function measure(tx: Tx, id: string, brief: Brief) {
  const { title, blocks, version, verified } = await readCourse(tx, id)
  const { exam } = inspect(title, blocks)
  const entries = exam && verified ? await cohort(tx, id, exam.id, version) : []
  const report = evaluate(title, blocks, brief, entries)
  const continuous = await continuousSummary(tx,id)
  return { title, version, report, continuous, digest: digest([version, report, continuous]) }
}

export async function runAudit(id: string, request?: { brief: Brief; actor: string; revision: number }) {
  const ref = db.collection(collection).doc(id)
  return db.runTransaction(async tx => {
    const previous = (await tx.get(ref)).data()
    if (!request && previous?.brief?.modo !== 'auto') return
    if (request && (previous?.revision ?? 0) !== request.revision) throw new HttpError(409, 'Hay otra revisión. Recarga antes de guardar.')
    const brief: Brief = request?.brief ?? previous?.brief
    const { version, report, continuous, digest } = await measure(tx, id, brief)
    const at = now()
    if (!request && previous?.digest === digest) {
      tx.update(ref, { checkedAt: at, errorAt: null })
      return
    }
    const revision = (previous?.revision ?? 0) + 1
    const comparable = previous?.version === version && previous?.brief?.meta === brief.meta &&
      previous?.brief?.muestra === brief.muestra && previous?.brief?.objetivo === brief.objetivo
    const record = { revision, brief, report, continuous, version, digest, comparable, actor: request?.actor ?? 'scheduler',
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
    const version = fingerprint({titulo:title,descripcion:'',bloques:[]})
    const report = evaluate(title, [], brief, [])
    const record = { revision: 1, actor: who.uid, brief, report, version, digest: digest([version,report]), at, checkedAt: at }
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
  if (!course.exists || !review.exists || course.get('publicado') !== false || course.get('version_discarded') === true || !existing.empty)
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
