import { reviewQueue, statusLabels } from '../lib/reviewQueue'
import { WorkspaceGuide } from './WorkspaceGuide'
import { Plus, ChevronRight } from 'lucide-react'
import { ProcessEditor, ProcessSummary, InterviewAssistant, Portfolio } from './ProcessInterview'
import { routes as destinations, validProcess, type Process } from '../../functions/src/opportunity'
import { useEffect, useRef, useState } from 'react'
import { collection, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { db } from '../lib/firebase'
import { AI_FUNCTIONS_URL } from '../lib/ai'
import { authenticatedFetch } from '../lib/http'
import { useStore } from '../store/useStore'
import type { Curso, Bloque } from '../types'
import { evaluate, inspect, validBrief, type Brief, type Report } from '../../functions/src/audit'
import { isObjective, levels, objectives, validDesign } from '../../functions/src/ai/director'
import { labels } from '../../functions/src/ai/lessonBlocks'
import { CourseGeneratorModal } from './CourseGeneratorModal'

const phases = { corregir: 'Corregir contenido', instrumentar: 'Preparar evaluación', calificar: 'Revisar entregas',
  recopilar: 'Ampliar muestra', reforzar: 'Reforzar aprendizaje', transferir: 'Verificar en el puesto' }
const modes = { semi: 'Semiautomático', auto: 'Automático diario' }
const choices = { aceptar: 'Aceptar estrategia', replantear: 'Pedir ajustes', proyecto: 'Crear propuesta de proyecto' }
const field = 'block w-full min-w-0 mt-1 rounded-xl border border-graphite/15 p-2.5 bg-white text-sm'
const fmt = (n?: number | null) => n == null ? 'Sin datos' : n.toFixed(1) + ' %'
type Decision = { action: keyof typeof choices; note: string; at: string; actor: string }
type Review = { continuous?: {total:number;pending:number;submitted:number;changes_requested:number;accepted:number;overdue:number}; revision: number; at: string; checkedAt: string; brief: Brief; report: Report; decision?: Decision
  comparable?: boolean; previousPhase?: Report['phase']; previousMean?: number; errorAt?: string; actor: string }

export async function academyPost(name: string, body: object) {
  if (!AI_FUNCTIONS_URL) throw Error('Configura la URL de Functions para guardar en el servidor.')
  const res = await authenticatedFetch(AI_FUNCTIONS_URL + '/' + name, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  return res.json()
}

export function Findings({ title, blocks, edit }: { title: string; blocks: Bloque[]; edit: (id: string) => void }) {
  const { findings } = inspect(title, blocks)
  const errors = findings.filter(f => f.error).length
  return <details className="rounded-2xl bg-white p-4 text-sm shadow-soft" id="auditoria">
    <summary data-guide="course-audit" className="cursor-pointer font-medium">Auditor pedagógico · {errors} bloqueos · {findings.length - errors} sugerencias</summary>
    <p className="mt-2">Revisión de estructura en vivo. Confirma la exactitud y pertinencia de los contenidos antes de publicar.</p>
    {findings.map((f, i) => <div key={i} className="mt-2 border-t border-graphite/10 pt-2">
      <strong className={f.error ? 'text-red-700' : 'text-cobalt'}>{f.error ? 'Bloqueo' : 'Sugerencia'} </strong>
      {f.block && <button className="underline" onClick={() => edit(f.block)}>Bloque {f.number}</button>} · {f.action}
    </div>)}
  </details>
}

export function NeedIntake() {
  const navigate = useNavigate()
  const [process, measure] = useState<Process>()
  const [destination, select] = useState<Brief['destino']>('academia')
  const [evidence, edit] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  return <section className="bg-white rounded-2xl shadow-soft p-5 text-sm">
    <h2 className="text-xl">Nueva necesidad</h2>
    <form className="mt-3 space-y-3" onSubmit={async event => {
      event.preventDefault()
      if (busy || !AI_FUNCTIONS_URL || (process && !validProcess(process))) return
      const data = Object.fromEntries(new FormData(event.currentTarget))
      wait(true); fail('')
      try {
        const { cursoId } = await academyPost('academyReviewFn', { action: 'intake', ...data, proceso: process, destino: destination })
        navigate('/admin/curso/' + cursoId + '/editar')
      } catch (e) { fail(e instanceof Error ? e.message : 'No se pudo registrar la necesidad.') }
      finally { wait(false) }
    }}>
      <p>Se creará un borrador con un título visible para usuarios registrados. La ficha y el informe inicial quedan reservados a administración.</p>
      <label className="block">Título público del borrador<input className={field} required maxLength={120} name="titulo" /></label>
      <label className="block">Necesidad interna<textarea className={field} required minLength={8} maxLength={600} name="necesidad" /></label>
      <InterviewAssistant apply={value => { if (!evidence || confirm('¿Sustituir la evidencia actual?')) edit(value) }} />
      <ProcessEditor value={process} change={measure} route={destination} choose={select} />
      <label className="block">Destino inicial
        <select className={field} value={destination} onChange={e => select(e.target.value as Brief['destino'])}>
          {Object.entries(destinations).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
      <label className="block">Evidencia de éxito<textarea value={evidence} onChange={e => edit(e.target.value)} className={field} required minLength={5} maxLength={300} name="evidencia" /></label>
      <p>Inicio semiautomático · meta provisional 80 % · muestra de 5 · 45 minutos. Ajusta estos criterios en Diseño y seguimiento.</p>
      {AI_FUNCTIONS_URL ? <button disabled={busy || (!!process && !validProcess(process))} className="btn-primary">Registrar necesidad</button> :
        <p>Para probar la ficha sin servidor, abre Editar en el curso de ejemplo.</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  </section>
}

export function AcademyInbox() {
  const { cursos, coursesStatus } = useStore()
  const [filter, setFilter] = useState('all')
  const [loaded, setLoaded] = useState(false)
  const [newNeed, toggle] = useState(false)
  const [view, choose] = useState('Revisiones')
  const [reviews, load] = useState<(Review & { id: string })[]>([])
  const [projects, list] = useState<any[]>([])
  const [failed, fail] = useState(false)
  useEffect(() => {
    const a = onSnapshot(collection(db, 'academy_reviews'), s => {
      load(s.docs.map(d => ({ ...d.data() as Review, id: d.id })))
      setLoaded(true)
    }, () => { load([]); fail(true) })
    const b = onSnapshot(collection(db, 'academy_projects'), s => list(s.docs.map(d => ({ ...d.data(), id: d.id }))), () => fail(true))
    return () => { a(); b() }
  }, [])
  const queue = reviewQueue(reviews, cursos)
  const visible = queue.items.filter(row => filter === 'all' || row.status === filter)
  const measured = queue.items.filter(row => row.title && row.status !== 'failed' && validProcess(row.review.brief.proceso)).map(row => row.review)
  const incomplete = failed || coursesStatus === 'error'
  const ready = loaded && coursesStatus === 'ready' && !incomplete
  return <div className="mx-auto max-w-4xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl mb-1">Necesidades</h1>
        <p className="text-sm text-graphite/75">Registra un problema de trabajo y decide qué hacer con los resultados.</p></div>
      <button className="inline-flex items-center gap-2 bg-cobalt text-white rounded-xl px-4 py-3 text-sm" data-guide="need-new" aria-expanded={newNeed}
        onClick={() => toggle(!newNeed)}>{newNeed ? 'Minimizar formulario' : <><Plus size={18}/>Nueva necesidad</>}</button>
    </header>
    <WorkspaceGuide steps={[
      ['Registra', 'Indica el problema y la evidencia de éxito. Puedes minimizar el formulario sin perder lo escrito mientras sigas aquí.'],
      ['Revisa', 'Abre el curso y entra en Diseño y seguimiento para analizar el informe y decidir.'],
      ['Compara', 'La cartera ordena oportunidades por tiempo potencial. En Propuestas puedes descargar decisiones documentadas.'],
    ]}/>
    <div hidden={!newNeed}><NeedIntake /></div>
    {incomplete && <p role="alert">No se pudo cargar la bandeja completa. Revisa tu conexión y vuelve a entrar.</p>}
    {!incomplete && !ready && <p role="status">Consultando informes…</p>}
    {ready && <>
    <div className="flex flex-wrap gap-1 rounded-xl bg-cobalt/5 p-1" role="group" aria-label="Vistas de necesidades">
      {Object.entries({ Revisiones: reviews.length, Cartera: measured.length, Propuestas: projects.length }).map(([label,count]) =>
        <button key={label} data-guide={label === 'Revisiones' ? 'review-list' : label === 'Cartera' ? 'review-portfolio' : 'review-projects'} aria-pressed={view === label} onClick={() => choose(label)}
          className={'min-h-11 flex-1 rounded-lg px-2 text-sm ' + (view === label ? 'bg-white shadow-sm font-medium text-cobalt' : 'text-graphite/75')}>
          {label} <span className="text-xs">{count}</span></button>)}
    </div>
    {view === 'Revisiones' && <div className="space-y-3">
      {!reviews.length && <div className="bg-white p-6 rounded-xl text-sm">Aún no hay revisiones. Registra una necesidad o abre <Link className="text-cobalt underline" to="/admin/cursos">Cursos</Link> para revisar uno existente.</div>}
      {reviews.length > 0 && <div className="rounded-2xl bg-white p-4 space-y-3 border border-graphite/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl scroll-mt-24">Prioridades de revisión</h2>
          <span className="text-sm font-medium text-cobalt" role="status">{queue.attention} por atender</span>
        </div>
        <p className="text-sm text-graphite/75">Primero los errores de actualización, después los bloqueos sin decisión y las demás revisiones pendientes.</p>
        <select aria-label="Filtrar revisiones" value={filter} onChange={e => setFilter(e.target.value)}
          className="w-full rounded-xl border border-graphite/20 bg-white px-3 min-h-11 text-sm">
          <option value="all">Todos los informes ({reviews.length})</option>
          {Object.entries(statusLabels).map(([key, label]) => <option value={key} key={key}>{label} ({queue.counts[key as keyof typeof statusLabels]})</option>)}
        </select>
      </div>}
      {reviews.length > 0 && !visible.length && <div className="p-4 text-sm">Sin informes en este estado. <button className="underline text-cobalt" onClick={() => setFilter('all')}>Ver todos</button></div>}
      {visible.map(({review: r, title, status}) => <article key={r.id} className="rounded-xl bg-white p-4 border border-graphite/10 space-y-2 text-sm break-words">
        <p className={'text-xs font-medium ' + (status === 'failed' ? 'text-red-700' : 'text-cobalt')}>{statusLabels[status]} · {modes[r.brief.modo]}</p>
        {title && <Link className="flex justify-between items-center gap-2 text-base font-medium min-h-11 text-cobalt" to={'/admin/curso/' + encodeURIComponent(r.id) + '/editar#informe'}>
          <span className="min-w-0">{title}</span><ChevronRight size={18} className="shrink-0"/></Link>}
        {status === 'failed' ? <p>Repite la auditoría antes de usar los resultados anteriores.</p> : status !== 'missing' && <>
          <p>{phases[r.report.phase]} · Muestra {r.report.graded} · Mínimo {r.brief.muestra}</p>
          {r.decision ? <p>Decisión · {({ aceptar: 'Estrategia aceptada', replantear: 'Ajustes solicitados', proyecto: 'Propuesta creada' })[r.decision.action]}</p> : <p className="text-graphite/75">{r.report.strategy}</p>}
          <details><summary className="cursor-pointer text-cobalt py-2">Ver criterios y resultados</summary>
            <p>Meta {fmt(r.brief.meta)} · Promedio {fmt(r.report.mean)} · Pendientes de calificar {r.report.pending}</p>
            <p>Última comprobación {new Date(r.checkedAt).toLocaleString('es-MX')}</p>
            {r.report.phase === 'transferir' && <p>Falta comprobar la aplicación de la habilidad en el puesto.</p>}
          </details>
        </>}
      </article>)}
    </div>}
    {view === 'Cartera' && (measured.length ? <Portfolio items={measured} title={id => cursos.find(c => c.id === id)?.titulo} />
      : <p className="bg-white p-6 text-sm rounded-xl">Activa «Medir una oportunidad de proceso» en una necesidad para comparar tiempos aquí.</p>)}
    {view === 'Propuestas' && !projects.length && <p className="bg-white p-6 text-sm rounded-xl">En el informe de un curso, elige «Crear propuesta de proyecto» para guardarla aquí.</p>}
    {view === 'Propuestas' && projects.map(p => <details key={p.id} className="space-y-3 bg-white text-sm text-graphite rounded-xl p-4 break-words">
      <summary className="cursor-pointer font-medium">{p.title} · {destinations[p.brief.destino as Brief['destino']]}</summary>
      {validProcess(p.brief.proceso) && <ProcessSummary value={p.brief.proceso} />}
      <p>{p.brief.necesidad}</p><p>{p.estrategia}</p><p>{p.decision.note}</p>
      <a className="underline text-cobalt" href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(p, null, 2))}
        download={'propuesta-' + p.id + '.json'}>Descargar propuesta JSON</a>
    </details>)}
    </>}
  </div>
}

export function AcademyAudit({ curso, blocks, admin }: { curso: Curso; blocks: Bloque[]; admin: string }) {
  const store = useStore()
  const [saved, save] = useState<Review | null>(null)
  const [base, start] = useState(0)
  const [draft, change] = useState<Brief | null>(null)
  const [busy, wait] = useState(false)
  const [message, status] = useState('')
  const [note, setNote] = useState('')
  const [generating, generate] = useState(false)
  const [history, show] = useState<Review[]>([])
  const [ready, setReady] = useState(false)
  useEffect(() => onSnapshot(doc(db, 'academy_reviews', curso.id), snap => {
    save(snap.exists() ? snap.data() as Review : null)
    setReady(true)
  }, () => { setReady(false); status('No se pudo cargar la ficha. Comprueba los permisos.') }), [curso.id])
  const brief: Brief = draft ?? saved?.brief ?? {
    nivel: 'intermedio', minutos: 45, evidencia: '', modo: 'semi', necesidad: '', meta: 80, muestra: 5,
    objetivo: isObjective(curso.objetivo_pedagogico) ? curso.objetivo_pedagogico : 'auto', destino: 'academia',
    ...(validDesign(curso.diseno) ? curso.diseno : {}),
  }
  const stale = draft && base !== (saved?.revision ?? 0)
  const valid = validBrief(brief)
  useEffect(() => { setNote('') }, [saved?.revision])
  const demo = import.meta.env.MODE === 'review'
  const fillDraft = !!saved && !curso.publicado && blocks.length === 0
  const preview = valid ? evaluate(curso.titulo, blocks, brief, []) : null
  const report = saved?.report
  const { hash } = useLocation()
  const reportSection = useRef<HTMLElement>(null)
  useEffect(() => {
    const target = reportSection.current
    if (hash !== '#informe' || !target) return
    const details = target.closest('details')
    if (details) details.open = true
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'start' })
      target.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, !!report])
  const update = (key: keyof Brief, value: string | number | Process | undefined) => { if (!draft) start(saved?.revision ?? 0); change({ ...brief, [key]: value }); status('') }
  const select = (key: 'objetivo' | 'nivel' | 'destino' | 'modo', label: string, options: Record<string, string>) => <label className="min-w-0">{label}
    <select aria-label={label} className={field} value={brief[key]} onChange={e => update(key, e.target.value)}>
      {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
  const number = (key: 'minutos' | 'meta' | 'muestra', label: string, min: number, max: number) => <label>{label}
    <input className={field} type="number" min={min} max={max} value={brief[key] || ''} onChange={e => update(key, Number(e.target.value))} /></label>
  async function run(action: string) {
    wait(true); status('')
    try {
      if (demo && preview) {
        const entries = store.respuestas.filter(e => e.bloque_id === preview.examId)
        const at = new Date().toISOString()
        // In review mode Vite aliases Firestore to the isolated browser adapter.
        await setDoc(doc(db, 'academy_reviews', curso.id), { at, checkedAt: at, actor: admin, revision: (saved?.revision ?? 0) + 1, brief, report: evaluate(curso.titulo, blocks, brief, entries) })
        status('Simulación local. Disponible en esta pestaña hasta recargar.')
      } else {
        await academyPost('academyReviewFn', { action, cursoId: curso.id, revision: draft ? base : saved?.revision ?? 0, brief, nota: note })
        status(action === 'audit' ? 'Informe registrado.' : 'Decisión registrada.')
      }
      change(null); setNote(''); show([])
    } catch (e) { status(e instanceof Error ? e.message : 'No se pudo registrar la revisión.') }
    finally { wait(false) }
  }
  async function loadHistory() {
    try {
      const [runs, decisions] = await Promise.all(['history','decisions'].map(name => getDocs(collection(db, 'academy_reviews', curso.id, name))))
      const notes = new Map(decisions.docs.map(d => [d.id, d.data() as Decision]))
      show(runs.docs.map(d => ({ ...d.data() as Review, decision: notes.get(d.id) })).sort((a,b) => b.revision - a.revision))
    } catch { status('No se pudo consultar el historial.') }
  }
  return <details className="rounded-2xl bg-white p-5 shadow-soft text-sm break-words">
    <summary data-guide="course-design" className="cursor-pointer text-cobalt font-medium">Diseño y seguimiento · {report ? phases[report.phase] : 'Registrar necesidad'}</summary>
    <p className="my-3">Ficha privada de administración. Usa datos de proceso sin nombres ni información confidencial.</p>
    <fieldset disabled={busy} className="space-y-3 min-w-0">
      <label className="block">Necesidad de Desarrollos Elaborados
        <textarea className={field} maxLength={600} value={brief.necesidad} onChange={e => update('necesidad', e.target.value)} placeholder="¿Qué dificultad se repite y en qué proceso?" /></label>
      <InterviewAssistant apply={v => { if (!brief.evidencia || confirm('¿Sustituir la evidencia actual?')) update('evidencia', v) }} />
      <ProcessEditor value={brief.proceso} change={v => update('proceso', v)} route={brief.destino} choose={v => update('destino', v)} />
      <label className="block">Evidencia observable
        <textarea className={field} maxLength={300} value={brief.evidencia} onChange={e => update('evidencia', e.target.value)} placeholder="¿Qué deberá demostrar la persona en su puesto?" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {select('objetivo','Objetivo', objectives)}{select('nivel','Experiencia',levels)}
        {number('minutos','Minutos disponibles',10,480)}{number('meta','Meta de promedio (%)',1,100)}
        {number('muestra','Mínimo de alumnos calificados',1,1000)}{select('destino','Destino de la propuesta',destinations)}
        {select('modo','Modo de revisión',modes)}
        <p className="self-end">{brief.modo === 'auto' ? 'Al guardar, revisión diaria a las 06:00 de Matamoros. Se registra una nueva versión si cambia el resultado.' : 'Cada informe se calcula y registra cuando lo solicitas.'} Las decisiones siguen a tu cargo.</p>
      </div>
      {preview ? <div className="bg-cream p-3 rounded-xl space-y-2">
        <strong>Secuencia sugerida</strong><p>{preview.design.plan.map(k => labels[k]).join(' → ')}</p>
        <p>{preview.design.guidance}</p>
        {!!preview.missing.length && <p>Considera añadir {preview.missing.map(k => labels[k]).join(', ')}.</p>}
        {AI_FUNCTIONS_URL && <button className="btn-secondary" disabled={!!draft || !saved} onClick={() => generate(true)}>{fillDraft ? 'Generar bloques en este borrador' : 'Preparar otro borrador con IA'}</button>}
      </div> : <p>Completa la necesidad (8 caracteres), la evidencia (5 caracteres), duración de 10 a 480 minutos, meta de 1 a 100 y muestra de 1 a 1000.</p>}
      {stale && <p role="alert">La ficha cambió mientras editabas. Conserva tus notas y deshaz los cambios para ver la nueva versión.</p>}
      <button disabled={!valid || !ready || !!stale} className="btn-primary" onClick={() => run('audit')}>{demo ? 'Simular auditoría' : 'Guardar y auditar'}</button>
      {draft && <button className="btn-ghost" onClick={() => change(null)}>Deshacer cambios</button>}
    </fieldset>
    {message && <p role="status" className="mt-3 text-cobalt">{message}</p>}
    {saved && report && <section id="informe" aria-label="Informe pedagógico" ref={reportSection} tabIndex={-1} className="scroll-mt-20 mt-5 space-y-2 border-t pt-4">
      <h3 className="font-serif text-xl">Informe {saved.revision} · {phases[report.phase]}</h3>
      <p>{modes[saved.brief.modo]} · Última comprobación {new Date(saved.checkedAt).toLocaleString('es-MX')}</p>
      {saved.errorAt && <p role="alert">La última revisión automática falló. Repite la auditoría.</p>}
      <p>Evaluación puntuable final · {report.graded} calificados · {report.pending} pendientes · mínimo {saved.brief.muestra}</p>
      <p>Promedio {fmt(report.mean)} · meta {saved.brief.meta} %</p>
      {saved.continuous&&saved.continuous.total>0&&<div className="rounded-xl bg-cream p-3"><strong>Actualizaciones obligatorias</strong><p>{saved.continuous.accepted}/{saved.continuous.total} cumplidas · {saved.continuous.pending} pendientes · {saved.continuous.submitted} en revisión · {saved.continuous.changes_requested} con ajustes · {saved.continuous.overdue} vencidas.</p><p>{saved.continuous.overdue>0?'Prioriza las vencidas y revisa las barreras de aplicación.':saved.continuous.submitted>0?'Revisa las evidencias entregadas.':'Continúa el seguimiento de aplicación.'}</p></div>}
      {saved.previousPhase && <p>Informe anterior · {phases[saved.previousPhase]} · {fmt(saved.previousMean)}</p>}
      {saved.previousPhase && !saved.comparable && <p>Cambió el contenido o el criterio de medición. Revisa las diferencias antes de comparar.</p>}
      {saved.comparable && saved.previousPhase && saved.previousPhase !== report.phase && <p className="text-cobalt font-medium">Punto de inflexión · {phases[saved.previousPhase]} → {phases[report.phase]}</p>}
      {saved.brief.proceso && <><h4 className="font-medium">Medición operativa registrada</h4><ProcessSummary value={saved.brief.proceso} /></>}
      <p className="font-medium">{report.strategy}</p><p>{report.next}</p>
      <details><summary>Hallazgos registrados ({report.total})</summary>{report.findings.map((f,i) => <p key={i}>{f.number || 'Curso'} · {f.action}</p>)}</details>
      {saved.decision ? <p>{choices[saved.decision.action]} · {saved.decision.note}</p> : !demo && <fieldset disabled={busy || !!draft || !!saved.errorAt} className="space-y-2">
        <label>Decisión y siguiente paso<textarea className={field} value={note} maxLength={600} onChange={e => setNote(e.target.value)} /></label>
        <div className="flex gap-2 flex-wrap">{Object.entries(choices).map(([k,v]) => <button disabled={!note.trim()} key={k} className="btn-secondary" onClick={() => run(k)}>{v}</button>)}</div>
      </fieldset>}
      {!demo && <button className="underline text-cobalt" onClick={loadHistory}>Ver historial</button>}
      {history.map(h => <details key={h.revision}><summary>#{h.revision} · {phases[h.report.phase]} · {fmt(h.report.mean)}</summary>
        <p>{h.at} · {h.actor} · {h.brief.necesidad} · {h.brief.evidencia} · meta {h.brief.meta} %</p>
        {h.brief.proceso && <ProcessSummary value={h.brief.proceso} />}
        <p>{h.report.strategy} · {h.decision ? choices[h.decision.action] + ' · ' + h.decision.note : 'Sin decisión'}</p>
      </details>)}
    </section>}
    {generating && preview && <CourseGeneratorModal maestroId={admin} initial={{ borradorId: fillDraft ? curso.id : undefined, topic: curso.titulo, brief, count: preview.design.plan.length }} onClose={() => generate(false)} onFilled={() => status('Bloques guardados. Revisa el contenido y repite la auditoría.')} />}
  </details>
}
