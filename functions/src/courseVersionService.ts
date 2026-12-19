import { db } from './firebaseAdmin.js'
import { inspect, evaluate } from './audit.js'
import { HttpError, documentId, requireStaff, text, type Identity } from './security/http.js'
import { mediaManifest, dueAt } from './continuousCore.js'
import { comparison, fingerprint, digest, isCompleted, makeNotification, notificationId, ordered, type CourseContent, type Policy, type BlockContent } from './courseVersionCore.js'

type Tx = FirebaseFirestore.Transaction
const now = () => new Date().toISOString()
const maxWrites = 350 // pilot ceiling, fail closed; no partial publication
const courses = () => db.collection('cursos')
const families = () => db.collection('academy_course_families')
const versions = () => db.collection('academy_course_versions')
function owner(who: Identity, course: FirebaseFirestore.DocumentSnapshot) {
  requireStaff(who)
  if (who.role !== 'admin' && course.get('maestro_id') !== who.uid) throw new HttpError(403, 'Solo titular o administración.')
}
export async function versionContent(tx: Tx, id: string) {
  const course = await tx.get(courses().doc(id))
  if (!course.exists) throw new HttpError(404, 'Curso no disponible.')
  const query = await tx.get(db.collection('bloques').where('curso_id','==',id).limit(101))
  if (query.size > 100) throw new HttpError(409, 'Curso supera el límite de 100 bloques del piloto.')
  const data = course.data()!
  if (typeof data.titulo !== 'string' || (data.descripcion !== undefined && typeof data.descripcion !== 'string')) throw new HttpError(409,'Ficha del curso inválida.')
  const content: CourseContent = { titulo: String(data.titulo ?? ''), descripcion: String(data.descripcion ?? ''),
    ...(data.objetivo_pedagogico !== undefined && { objetivo_pedagogico: data.objetivo_pedagogico }),
    ...(data.diseno !== undefined && { diseno: data.diseno }), ...(data.portada_url !== undefined && { portada_url: data.portada_url }),
    bloques: ordered(query.docs.map(d => ({ id: d.id, tipo: d.get('tipo'), orden: d.get('orden'), contenido: d.get('contenido'),
      inicio_pagina: d.get('inicio_pagina') === true, ...(d.get('origen_bloque') && { origen_bloque: d.get('origen_bloque') }) })) as BlockContent[]) }
  if (content.bloques.some(b => !Number.isSafeInteger(b.orden) || b.orden < 1 || !b.contenido || typeof b.contenido !== 'object' || Array.isArray(b.contenido)))
    throw new HttpError(409, 'Bloques inválidos.')
  if (new Set(content.bloques.map(b => b.orden)).size !== content.bloques.length) throw new HttpError(409, 'Orden de bloques duplicado.')
  if (new Set(content.bloques.map(b => b.origen_bloque ?? b.id)).size !== content.bloques.length) throw new HttpError(409,'Linaje de bloques duplicado.')
  let hash: string
  try { hash = fingerprint(content) } catch { throw new HttpError(409, 'Contenido no compatible con el versionado.') }
  const manifest = await tx.get(versions().doc(id))
  if (manifest.exists && (manifest.get('hash') !== hash || data.version_hash !== hash || data.publicado !== true || manifest.get('familiaId') !== data.familia_id || manifest.get('numero') !== data.numero_version))
    throw new HttpError(409, 'Integridad de versión publicada no coincide. No se usará para evaluar.')
  if (manifest.exists && manifest.get('media') && digest(manifest.get('media'))!==digest(mediaManifest(content,false))) throw new HttpError(409,'Manifiesto multimedia alterado.')
  if (data.version_hash && !manifest.exists) throw new HttpError(409, 'Falta el manifiesto publicado.')
  return { course, content, hash, manifest, docs: query.docs }
}
function manifestData(id: string, familiaId: string, numero: number, hash: string, content: CourseContent, who: Identity, at: string, extra: Record<string, unknown> = {}) {
  return { cursoId: id, familiaId, numero, hash, actor: who.uid, at, bloques: content.bloques.map(b => ({ id: b.id, origen: b.origen_bloque ?? b.id, hash: digest(b.contenido), tipo: b.tipo })), ...extra }
}
function publicData(familiaId: string, numero: number, hash: string) { return { publicado: true, familia_id: familiaId, numero_version: numero, version_hash: hash } }

