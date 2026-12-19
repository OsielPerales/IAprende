import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonical, fingerprint, comparison, isCompleted, notificationId, makeNotification } from '../functions/src/courseVersionCore.ts'
const course={titulo:'Seguridad',descripcion:'Verifica una fuente',bloques:[
  {id:'a',tipo:'texto',orden:1,contenido:{html:'<p>Verifica la fuente.</p>'}},
  {id:'q',tipo:'cuestionario',orden:2,contenido:{preguntas:[{id:'p',tipo:'opcion_multiple',opciones:['Sí','No'],correcta:0,puntos:10}]}}
]}
const copy=()=>({...structuredClone(course),bloques:course.bloques.map(b=>({...structuredClone(b),id:b.id+'2',origen_bloque:b.id}))})
test('canonical serialization ignores key order and rejects unsupported values',()=>{
  assert.equal(canonical({b:[1,2],a:true}),canonical({a:true,b:[1,2]}))
  for(const v of [undefined,NaN,Infinity,new Date()])assert.throws(()=>canonical(v))
})
test('publication fingerprint is stable across database ordering',()=>{
  assert.equal(fingerprint(course),fingerprint({...course,bloques:[...course.bloques].reverse()}))
})
test('independent copies do not reuse evaluation IDs and compare semantically',()=>{
  const next=copy();assert.notEqual(fingerprint(course),fingerprint(next));assert(comparison(course,next).identical)
  next.bloques[1].contenido.preguntas[0].correcta=1
  assert.equal(course.bloques[1].contenido.preguntas[0].correcta,0)
  assert.deepEqual(comparison(course,next).changed,['q']);assert(comparison(course,next).evaluationChanged)
})
test('change of visual page, sequence or title invalidates publication approval',()=>{
  for(const mutate of [c=>c.titulo='Otro',c=>c.bloques[0].inicio_pagina=true,c=>c.bloques[0].orden=3]){
    const c=structuredClone(course);mutate(c);assert.notEqual(fingerprint(c),fingerprint(course));assert(!comparison(course,c).identical)
  }
})
test('addition, removal and restoration lineage are distinguished',()=>{
  const next=copy();next.bloques.splice(0,1,{id:'new',tipo:'checklist',orden:1,contenido:{items:['x']}})
  const diff=comparison(course,next);assert.deepEqual(diff.added,['new']);assert.deepEqual(diff.removed,['a']);assert(!diff.evaluationChanged)
  assert(comparison(course,copy()).identical)
})
test('duplicate block lineage is rejected',()=>{
  const c=copy();c.bloques[1].origen_bloque='a';assert.throws(()=>comparison(course,c))
})
test('alumni completion requires all original block IDs plus the same exam submission',()=>{
  assert(isCompleted(['a','q'],['a','q'], ['q'],new Set(['q'])))
  assert(!isCompleted(['a','q'],['q'], ['q'],new Set(['q'])))
  assert(!isCompleted(['a','q'],['a','q'], ['q'],new Set(['q2'])))
  assert(isCompleted(['a','q'],['a','q'], [],new Set()))
  assert(!isCompleted(['a','q','q2'],['a','q','q2'], ['q','q2'],new Set(['q'])))
  assert(isCompleted(['a','q','q2'],['a','q','q2'], ['q','q2'],new Set(['q','q2'])))
  assert(!isCompleted([],[], ['q'],new Set(['q'])))
})
test('notification keys deduplicate only the same pupil and new release',()=>{
  const n=notificationId('v2','a');assert.equal(n,notificationId('v2','a'));assert.notEqual(n,notificationId('v3','a'));assert.notEqual(n,notificationId('v2','b'))
  const msg=makeNotification('v2','a','Seguridad',2,'required','Repasa fuentes','2026-12-16')
  assert.equal(msg.destinatario_id,'a');assert.equal(msg.cursoId,'v2');assert.equal(msg.politica,'required');assert.equal(msg.leida,false);assert.match(msg.cuerpo,/evaluación anterior se conserva/)
})
