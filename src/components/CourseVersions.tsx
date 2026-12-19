import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { academyPost } from './AcademyAudit'
import type { Curso } from '../types'

type BlockRef = { id:string; orden:number; tipo:string }
type Diff = { media?: {added:number;removed:number;changed:number;unresolved:string[]}; details: {key:string;before:BlockRef|null;after:BlockRef|null}[]; added: string[]; removed: string[]; changed: string[]; metadataChanged: boolean; evaluationChanged: boolean; identical: boolean; expectedHash: string; baseHash: string; base: string; target: string }
export function CourseVersions({ course, courses, admin }: { course: Curso; courses: Curso[]; admin: boolean }) {
  const navigate = useNavigate()
  const [busy,setBusy] = useState(false), [status,setStatus] = useState('')
  const [diff,setDiff] = useState<Diff|null>(null)
  const [policy,setPolicy] = useState('none'), [note,setNote] = useState('')
  const [days,setDays]=useState(30),[evidence,setEvidence]=useState('')
  const releases = courses.filter(c=>c.publicado && c.familia_id === course.familia_id && !!course.familia_id).sort((a,b)=>(b.numero_version ?? 0)-(a.numero_version ?? 0))
  const head = releases[0]
  const draft = courses.find(c=>!c.publicado && !c.version_discarded && c.familia_id === course.familia_id && !!course.familia_id)
  const route = (id:string) => `/${admin?'admin':'maestro'}/curso/${id}/editar`
  async function run(work:()=>Promise<void>) {
    setBusy(true);setStatus('')
    try { await work() } catch(e) { setStatus(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setBusy(false) }
  }
  async function fork() {
    if (!confirm('¿Crear borrador independiente? No se cambian las evaluaciones ni el curso publicado.')) return
    await run(async()=>{const r=await academyPost('academyVersionsFn',{action:'fork',cursoId:course.id});navigate(route(r.cursoId))})
  }
  async function compare() {
    const base = course.publicado ? head : releases.find(c=>c.id===course.base_version)
    if (!base || base.id===course.id) return
    setDiff(null)
    await run(async()=>{setDiff(await academyPost('academyVersionsFn',{action:'compare',cursoId:base.id,otherId:course.id}))})
  }
  async function publish() {
    if (!diff || diff.identical || (policy!=='none'&&!note.trim())) return
    if (!confirm('¿Publicar una nueva versión con la política seleccionada? Se copiarán las asignaciones vigentes; las notas anteriores no cambiarán.')) return
    await run(async()=>{const r=await academyPost('publishCourseFn',{cursoId:course.id,expectedHash:diff.expectedHash,baseHash:diff.baseHash,politica:policy,...(policy!=='none'&&{nota:note.trim()}),...(policy==='required'&&{plazoDias:days,evidencia:evidence.trim()||note.trim()})});setDiff(null);setStatus(`Versión ${r.version} publicada. Avisos: ${r.notified ?? 0}.`)})
  }
  if (course.version_discarded) return <p className="p-4 rounded-xl bg-cream">Borrador descartado; se conserva el historial.</p>
  if (!course.publicado && !course.familia_id) return null
  return <section className="rounded-2xl bg-white p-4 space-y-3 border border-graphite/10 text-sm">
    <h2 className="font-medium">{course.publicado ? `Versión ${course.numero_version ?? 'histórica'} · solo lectura` : 'Actualización independiente'}</h2>
    <p>Los bloques y las evaluaciones de cada publicación permanecen separados. Una restauración se publica como una versión nueva.</p>
    {course.publicado && !course.version_hash && <><p>El estado anterior no puede certificarse retroactivamente. Registra una línea base de lo que existe hoy.</p><button disabled={busy} className="btn-secondary" onClick={()=>{if(confirm('¿Registrar línea base actual, sin certificar el pasado?'))void run(async()=>{await academyPost('academyVersionsFn',{action:'adopt',cursoId:course.id});setStatus('Línea base registrada.')})}}>Registrar línea base</button></>}
    {course.publicado && course.version_hash && <div className="flex flex-wrap gap-2">
      {draft ? <Link className="btn-secondary" to={route(draft.id)}>Abrir borrador vigente</Link> : <button disabled={busy} className="btn-primary" onClick={fork}>{head?.id===course.id?'Crear actualización':'Restaurar como borrador'}</button>}
      {head && head.id!==course.id && <button className="btn-secondary" disabled={busy} onClick={compare}>Comparar con vigente</button>}
    </div>}
    {releases.length>0 && <details><summary className="cursor-pointer text-cobalt">Historial de versiones ({releases.length})</summary><div className="space-y-2 mt-2">{releases.map(c=><Link key={c.id} to={route(c.id)} className="block underline">Versión {c.numero_version}{c.id===head?.id?' · vigente':''} — {c.titulo}</Link>)}</div></details>}
    {!course.publicado && <div className="flex flex-wrap gap-2"><button className="btn-secondary" disabled={busy} onClick={compare}>Comparar y revisar publicación</button><button className="btn-ghost text-red-700" disabled={busy} onClick={()=>{if(confirm('¿Descartar este borrador? Se conservará el historial.'))void run(async()=>{await academyPost('academyVersionsFn',{action:'discard',cursoId:course.id});navigate(route(course.base_version!))})}}>Descartar borrador</button></div>}
    {diff && <div className="border-t pt-3 space-y-3" role="status"><p>{diff.identical?'Sin cambios respecto a la base.':`${diff.added.length} bloques nuevos · ${diff.changed.length} modificados · ${diff.removed.length} eliminados.`}</p><p>{diff.evaluationChanged?'Cambió el instrumento de evaluación. No comparar calificaciones directamente.':'Sin cambios detectados en el instrumento.'}{diff.metadataChanged?' Cambió la ficha del curso.':''}</p>{diff.media&&<p>Archivos multimedia: {diff.media.added} nuevos · {diff.media.changed} cambiados · {diff.media.removed} retirados. {diff.media.unresolved.length>0&&'Importa los recursos sin sellar antes de publicar ('+diff.media.unresolved.length+').'} </p>}{diff.details.length>0&&<details><summary className="cursor-pointer text-cobalt">Detalle por bloque</summary>{diff.details.map(row=><p key={row.key} className="mt-1">{row.before?`${row.before.orden}. ${row.before.tipo}`:'Nuevo'} → {row.after?`${row.after.orden}. ${row.after.tipo}`:'Eliminado'}</p>)}</details>}
      {!course.publicado && !diff.identical && <><label className="block">Aviso a alumnos que completaron una versión anterior<select value={policy} onChange={e=>setPolicy(e.target.value)} className="block w-full border rounded-lg p-2 mt-1"><option value="none">Sin aviso</option><option value="recommended">Repaso recomendado</option><option value="required">Actualización requerida</option></select></label>{policy!=='none'&&<label className="block">Qué cambió y qué debe revisar el alumno<textarea maxLength={600} required value={note} onChange={e=>setNote(e.target.value)} className="block w-full border rounded-lg p-2 mt-1"/></label>}{policy==='required'&&<><label className="block">Plazo de cumplimiento (días)<input type="number" min={1} max={90} step={1} value={days} onChange={e=>setDays(Number(e.target.value))} className="block w-full border rounded-lg p-2 mt-1"/></label><label className="block">Evidencia de aplicación solicitada<textarea maxLength={600} value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Si queda vacío, se usará la instrucción de repaso." className="block w-full border rounded-lg p-2 mt-1"/></label><p>Se abrirá un expediente por alumno elegible; se cierra con revisión humana.</p></>}<button disabled={busy||!!diff.media?.unresolved.length||(policy==='required'&&(!Number.isInteger(days)||days<1||days>90))||(policy!=='none'&&!note.trim())} className="btn-primary" onClick={publish}>Aprobar y publicar nueva versión</button></>}
    </div>}
    {status&&<p role="status">{status}</p>}
  </section>
}