// Capture a legacy baseline only with explicit staff action; do not backdate it.
export async function adoptLegacy(id: string, who: Identity) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const v = await versionContent(tx,id); owner(who,v.course)
    if (v.course.get('publicado') !== true) throw new HttpError(409,'Solo cursos publicados.')
    if (v.manifest.exists) return { cursoId: id, hash: v.hash, baseline: v.manifest.get('baseline') === true }
    const family = await tx.get(families().doc(id))
    if (family.exists || v.course.get('familia_id')) throw new HttpError(409,'Estado de versionado inconsistente.')
    const at = now()
    tx.create(families().doc(id), { head: id, numero: 1, draft: null, owner: v.course.get('maestro_id') })
    tx.create(versions().doc(id), manifestData(id,id,1,v.hash,v.content,who,at,{ baseline: true, historicalVerification: false, media:mediaManifest(v.content,false) }))
    tx.update(v.course.ref, publicData(id,1,v.hash))
    tx.create(db.collection('academy_publications').doc(), { cursoId:id, version:v.hash, actor:who.uid, at, baseline:true })
    return { cursoId: id, hash: v.hash, baseline: true }
  })
}

// One independent draft per family. Source can be any previous release; the
// current head is still the parent for concurrency and version numbering.
export async function forkVersion(id: string, who: Identity) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const source = await versionContent(tx,id); owner(who,source.course)
    if (!source.manifest.exists) throw new HttpError(409,'Registra primero la línea base del curso publicado.')
    const familyId = source.manifest.get('familiaId') as string
    const family = await tx.get(families().doc(familyId))
    if (!family.exists || family.get('owner') !== source.course.get('maestro_id')) throw new HttpError(409,'Familia inconsistente.')
    if (family.get('draft')) {
      const draft = await tx.get(courses().doc(family.get('draft')))
      if (draft.exists && draft.get('publicado') === false && draft.get('origen_version') === id) return { cursoId: draft.id, reused: true }
      throw new HttpError(409,'Ya existe un borrador independiente. Termina o descarta ese borrador primero.')
    }
    const head = family.get('head') as string
    const review = await tx.get(db.collection('academy_reviews').doc(head))
    const draft = courses().doc(), at = now()
    const fields = ['titulo','descripcion','maestro_id','objetivo_pedagogico','diseno','portada_url','generado_por_ia']
    const data = source.course.data()!
    tx.create(draft,{ ...Object.fromEntries(fields.filter(k => data[k] !== undefined).map(k => [k,data[k]])),
      publicado:false, familia_id:familyId, base_version:head, origen_version:id, created_at:at })
    const copied: BlockContent[] = []
    for (const b of source.docs) {
      const ref = db.collection('bloques').doc()
      const data = b.data()
      const { tipo, orden, contenido } = data
      const block = { tipo, orden, contenido, inicio_pagina:data.inicio_pagina === true, origen_bloque:data.origen_bloque ?? b.id }
      tx.create(ref, { ...block, curso_id:draft.id, created_at:at })
      copied.push({ id:ref.id,...block })
    }
    tx.update(family.ref,{draft:draft.id})
    // Carry the brief only, never measurements or decisions; new audit starts separately.
    if (review.exists && review.get('brief')) {
      const brief = {...review.get('brief'), modo:'semi'}
      const blocks = ordered(copied)
      const report = evaluate(source.content.titulo,blocks,brief,[])
      const version = fingerprint({...source.content,bloques:blocks})
      const reviewDigest = digest([version,report])
      const record = { revision:1, brief, report, version, digest:reviewDigest, actor:who.uid, at, checkedAt:at }
      const ref = db.collection('academy_reviews').doc(draft.id)
      tx.create(ref,record); tx.create(ref.collection('history').doc('1'),record)
    }
    return { cursoId:draft.id, reused:false }
  })
}

