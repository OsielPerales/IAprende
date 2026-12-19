// Run ONLY against a local emulator after Functions is compiled.
import assert from 'node:assert/strict'
import { test } from 'node:test'
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw Error('Local Firestore emulator required')
process.env.GCLOUD_PROJECT='demo-iaprende'
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON
const {db}=await import('../functions/lib/firebaseAdmin.js')
const {publishVersion,forkVersion,compareVersions,adoptLegacy,discardDraft}=await import('../functions/lib/courseVersionService.js')
const {notificationId}=await import('../functions/lib/courseVersionCore.js')
const who={uid:'version-teacher',role:'maestro'}, other={uid:'other',role:'maestro'}
const at='2026-12-16T00:00:00Z'
test('version lifecycle: distinct instruments, approval, scoped notices, restore, discard and integrity',async()=>{
  const root=db.collection('cursos').doc(), exam=db.collection('bloques').doc(), lesson=db.collection('bloques').doc()
  const group=db.collection('grupos').doc(), pupil='version-pupil', partial='version-partial', outsider='version-outsider'
  await root.set({titulo:'Curso de prueba',descripcion:'Fuentes',maestro_id:who.uid,publicado:false})
  await lesson.set({curso_id:root.id,tipo:'texto',orden:1,contenido:{html:'<p>Revisa una fuente.</p>'}})
  await exam.set({curso_id:root.id,tipo:'cuestionario',orden:2,contenido:{preguntas:[{id:'q',texto:'¿Verificar?',tipo:'opcion_multiple',opciones:['Sí','No'],correcta:0,puntos:10}]}})
  await assert.rejects(publishVersion(root.id,other),{status:403})
  const v1=await publishVersion(root.id,who)
  await db.doc(`curso_grupos/${root.id}_${group.id}`).set({curso_id:root.id,grupo_id:group.id})
  for(const uid of [pupil,partial])await db.doc(`grupo_alumnos/${group.id}_${uid}`).set({grupo_id:group.id,alumno_id:uid})
  for(const uid of [pupil,partial,outsider]){
    await db.doc(`progreso_alumno/${uid}_${root.id}`).set({userId:uid,cursoId:root.id,bloques_completados:uid===partial?[exam.id]:[lesson.id,exam.id]})
    await db.collection('respuestas').doc(JSON.stringify([uid,exam.id])).set({alumno_id:uid,bloque_id:exam.id,curso_id:root.id,version_hash:v1.hash,grupo_id_entrega:group.id,respuestas:{q:0},calificacion:100,enviado_at:at})
  }
  const [a,b]=await Promise.all([forkVersion(root.id,who),forkVersion(root.id,who)])
  assert.equal(a.cursoId,b.cursoId);assert.equal([a,b].filter(x=>x.reused).length,1)
  const drafts=await db.collection('bloques').where('curso_id','==',a.cursoId).get()
  assert.equal(drafts.size,2);assert(!drafts.docs.some(d=>[lesson.id,exam.id].includes(d.id)))
  const newExam=drafts.docs.find(d=>d.get('tipo')==='cuestionario')
  const old=await compareVersions(root.id,a.cursoId,who);assert.equal(old.identical,true)
  await newExam.ref.update({'contenido.preguntas':[{id:'q',texto:'¿Verificar?',tipo:'opcion_multiple',opciones:['No','Sí'],correcta:1,puntos:10}]})
  const diff=await compareVersions(root.id,a.cursoId,who);assert.equal(diff.evaluationChanged,true)
  await assert.rejects(publishVersion(a.cursoId,who,{expectedHash:old.expectedHash,baseHash:old.baseHash}),{status:409})
  const request={expectedHash:diff.expectedHash,baseHash:diff.baseHash,politica:'required',nota:'Repasa el cuestionario.'}
  const concurrent=await Promise.all([publishVersion(a.cursoId,who,request),publishVersion(a.cursoId,who,request)])
  const v2=concurrent.find(v=>!v.repeated);assert.equal(v2.version,2);assert.equal(v2.notified,1);assert.equal(concurrent.filter(v=>v.repeated).length,1)
  assert.equal((await publishVersion(a.cursoId,who,request)).repeated,true)
  for(const uid of [pupil,partial,outsider]){
    const notif=await db.doc(`notificaciones/${notificationId(a.cursoId,uid)}`).get()
    assert.equal(notif.exists,uid===pupil)
  }
  assert.equal((await exam.get()).get('contenido.preguntas')[0].correcta,0)
  assert.equal((await db.collection('respuestas').doc(JSON.stringify([pupil,exam.id])).get()).get('calificacion'),100)
  assert.equal((await db.doc(`curso_grupos/${a.cursoId}_${group.id}`).get()).exists,true)
  const restore=await forkVersion(root.id,who)
  const restoration=await compareVersions(a.cursoId,restore.cursoId,who)
  assert(restoration.evaluationChanged)
  const v3=await publishVersion(restore.cursoId,who,{expectedHash:restoration.expectedHash,baseHash:restoration.baseHash})
  assert.equal(v3.version,3);assert.equal(v3.notified,0)
  const discard=await forkVersion(restore.cursoId,who)
  await discardDraft(discard.cursoId,who)
  await assert.rejects(publishVersion(discard.cursoId,who),{status:409})
  assert.notEqual((await forkVersion(restore.cursoId,who)).cursoId,discard.cursoId)
  // Deliberate Admin SDK corruption: application must refuse to compare or grade via auditor.
  await exam.update({'contenido.preguntas':[{id:'q',texto:'Cambio externo',tipo:'abierta',puntos:10}]})
  await assert.rejects(compareVersions(root.id,a.cursoId,who),{status:409})
  const legacy=db.collection('cursos').doc()
  await legacy.set({titulo:'Legado',publicado:true,maestro_id:who.uid})
  assert.equal((await adoptLegacy(legacy.id,who)).baseline,true)
  assert.equal((await db.doc(`academy_course_versions/${legacy.id}`).get()).get('historicalVerification'),false)
})
test('update a course without a quiz; incomplete pupils and unrelated groups are excluded',async()=>{
  const root=db.collection('cursos').doc(), lesson=db.collection('bloques').doc(), group=db.collection('grupos').doc()
  await root.set({titulo:'Repaso práctico',maestro_id:who.uid,publicado:false})
  await lesson.set({curso_id:root.id,tipo:'texto',orden:1,contenido:{html:'<p>Antes.</p>'}})
  await publishVersion(root.id,who)
  await db.doc(`curso_grupos/${root.id}_${group.id}`).set({curso_id:root.id,grupo_id:group.id})
  for (const uid of ['completed','partial']) {
    await db.doc(`grupo_alumnos/${group.id}_${uid}`).set({grupo_id:group.id,alumno_id:uid})
    await db.doc(`progreso_alumno/${uid}_${root.id}`).set({userId:uid,cursoId:root.id,bloques_completados:uid==='completed'?[lesson.id]:[]})
  }
  const draft=await forkVersion(root.id,who)
  const block=(await db.collection('bloques').where('curso_id','==',draft.cursoId).get()).docs[0]
  await block.ref.update({'contenido.html':'<p>Después.</p>'})
  const diff=await compareVersions(root.id,draft.cursoId,who)
  await assert.rejects(publishVersion(draft.cursoId,who,{expectedHash:diff.expectedHash,baseHash:diff.baseHash,politica:'required'}),{status:400})
  const released=await publishVersion(draft.cursoId,who,{expectedHash:diff.expectedHash,baseHash:diff.baseHash,politica:'recommended',nota:'Revisar la práctica.'})
  assert.equal(released.notified,1)
  assert((await db.doc(`notificaciones/${notificationId(draft.cursoId,'completed')}`).get()).exists)
  assert(!(await db.doc(`notificaciones/${notificationId(draft.cursoId,'partial')}`).get()).exists)
  assert(!(await db.doc(`academy_update_tasks/${notificationId(draft.cursoId,'completed')}`).get()).exists)
})
test('a withdrawn legacy draft with historical evidence is blocked rather than certified',async()=>{
  const root=db.collection('cursos').doc(), lesson=db.collection('bloques').doc()
  await root.set({titulo:'Legado retirado',maestro_id:who.uid,publicado:false})
  await lesson.set({curso_id:root.id,tipo:'texto',orden:1,contenido:{html:'<p>Actual.</p>'}})
  await db.collection('academy_publications').add({cursoId:root.id})
  await assert.rejects(publishVersion(root.id,who),{status:409})
  assert(!(await db.doc(`academy_course_versions/${root.id}`).get()).exists)
})
test.after(async()=>{await db.terminate()})
