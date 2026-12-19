import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/useStore'
import { useAuth } from '../context/AuthContext'
import { academyPost } from '../components/AcademyAudit'

type Skill={name:string;beforeItems:number;afterItems:number;matched:number;beforeHits:number;afterHits:number;afterAnswered:number;afterCorrect:number;deltaPoints:number|null}
type Status='pending'|'submitted'|'changes_requested'|'accepted'
type Task={id:string;courseId:string;title:string;numero:number;sourceNumber:number;pupil:string;status:Status;revision:number;dueAt:string;overdue:boolean;note:string;evidenceInstruction:string;latestEvidence?:string;feedback?:string;competencies?:Skill[];baselineVerified?:boolean}
type Event={revision:number;action:string;at:string;actor:string;evidence?:string;outcome?:Status;feedback?:string;hash:string}
const labels:Record<Status,string>={pending:'Pendiente',submitted:'En revisión',changes_requested:'Requiere ajustes',accepted:'Cumplida'}
const field='block w-full rounded-lg border border-graphite/15 bg-white p-2 mt-1'
const api=(body:object)=>academyPost('academyContinuousFn',body)
export default function ContinuousLearning(){
  const {user}=useAuth()
  const student=user?.rol==='alumno'
  const [tasks,setTasks]=useState<Task[]>([]),[next,setNext]=useState<string|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('')
  const [filter,setFilter]=useState<'all'|'open'|'accepted'>('all')
  const demo=import.meta.env.MODE==='review'
  async function load(cursor?:string){
    setLoading(true);setError('')
    try{const r=await api({action:'list',...(cursor&&{cursor})});setTasks(old=>cursor?[...old,...r.tasks]:r.tasks);setNext(r.next)}
    catch(e){setError(e instanceof Error?e.message:'No se pudieron recuperar los expedientes.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{if(!demo&&user?.id)void load();else setLoading(false)},[user?.id,demo])
  const shown=tasks.filter(t=>filter==='all'||(filter==='accepted'?t.status==='accepted':t.status!=='accepted'))
  return <main className="max-w-5xl mx-auto p-4 md:p-8 space-y-5">
    <header><h1 className="font-serif text-3xl text-graphite">Aprendizaje continuo</h1><p className="text-sm text-graphite/75 mt-2">{student?'Actualizaciones obligatorias y evidencias de aplicación. Tus calificaciones anteriores se conservan.':'Seguimiento de actualizaciones obligatorias, evidencia y competencias por versión. Las decisiones de cumplimiento son humanas.'}</p></header>
    {demo?<p className="bg-white p-4 rounded-xl">Vista aislada. Los expedientes reales requieren una sesión y las Functions configuradas.</p>:<>
      <div className="flex flex-wrap gap-2 items-center"><label>Estado <select className="rounded-lg border p-2 ml-1" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">Todos</option><option value="open">Abiertos</option><option value="accepted">Cumplidos</option></select></label><button className="btn-secondary" disabled={loading} onClick={()=>void load()}>Actualizar lista</button></div>
      {error&&<p role="alert" className="text-red-700">{error}</p>}
      {loading&&<p role="status">Cargando expedientes…</p>}
      {!loading&&!error&&!shown.length&&<p>No hay expedientes con este filtro en la página cargada.</p>}
      {shown.map(task=><TaskCard key={task.id+':'+task.revision} task={task} student={student} refresh={()=>load()}/>)}
      {next&&<button className="btn-secondary" disabled={loading} onClick={()=>void load(next)}>Cargar más expedientes</button>}
    </>}
  </main>
}
function TaskCard({task,student,refresh}:{task:Task;student:boolean;refresh:()=>Promise<void>}){
  const person=useStore(s=>s.usuarios.find(u=>u.id===task.pupil))
  const [value,setValue]=useState(''),[feedback,setFeedback]=useState(''),[demonstration,setDemonstration]=useState('partial')
  const [events,setEvents]=useState<Event[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  async function operate(action:object,update=true){
    setBusy(true);setError('')
    try{const r=await api({...action,taskId:task.id,revision:task.revision});if(update)await refresh();else setEvents(r.events)}
    catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.')}
    finally{setBusy(false)}
  }
  return <article className="bg-white rounded-2xl border border-graphite/10 p-4 sm:p-5 space-y-3 text-sm">
    <div className="flex justify-between gap-2 flex-wrap items-start"><h2 className="font-medium text-lg break-words">{task.title} · v{task.numero}</h2><span className={task.overdue?'text-red-700 font-medium':'text-cobalt font-medium'}>{labels[task.status]}{task.overdue?' · Vencida':''}</span></div>
    <p>Desde v{task.sourceNumber} · Fecha límite: {new Date(task.dueAt).toLocaleString('es-MX')}</p>
    {!student&&<p className="break-all">Alumno: {person ? [person.nombre,person.apellido].filter(Boolean).join(' ') : task.pupil}</p>}
    <p>{task.note}</p><p><strong>Evidencia solicitada:</strong> {task.evidenceInstruction}</p>
    {student&&<Link className="btn-secondary" to={'/app/curso/'+task.courseId}>Abrir versión asignada</Link>}
    {task.latestEvidence&&<div className="bg-cream rounded-xl p-3"><strong>Última evidencia</strong><p className="whitespace-pre-wrap break-words mt-1">{task.latestEvidence}</p></div>}
    {task.feedback&&<p className="whitespace-pre-wrap break-words"><strong>Retroalimentación:</strong> {task.feedback}</p>}
    {task.competencies&&<details><summary className="cursor-pointer font-medium text-cobalt">Medición de competencias ({task.competencies.length})</summary>
      <p className="mt-2">Se comparan respuestas a reactivos objetivos idénticos. No es una certificación ni modifica notas previas.{!task.baselineVerified?' La línea base no está plenamente verificada.':''}</p>
      {!task.competencies.length&&<p>No hay reactivos objetivos etiquetados.</p>}
      {task.competencies.map(c=><div key={c.name} className="border-t mt-2 pt-2"><strong>{c.name}</strong><p>Versión actual: {c.afterCorrect}/{c.afterAnswered} aciertos · {c.afterItems} reactivos.</p><p>{c.matched?<>Comparables: {c.matched} · {c.beforeHits}/{c.matched} → {c.afterHits}/{c.matched} · variación {c.deltaPoints!>0?'+':''}{c.deltaPoints} pp.</>:'Sin medición pre/post comparable.'} {c.afterItems-c.matched} reactivos actuales fuera de la comparación.</p></div>)}
    </details>}
    {student&&['pending','changes_requested'].includes(task.status)&&<fieldset disabled={busy} className="space-y-2">
      <label>Descripción de evidencia<textarea className={field} maxLength={3000} value={value} onChange={e=>setValue(e.target.value)} placeholder="Describe qué aplicaste, cómo y cuál fue el resultado observable. No incluyas datos personales de terceros."/></label>
      <button className="btn-primary" disabled={!value.trim()} onClick={()=>void operate({action:'submit',evidence:value})}>Entregar evidencia</button>
    </fieldset>}
    {!student&&task.status==='submitted'&&<fieldset disabled={busy} className="space-y-2">
      <label>Valoración de aplicación<select className={field} value={demonstration} onChange={e=>setDemonstration(e.target.value)}><option value="partial">Parcial</option><option value="not_demonstrated">No demostrada</option><option value="demonstrated">Demostrada</option></select></label>
      <label>Retroalimentación de revisión<textarea className={field} maxLength={1500} value={feedback} onChange={e=>setFeedback(e.target.value)}/></label>
      <div className="flex gap-2 flex-wrap"><button className="btn-secondary" disabled={!feedback.trim()} onClick={()=>void operate({action:'review',outcome:'changes_requested',feedback,demonstration})}>Solicitar ajustes</button><button className="btn-primary" disabled={!feedback.trim()||demonstration!=='demonstrated'} onClick={()=>void operate({action:'review',outcome:'accepted',feedback,demonstration})}>Aceptar evidencia</button></div>
    </fieldset>}
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {task.revision>0&&<><button className="underline text-cobalt" disabled={busy} onClick={()=>events?setEvents(null):void operate({action:'history'},false)}>{events?'Ocultar historial':'Ver historial de evidencia'}</button>
      {events?.map(e=><div className="border-t pt-2 break-words" key={e.revision}><strong>{e.action==='submit'?'Entrega':labels[e.outcome!]}</strong> · {new Date(e.at).toLocaleString('es-MX')}<p className="whitespace-pre-wrap">{e.evidence??e.feedback}</p><small className="break-all">Huella: {e.hash}</small></div>)}</>}
  </article>
}