export async function compareVersions(id: string, otherId: string, who: Identity) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const a = await versionContent(tx,id), b = await versionContent(tx,otherId)
    owner(who,a.course); owner(who,b.course)
    if (!a.manifest.exists || a.course.get('familia_id') !== b.course.get('familia_id')) throw new HttpError(409,'Solo versiones de la misma familia.')
    const diff = comparison(a.content,b.content)
    const describe = (c:CourseContent, key:string) => { const block=c.bloques.find(x=>(x.origen_bloque??x.id)===key); return block ? {id:block.id,orden:block.orden,tipo:block.tipo} : null }
    const oldMedia=mediaManifest(a.content,false), newMedia=mediaManifest(b.content,false)
    const aMedia=new Map(oldMedia.assets.map(x=>[x.path,x.sha256])), bMedia=new Map(newMedia.assets.map(x=>[x.path,x.sha256]))
    const media={added:newMedia.assets.filter(x=>!aMedia.has(x.path)).length,removed:oldMedia.assets.filter(x=>!bMedia.has(x.path)).length,changed:newMedia.assets.filter(x=>aMedia.has(x.path)&&aMedia.get(x.path)!==x.sha256).length,unresolved:newMedia.unresolved}
    return { ...diff, media, details:[...diff.added,...diff.changed,...diff.removed].map(key=>({key,before:describe(a.content,key),after:describe(b.content,key)})), expectedHash:b.hash, baseHash:a.hash, base:id, target:otherId }
  })
}

// Membership is current and assignments are inherited from the current head.
// A completed prior version needs all its block IDs plus an actual quiz submission.
// Completion is a learning-progress signal, not a certified competency outcome.
async function audience(tx: Tx, familyId: string, head: string, notify: boolean) {
  const assignments = await tx.get(db.collection('curso_grupos').where('curso_id','==',head).limit(101))
  if (assignments.size > 100) throw new HttpError(409,'Demasiados grupos para una publicación del piloto.')
  const groups = [...new Set(assignments.docs.map(d => String(d.get('grupo_id'))))]
  const eligible = new Map<string,{sourceId:string;sourceHash:string;sourceNumber:number;groupId:string}>()
  if (!notify) return { groups, eligible }
  const members = new Map<string,string>()
  for (const group of groups) {
    const snap = await tx.get(db.collection('grupo_alumnos').where('grupo_id','==',group).limit(301))
    if (snap.size > 300) throw new HttpError(409,'Cohorte supera el límite del piloto.')
    snap.docs.forEach(d => {const uid=String(d.get('alumno_id')); if(d.id===group+'_'+uid&&!members.has(uid)) members.set(uid,group)})
    if (members.size > 300) throw new HttpError(409,'Cohorte supera el límite del piloto.')
  }
  const past = await tx.get(versions().where('familiaId','==',familyId).limit(21))
  if (past.size > 20) throw new HttpError(409,'Historial supera el límite de avisos del piloto.')
  for (const release of [...past.docs].sort((a,b)=>b.get('numero')-a.get('numero'))) {
    const v = await versionContent(tx,release.id)
    // Courses without quizzes use recorded completion only; this is not a grade.
    // If there are several instruments, require an actual submission for every one.
    const exams = v.content.bloques.filter(b=>b.tipo==='cuestionario').map(b=>b.id)
    const submitted = new Map<string,Set<string>>()
    for (const examId of exams) {
      const subs = await tx.get(db.collection('respuestas').where('bloque_id','==',examId).limit(1001))
      if (subs.size > 1000) throw new HttpError(409,'Historial de alumnos supera el límite del piloto.')
      for (const d of subs.docs) {
        const uid = d.get('alumno_id')
        if (typeof uid !== 'string' || !members.has(uid)) continue
        if (!((d.get('curso_id') === release.id && d.get('version_hash') === v.hash && typeof d.get('grupo_id_entrega') === 'string') || (release.get('baseline') === true && !d.get('version_hash')))) continue
        if (!submitted.has(uid)) submitted.set(uid,new Set())
        submitted.get(uid)!.add(examId)
      }
    }
    const progress = await tx.get(db.collection('progreso_alumno').where('cursoId','==',release.id).limit(1001))
    if (progress.size > 1000) throw new HttpError(409,'Historial de alumnos supera el límite del piloto.')
    const ids = v.content.bloques.map(b => b.id)
    for (const p of progress.docs) {
      const uid = String(p.get('userId'))
      if (members.has(uid) && p.id === uid+'_'+release.id &&
          isCompleted(ids,p.get('bloques_completados'),exams,submitted.get(uid) ?? new Set()) && !eligible.has(uid)) eligible.set(uid,{sourceId:release.id,sourceHash:v.hash,sourceNumber:release.get('numero'),groupId:members.get(uid)!})
    }
  }
  return { groups, eligible }
}

