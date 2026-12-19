import { db } from './firebaseAdmin.js'
import { versionContent } from './courseVersionService.js'
import { digest, isCompleted, type CourseContent } from './courseVersionCore.js'
import { competenceComparison, observations, overdue, type AnswerRecord } from './continuousCore.js'
import { HttpError, documentId, text, type Identity } from './security/http.js'

const tasks=()=>db.collection('academy_update_tasks')
type Tx=FirebaseFirestore.Transaction
type Task=FirebaseFirestore.DocumentData
const now=()=>new Date().toISOString()
function checkedEvent(record:FirebaseFirestore.DocumentData|undefined) {
  if(!record)throw new HttpError(409,'Falta un evento del expediente.')
  const {hash,...data}=record
  if(hash!==digest(data))throw new HttpError(409,'Integridad de evidencia no verificable.')
  return record
}
function canRead(who:Identity,t:Task) {
  return who.role==='admin'||(who.role==='maestro'&&t.owner===who.uid)||(who.role==='alumno'&&t.pupil===who.uid)
}
function expected(body:Record<string,unknown>,task:Task) {
  if(body.revision!==task.revision) throw new HttpError(409,'El expediente cambió. Recarga antes de continuar.')
}
async function verifiedAnswers(tx:Tx,courseId:string,hash:string,content:CourseContent,pupil:string) {
  const result=new Map<string,AnswerRecord>()
  const completeAnswers=(questions:any,answers:Record<string,unknown>)=>Array.isArray(questions)&&questions.length>0&&questions.every(q=>{
    if(typeof q?.id!=='string'||!Object.prototype.hasOwnProperty.call(answers,q.id))return false
    const value=answers[q.id]
    return q.tipo==='opcion_multiple'?typeof value==='number'&&Number.isInteger(value)&&Array.isArray(q.opciones)&&value>=0&&value<q.opciones.length:
      q.tipo==='abierta'&&typeof value==='string'&&!!value.trim()
  })
  for(const block of content.bloques.filter(b=>b.tipo==='cuestionario')) {
    const ref=db.collection('respuestas').doc(JSON.stringify([pupil,block.id]))
    const sub=await tx.get(ref)
    const d=sub.data()
    if(d&&d.alumno_id===pupil&&d.bloque_id===block.id&&d.curso_id===courseId&&d.version_hash===hash&&typeof d.grupo_id_entrega==='string'&&d.respuestas&&typeof d.respuestas==='object'&&!Array.isArray(d.respuestas)&&completeAnswers(block.contenido.preguntas,d.respuestas))
      result.set(block.id,{id:ref.id,answers:d.respuestas,hash:digest([d.alumno_id,d.bloque_id,d.curso_id,d.version_hash,d.grupo_id_entrega,d.respuestas])})
  }
  return result
}
function safeTask(id:string,t:Task) {
  return {id,...t,overdue:overdue(t as {status:string;dueAt:string})}
}

