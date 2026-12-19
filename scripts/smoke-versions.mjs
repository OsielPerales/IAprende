// End-to-end UI + authenticated local HTTP + transaction and Rules. Never run against a live project.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
for (const name of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST']) {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env[name] ?? '')) throw Error(name+' must point to a local emulator')
}
process.env.GCLOUD_PROJECT='demo-iaprende'
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON
const { db, auth }=await import('../functions/lib/firebaseAdmin.js')
const { publishCourseFn, academyVersionsFn, academyContinuousFn }=await import('../functions/lib/index.js')
const handlers={ '/publishCourseFn':publishCourseFn, '/academyVersionsFn':academyVersionsFn, '/academyContinuousFn':academyContinuousFn }
let server, vite, browser
try {
  // Actual Firebase HTTP handlers, with the same token checks and CORS as Functions.
  server=createServer(async(req,res)=>{
    const handler=handlers[req.url]
    if(!handler){res.writeHead(404).end();return}
    try {
      let body=''
      for await (const chunk of req) body+=chunk
      req.body=body?JSON.parse(body):{}
      res.set=(k,v)=>{res.setHeader(k,v);return res}
      res.status=n=>{res.statusCode=n;return res}
      res.json=v=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(v))}
      res.send=v=>res.end(v)
      await handler(req,res)
    } catch(e) {if(!res.headersSent)res.writeHead(500);res.end();console.error(e)}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const api='http://127.0.0.1:'+server.address().port
  const base='http://127.0.0.1:4180'
  vite=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4180','--strictPort'],{
    stdio:'ignore',env:{...process.env,VITE_FIREBASE_API_KEY:'demo-api-key',VITE_FIREBASE_AUTH_DOMAIN:'localhost',
      VITE_FIREBASE_PROJECT_ID:'demo-iaprende',VITE_USE_EMULATORS:'true',VITE_AI_FUNCTIONS_URL:api,VITE_AI_CLAUDE_URL:'',VITE_AI_PROXY_URL:'demo'}
  })
  let ready=false
  for(let i=0;i<100;i++){try{if((await fetch(base)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,200))}
  assert(ready,'Vite local no respondió')
  const teacher='smoke-version-teacher',pupil='smoke-version-pupil',group='smoke-version-group',root='smoke-version-root',lesson='smoke-version-lesson'
  const password='synthetic-local-password'
  for(const [uid,rol] of [[teacher,'maestro'],[pupil,'alumno']]){
    const email=uid+'@example.test'
    await auth.createUser({uid,email,password})
    await db.doc('usuarios/'+uid).set({id:uid,rol,email,nombre:uid,apellido:'',created_at:'2026-12-19'})
  }
  await db.doc('grupos/'+group).set({nombre:'Grupo sintético',maestro_id:teacher,descripcion:'Prueba'})
  await db.doc('cursos/'+root).set({titulo:'Práctica sintética',descripcion:'Versión uno',maestro_id:teacher,publicado:false})
  await db.doc('bloques/'+lesson).set({curso_id:root,tipo:'cuestionario',orden:1,contenido:{titulo:'Evaluación sintética',preguntas:[{id:'q',texto:'¿Revisar?',tipo:'opcion_multiple',opciones:['Sí','No'],correcta:0,puntos:10,competencia:'Verificación'}]}})
  // Initial release through the actual service.
  const {publishVersion}=await import('../functions/lib/courseVersionService.js')
  const first=await publishVersion(root,{uid:teacher,role:'maestro'})
  await db.doc('curso_grupos/'+root+'_'+group).set({curso_id:root,grupo_id:group})
  await db.doc('grupo_alumnos/'+group+'_'+pupil).set({grupo_id:group,alumno_id:pupil})
  await db.doc('progreso_alumno/'+pupil+'_'+root).set({userId:pupil,cursoId:root,bloques_completados:[lesson]})
  await db.doc('respuestas/'+JSON.stringify([pupil,lesson])).set({alumno_id:pupil,bloque_id:lesson,curso_id:root,version_hash:first.hash,grupo_id_entrega:group,respuestas:{q:0},calificacion:100,enviado_at:'2026-12-19'})
  console.log('Datos sintéticos y v1 preparados.')
  browser=await chromium.launch({headless:true,...(process.env.REVIEW_BROWSER_PATH?{executablePath:process.env.REVIEW_BROWSER_PATH}:{})})
  const errors=[],realBackend=[]
  async function login(uid,role){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    await context.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(['127.0.0.1','localhost'].includes(url.hostname)||['data:','blob:'].includes(url.protocol))return route.continue()
      if(/googleapis|cloudfunctions|anthropic/i.test(url.hostname)&&!/fonts/.test(url.hostname))realBackend.push(url.hostname)
      return route.abort()
    })
    const p=await context.newPage()
    p.on('pageerror',e=>errors.push(e.message))
    p.on('dialog',d=>d.accept())
    await p.goto(base+'/login')
    await p.locator('input[type=email]').fill(uid+'@example.test')
    await p.locator('input[type=password]').fill(password)
    await p.getByRole('button',{name:'Ingresar'}).click()
    await p.waitForURL('**/'+role)
    return p
  }
  const staff=await login(teacher,'maestro')
  await staff.goto(base+'/maestro/curso/'+root+'/editar')
  await staff.getByText('Versión 1 · solo lectura',{exact:true}).waitFor()
  assert.equal(await staff.getByText('Editar título y descripción',{exact:true}).count(),0)
  await staff.getByRole('button',{name:'Crear actualización',exact:true}).click()
  await staff.waitForURL(url=>url.pathname.includes('/editar')&&!url.pathname.includes(root))
  const draftId=staff.url().split('/').at(-2)
  console.log('Docente autenticado: borrador independiente creado.')
  await staff.getByText('Editar título y descripción',{exact:true}).click()
  await staff.getByRole('textbox',{name:'Descripción del curso',exact:true}).fill('Versión dos, material revisado')
  // Wait on the actual persisted edit before comparing.
  for(let i=0;i<50;i++){
    if((await db.doc('cursos/'+draftId).get()).get('descripcion')==='Versión dos, material revisado')break
    await new Promise(r=>setTimeout(r,100))
  }
  assert.equal((await db.doc('cursos/'+draftId).get()).get('descripcion'),'Versión dos, material revisado')
  const image=Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==','base64')
  await staff.getByLabel('Importar portada del curso').setInputFiles({name:'sintetica.gif',mimeType:'image/gif',buffer:image})
  for(let i=0;i<50;i++){
    if((await db.doc('cursos/'+draftId).get()).get('portada_url')?.startsWith('data:image/gif;'))break
    await new Promise(r=>setTimeout(r,100))
  }
  assert.equal((await db.doc('cursos/'+draftId).get()).get('portada_url'),'data:image/gif;base64,'+image.toString('base64'))
  await staff.getByRole('button',{name:'Comparar y revisar publicación'}).click()
  await staff.getByText(/Cambió la ficha del curso/).waitFor()
  await staff.getByText(/Archivos multimedia: 1 nuevos/).waitFor()
  await staff.getByLabel('Aviso a alumnos que completaron una versión anterior').selectOption('required')
  await staff.getByLabel('Qué cambió y qué debe revisar el alumno').fill('Revisa la ficha actualizada.')
  await staff.getByLabel('Plazo de cumplimiento (días)').fill('7')
  await staff.getByLabel('Evidencia de aplicación solicitada').fill('Explica la aplicación en un caso sintético.')
  await staff.getByRole('button',{name:'Aprobar y publicar nueva versión'}).click()
  await staff.getByText('Versión 2 · solo lectura',{exact:true}).waitFor()
  const old=await db.doc('cursos/'+root).get()
  assert.equal(old.get('descripcion'),'Versión uno')
  assert.equal((await db.doc('cursos/'+draftId).get()).get('numero_version'),2)
  assert.equal((await db.doc('academy_course_versions/'+draftId).get()).get('media').assets.length,1)
  console.log('Publicación v2 confirmada, portada importada y sellada; v1 conservada.')
  const learner=await login(pupil,'app')
  await learner.getByRole('button',{name:'Notificaciones'}).click()
  await learner.getByText('Material requerido: Práctica sintética',{exact:true}).waitFor()
  await learner.getByRole('link',{name:'Abrir nueva versión'}).click()
  await learner.waitForURL('**/app/curso/'+draftId)
  await learner.getByRole('heading',{name:'Práctica sintética · v2'}).waitFor()
  await learner.getByRole('button',{name:'Sí',exact:true}).click()
  await learner.getByRole('button',{name:'Enviar respuestas'}).click()
  const quiz=(await db.collection('bloques').where('curso_id','==',draftId).get()).docs[0]
  for(let i=0;i<50;i++){
    if((await db.doc('respuestas/'+JSON.stringify([pupil,quiz.id])).get()).exists)break
    await new Promise(r=>setTimeout(r,100))
  }
  const submission=(await db.doc('respuestas/'+JSON.stringify([pupil,quiz.id])).get()).data()
  assert.equal(submission?.curso_id,draftId)
  assert.equal(submission?.version_hash,(await db.doc('cursos/'+draftId).get()).get('version_hash'))
  assert.equal(submission?.grupo_id_entrega,group)
  assert.equal((await db.doc('respuestas/'+JSON.stringify([pupil,lesson])).get()).get('calificacion'),100)
  console.log('Alumno autenticado: aviso abierto, evaluación v2 registrada y nota v1 intacta.')
  await learner.goto(base+'/app/continuo')
  await learner.getByText('Pendiente',{exact:true}).waitFor()
  await learner.getByLabel('Descripción de evidencia').fill('Verifiqué la fuente y documenté el resultado sintético.')
  await learner.getByRole('button',{name:'Entregar evidencia'}).click()
  await learner.getByText('En revisión',{exact:true}).waitFor()
  await staff.goto(base+'/maestro/continuo')
  await staff.getByText('En revisión',{exact:true}).waitFor()
  await staff.getByText('Medición de competencias (1)').click()
  await staff.getByText(/Comparables: 1/).waitFor()
  await staff.getByLabel('Valoración de aplicación').selectOption('demonstrated')
  await staff.getByLabel('Retroalimentación de revisión').fill('Aplicación verificada con el caso sintético.')
  await staff.getByRole('button',{name:'Aceptar evidencia'}).click()
  await staff.getByText('Cumplida',{exact:true}).waitFor()
  await learner.getByRole('button',{name:'Actualizar lista'}).click()
  await learner.getByText('Cumplida',{exact:true}).waitFor()
  await learner.getByRole('button',{name:'Ver historial de evidencia'}).click()
  await learner.getByText(/Huella:/).first().waitFor()
  console.log('Aprendizaje continuo: entrega, comparación de competencia, aceptación docente e historial autenticado.')
  await staff.goto(base+'/maestro/curso/'+root+'/editar')
  await staff.getByRole('button',{name:'Restaurar como borrador'}).click()
  await staff.waitForURL(url=>url.pathname.includes('/editar')&&!url.pathname.includes(root))
  await staff.getByRole('button',{name:'Comparar y revisar publicación'}).click()
  await staff.getByText(/Cambió la ficha del curso/).waitFor()
  await staff.getByRole('button',{name:'Aprobar y publicar nueva versión'}).click()
  await staff.getByText('Versión 3 · solo lectura',{exact:true}).waitFor()
  assert.equal((await db.doc('cursos/'+staff.url().split('/').at(-2)).get()).get('descripcion'),'Versión uno')
  const notes=await db.collection('notificaciones').where('destinatario_id','==',pupil).get()
  assert.equal(notes.size,1)
  assert.deepEqual(realBackend,[])
  assert.deepEqual(errors,[])
  console.log('UI integrada: docente crea, compara y publica v2; alumno abre aviso requerido; docente restaura v1 como v3; sin acceso a backend real.')
} finally {
  await browser?.close()
  vite?.kill()
  if(server)await new Promise(resolve=>server.close(resolve))
  await db.terminate()
}