export async function publishVersion(id: string, who: Identity, request: Record<string, unknown> = {}) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const v = await versionContent(tx,id); owner(who,v.course)
    if (v.manifest.exists) return { publicado:true, cursoId:id, version:v.manifest.get('numero'), hash:v.hash, repeated:true }
    if (v.course.get('publicado') !== false || v.course.get('version_discarded') === true) throw new HttpError(409,'Registra la línea base histórica primero.')
    // A previously withdrawn legacy course can have submissions but no manifest.
    // Never certify it as an ordinary first publication.
    if (!v.course.get('familia_id')) {
      const history = await tx.get(db.collection('academy_publications').where('cursoId','==',id).limit(1))
      const progress = await tx.get(db.collection('progreso_alumno').where('cursoId','==',id).limit(1))
      if (!history.empty || !progress.empty) throw new HttpError(409,'Curso histórico retirado: requiere migración y revisión humana.')
      for (const b of v.content.bloques.filter(x=>x.tipo==='cuestionario')) {
        if (!(await tx.get(db.collection('respuestas').where('bloque_id','==',b.id).limit(1))).empty) throw new HttpError(409,'Curso con entregas históricas: requiere migración.')
      }
    }
    const audit = inspect(v.content.titulo,v.content.bloques)
    if (audit.blocked) throw new HttpError(409,audit.findings.find(f=>f.error)!.action)
    const familyId = (v.course.get('familia_id') || id) as string
    const family = await tx.get(families().doc(familyId))
    let numero = 1, parent: string | null = null, diff: ReturnType<typeof comparison> | null = null
    let groups: string[] = [], eligible = new Map<string,{sourceId:string;sourceHash:string;sourceNumber:number;groupId:string}>()
    const policy = (request.politica ?? 'none') as Policy
    if (!['none','recommended','required'].includes(policy)) throw new HttpError(400,'Política de actualización inválida.')
    const note = text(request,'nota',600,policy === 'none').trim()
    const days = request.plazoDias ?? 30
    if(policy==='required' && (typeof days!=='number'||!Number.isInteger(days)||days<1||days>90)) throw new HttpError(400,'Plazo de 1 a 90 días.')
    const evidenceInstruction = policy==='required' ? (request.evidencia===undefined ? note : text(request,'evidencia',600).trim()) : ''
    const media = mediaManifest(v.content)
    if(media.assets.length>300) throw new HttpError(409,'El curso supera el límite de 300 archivos multimedia del piloto.')
    if (family.exists) {
      parent = family.get('head') as string
      if (family.get('draft') !== id || v.course.get('base_version') !== parent || family.get('owner') !== v.course.get('maestro_id')) throw new HttpError(409,'Borrador desactualizado.')
      const old = await versionContent(tx,parent)
      if (!old.manifest.exists || old.manifest.get('familiaId') !== familyId) throw new HttpError(409,'Versión anterior inválida.')
      diff = comparison(old.content,v.content)
      if (diff.identical) throw new HttpError(409,'No hay cambios respecto a la versión vigente.')
      if (request.expectedHash !== v.hash || request.baseHash !== old.hash) throw new HttpError(409,'Compara de nuevo antes de aprobar la publicación.')
      numero = family.get('numero') + 1
      ;({groups,eligible} = await audience(tx,familyId,parent,policy !== 'none'))
      if (groups.length + eligible.size * (policy==='required'?2:1) + 4 > maxWrites) throw new HttpError(409,'Publicación supera el límite transaccional del piloto.')
    } else if (familyId !== id || v.course.get('base_version') || policy !== 'none') throw new HttpError(409,'Familia inválida o aviso sin versión anterior.')
    const at = now()
    tx.create(versions().doc(id),manifestData(id,familyId,numero,v.hash,v.content,who,at,{parent,origin:v.course.get('origen_version') ?? null,diff,policy,note,notified:eligible.size,baseline:false,media,...(policy==='required'&&{dueDays:days,evidenceInstruction})}))
    if (family.exists) tx.update(family.ref,{head:id,numero,draft:null})
    else tx.create(family.ref,{head:id,numero,draft:null,owner:v.course.get('maestro_id')})
    tx.update(v.course.ref,publicData(familyId,numero,v.hash))
    tx.create(db.collection('academy_publications').doc(),{cursoId:id,version:v.hash,actor:who.uid,at,avisos:audit.findings.length,familiaId:familyId,numero,policy,notified:eligible.size})
    for (const group of groups) tx.create(db.collection('curso_grupos').doc(id+'_'+group),{curso_id:id,grupo_id:group,fecha_asignacion:at})
    if (policy !== 'none') for (const [uid,source] of eligible) {
      const taskId=notificationId(id,uid)
      tx.create(db.collection('notificaciones').doc(taskId),makeNotification(id,uid,v.content.titulo,numero,policy,note,at))
      if(policy==='required') tx.create(db.collection('academy_update_tasks').doc(taskId),{
        ...source,courseId:id,versionHash:v.hash,numero,familiaId:familyId,title:v.content.titulo,owner:v.course.get('maestro_id'),pupil:uid,
        status:'pending',revision:0,createdAt:at,dueAt:dueAt(at,days as number),note,evidenceInstruction
      })
    }
    return {publicado:true,cursoId:id,version:numero,hash:v.hash,notified:eligible.size,requiredTasks:policy==='required'?eligible.size:0}
  })
}