export async function handleContinuous(body:Record<string,unknown>,who:Identity) {
  if(body.action==='list') {
    const query=who.role==='admin'?tasks():tasks().where(who.role==='alumno'?'pupil':'owner','==',who.uid)
    const cursor=body.cursor===undefined?null:documentId(body,'cursor')
    const page=query.orderBy('__name__')
    const snap=await (cursor?page.startAfter(tasks().doc(cursor)):page).limit(51).get()
    const records=snap.docs.slice(0,50)
    return {tasks:records.map(d=>safeTask(d.id,d.data())),next:snap.size>50?records[49].id:null}
  }
  const id=documentId(body,'taskId')
  return db.runTransaction(async tx=>{
    const ref=tasks().doc(id), snap=await tx.get(ref), task=snap.data()
    if(!task||!canRead(who,task))throw new HttpError(404,'Expediente no disponible.')
    if(body.action==='history') {
      const events=await tx.get(ref.collection('history').orderBy('revision').limit(101))
      return {events:events.docs.map(d=>checkedEvent(d.data()))}
    }
    expected(body,task)
    if(task.revision>=100)throw new HttpError(409,'Límite del historial alcanzado. Solicita revisión administrativa.')
    const at=now(), revision=task.revision+1
    if(body.action==='submit') {
      if(who.role!=='alumno'||who.uid!==task.pupil)throw new HttpError(403,'Solo el alumno titular puede entregar.')
      if(!['pending','changes_requested'].includes(task.status))throw new HttpError(409,'No se admite otra entrega en este estado.')
      const evidence=text(body,'evidence',3000).trim()
      const membership=await tx.get(db.collection('grupo_alumnos').doc(task.groupId+'_'+who.uid))
      if(!membership.exists||membership.get('alumno_id')!==who.uid||membership.get('grupo_id')!==task.groupId)throw new HttpError(403,'La pertenencia al grupo original ya no está vigente. Contacta al titular.')
      const target=await versionContent(tx,task.courseId), source=await versionContent(tx,task.sourceId)
      if(!target.manifest.exists||!source.manifest.exists||target.hash!==task.versionHash||source.hash!==task.sourceHash||target.manifest.get('familiaId')!==task.familiaId||source.manifest.get('familiaId')!==task.familiaId)
        throw new HttpError(409,'Versiones de referencia no verificables.')
      const progress=await tx.get(db.collection('progreso_alumno').doc(who.uid+'_'+task.courseId))
      const after=await verifiedAnswers(tx,task.courseId,task.versionHash,target.content,who.uid)
      const before=await verifiedAnswers(tx,task.sourceId,task.sourceHash,source.content,who.uid)
      if(progress.get('userId')!==who.uid||progress.get('cursoId')!==task.courseId||
        !isCompleted(target.content.bloques.map(b=>b.id),progress.get('bloques_completados'),target.content.bloques.filter(b=>b.tipo==='cuestionario').map(b=>b.id),new Set(after.keys())))
        throw new HttpError(409,'Completa los bloques y entrega todos los cuestionarios de la versión asignada antes de enviar evidencia.')
      const competencies=competenceComparison(observations(source.content,before),observations(target.content,after))
      if(competencies.length>300)throw new HttpError(409,'Demasiadas competencias en un expediente del piloto.')
      const references=(m:Map<string,AnswerRecord>)=>[...m.values()].map(({id,hash})=>({id,hash}))
      const record={revision,action:'submit',actor:who.uid,at,evidence,sourceHash:task.sourceHash,versionHash:task.versionHash,
        baselineVerified:!source.manifest.get('baseline')&&before.size===source.content.bloques.filter(b=>b.tipo==='cuestionario').length,
        progressBlocks:target.content.bloques.map(b=>b.id),beforeAnswers:references(before),afterAnswers:references(after),competencies}
      tx.create(ref.collection('history').doc(String(revision)),{...record,hash:digest(record)})
      tx.update(ref,{revision,status:'submitted',submittedAt:at,latestEvidence:evidence,competencies,baselineVerified:record.baselineVerified})
      return {status:'submitted',revision}
    }
    if(body.action==='review') {
      if(who.role==='alumno')throw new HttpError(403,'Se requiere revisión docente.')
      if(task.status!=='submitted')throw new HttpError(409,'No hay una entrega pendiente de revisión.')
      const outcome=body.outcome
      if(outcome!=='accepted'&&outcome!=='changes_requested')throw new HttpError(400,'Decisión inválida.')
      const feedback=text(body,'feedback',1500).trim()
      // Explicit human verification of application, not an automatically awarded grade.
      const demonstration=body.demonstration
      if(demonstration!=='demonstrated'&&demonstration!=='partial'&&demonstration!=='not_demonstrated')throw new HttpError(400,'Valoración de evidencia inválida.')
      if(outcome==='accepted'&&demonstration!=='demonstrated')throw new HttpError(400,'Solo se acepta evidencia con aplicación demostrada.')
      const entry=await tx.get(ref.collection('history').doc(String(task.revision)))
      checkedEvent(entry.data())
      if(entry.get('action')!=='submit')throw new HttpError(409,'Falta expediente de entrega.')
      const record={revision,action:'review',actor:who.uid,at,outcome,feedback,demonstration,submissionHash:entry.get('hash')}
      tx.create(ref.collection('history').doc(String(revision)),{...record,hash:digest(record)})
      tx.update(ref,{revision,status:outcome,reviewedAt:at,feedback,demonstration,reviewer:who.uid})
      return {status:outcome,revision}
    }
    throw new HttpError(400,'Acción no reconocida.')
  })
}
export async function continuousSummary(tx:Tx,courseId:string,at=now()) {
  const snap=await tx.get(tasks().where('courseId','==',courseId).limit(351))
  if(snap.size>350)throw new HttpError(409,'Cohorte fuera del límite de seguimiento.')
  const result={total:snap.size,pending:0,submitted:0,changes_requested:0,accepted:0,overdue:0}
  for(const d of snap.docs) {
    const t=d.data()
    if(t.status==='pending'||t.status==='submitted'||t.status==='changes_requested'||t.status==='accepted')result[t.status as 'pending'|'submitted'|'changes_requested'|'accepted']++
    if(overdue(t as {status:string;dueAt:string},at))result.overdue++
  }
  return result
}
