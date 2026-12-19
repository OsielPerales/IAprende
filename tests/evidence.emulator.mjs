import assert from 'node:assert/strict'
import { handleEvidence } from '../functions/lib/evidenceService.js'
import { auth, db } from '../functions/lib/firebaseAdmin.js'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth'
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8085' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.GCLOUD_PROJECT !== 'demo-iaprende') throw Error('Use npm run test:evidence with the local demo emulators.')
const a=getAuth(initializeApp({apiKey:'demo-only',projectId:'demo-iaprende'}))
connectAuthEmulator(a, 'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true})
const tokens={}
for(const uid of ['student','teacher','other','admin','peer']){
 const email=uid+'@example.test'
 const password='demo-only-abcdefg'
 await auth.createUser({uid,email,password})
 await db.doc('usuarios/'+uid).set({rol:uid==='admin'?'admin':['student','peer'].includes(uid)?'alumno':'maestro'})
 tokens[uid]=await (await signInWithEmailAndPassword(a,email,password)).user.getIdToken()
}
for(const [path,data] of Object.entries({
 'grupos/g':{maestro_id:'teacher'},'curso_grupos/c_g':{curso_id:'c',grupo_id:'g'},
 'grupo_alumnos/g_student':{alumno_id:'student',grupo_id:'g'},'cursos/c':{publicado:true},
 'bloques/b':{curso_id:'c',tipo:'cuestionario',contenido:{preguntas:[{tipo:'opcion_multiple',competencia:'Evidencia'}]}},
 'academy_origins/c':{revision:3,resource:'private'}}))await db.doc(path).set(data)
async function call(uid,op) {
 const res={code:200,status(code){this.code=code;return this},set(){},json(data){this.data=data}}
 await handleEvidence({method:'POST',headers:{authorization:'Bearer '+tokens[uid]},body:{group:'g',course:'c',skill:'Evidencia',block:'b',...op}},res)
 return res
}
const op={action:'submit',confirmed:true,version:0,work:{decision:'Doce',source:'Orden',verification:'Conteo'}}
const both=await Promise.all([call('student',op),call('student',op)])
assert.deepEqual(both.map(x=>x.code).sort(),[200,409])
assert.equal((await call('other',{action:'list'})).code,403)
const list=await call('teacher',{action:'list'})
assert.equal(list.data[0].attempts[0].libraryRevision,3)
assert.equal(list.data.length,1)
const reviewed=await call('teacher',{action:'review',student:'student',version:1,assessment:{checks:[true,true,true],feedback:'Bien'}})
assert.equal(reviewed.code,200)
const final=await call('student',{action:'list'})
assert.equal(final.data[0].attempts[0].review.feedback,'Bien')
assert.equal((await db.collection('respuestas').get()).size,0)
console.log('PASS: Auth + Firestore + compiled HTTP handler. One successful write, one conflict, unauthorized teacher denied, review and student readback, gradebook untouched.')
const measurement={action:'impactSave',version:0,input:{
 process:'Orden',minimum:20,comparable:true,
 before:{start:'2025-01-01',end:'2025-01-10',source:'A',orders:40,minutes:400,errors:2,rework:1},
 after:{start:'2025-02-01',end:'2025-02-10',source:'B',orders:60,minutes:480,errors:3,rework:6}
}}
assert.equal((await call('teacher',measurement)).code,403)
assert.equal((await call('student',{action:'impactRead'})).code,403)
const competing=await Promise.all([call('admin',measurement),call('admin',measurement)])
assert.deepEqual(competing.map(x=>x.code).sort(),[200,409])
const saved=await call('admin',{action:'impactRead'})
assert.equal(saved.data.history.length,1)
assert.equal(saved.data.history[0].cohort.validated,1)
assert.doesNotMatch(JSON.stringify(saved.data),/student|Conteo|Bien/)
console.log('PASS: admin-only impact snapshot, race, aggregate readback and exclusion of personal evidence.')
const add={action:'journalAdd',version:0,result:'guided',reason:'private'}
for(const uid of ['teacher','admin']) assert.equal((await call(uid,{action:'journalRead'})).code,403)
assert.equal((await call('peer',add)).code,403)
const race=await Promise.all([call('student',add),call('student',add)])
assert.deepEqual(race.map(x=>x.code).sort(),[200,409])
assert.equal((await call('peer',{action:'journalRead'})).data.events.length,0)
const read=await call('student',{action:'journalRead'})
assert.equal(read.data.events.length,1)
assert.doesNotMatch(JSON.stringify(read.data),/private|reason|student/)
assert.equal((await call('student',{action:'journalClear',version:1})).code,200)
assert.equal((await call('student',{...add,version:1})).code,409)
assert.deepEqual((await call('student',{action:'journalRead'})).data,{version:2,events:[]})
assert.equal((await call('student',{action:'list'})).data[0].attempts.length,1)
console.log('PASS: private learning path, enrollment, isolated accounts, concurrent save, clear and stale write protection.')
process.exit(0)