export async function discardDraft(id: string, who: Identity) {
  requireStaff(who)
  return db.runTransaction(async tx => {
    const v = await versionContent(tx,id); owner(who,v.course)
    const familyId = v.course.get('familia_id')
    if (v.course.get('publicado') !== false || v.manifest.exists || !familyId) throw new HttpError(409,'No es un borrador versionado.')
    const family = await tx.get(families().doc(familyId))
    const review = await tx.get(db.collection('academy_reviews').doc(id))
    if (family.get('draft') !== id) throw new HttpError(409,'Borrador no vigente.')
    tx.update(family.ref,{draft:null})
    tx.update(v.course.ref,{version_discarded:true})
    if (review.exists) tx.update(review.ref,{'brief.modo':'semi'})
    tx.create(db.collection('academy_version_events').doc(),{cursoId:id, familiaId:familyId, action:'discard', actor:who.uid, at:now()})
    return { discarded:true }
  })
}

export async function handleVersions(body: Record<string, unknown>, who: Identity) {
  requireStaff(who)
  const id = documentId(body,'cursoId')
  if (body.action === 'discard') return discardDraft(id,who)
  if (body.action === 'adopt') return adoptLegacy(id,who)
  if (body.action === 'fork') return forkVersion(id,who)
  if (body.action === 'compare') return compareVersions(id,documentId(body,'otherId'),who)
  throw new HttpError(400,'Acción de versiones inválida.')
}
