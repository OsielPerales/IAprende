import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Journal, Reflection } from '../../functions/src/learningPath'
import type { Scope } from '../../functions/src/evidence'
import { accessJournal } from '../lib/evidence'
import { learningPath } from '../lib/learningPath'
import type { Bloque, Curso, CuestionarioRespuesta } from '../types'

const date = (time: number | string) => new Date(time).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const label = { guided: 'Necesité ayuda', independent: 'Lo hice sin ayuda' }
const demo = import.meta.env.MODE === 'review'
const link = 'inline-flex min-h-11 items-center text-cobalt underline'
type Step = ReturnType<typeof learningPath>[number]

function useJournal() {
    const [journal, set] = useState<Journal>()
    const [error, fail] = useState('')
    const [busy, wait] = useState(true)
    const [revision, reload] = useState(0)
    useEffect(() => {
        let active = true
        wait(true)
        fail('')
        accessJournal({ action: 'journalRead' }).then(data => { if (active) set(data) })
            .catch(e => { if (active) fail(e.message) }).finally(() => { if (active) wait(false) })
        return () => { active = false }
    }, [revision])
    async function update(entry?: Scope & { result: Reflection['result'] }) {
        if (!journal || busy || error) return false
        wait(true)
        try {
            set(await accessJournal(entry ? { ...entry, action: 'journalAdd', version: journal.version } :
                { action: 'journalClear', version: journal.version }))
            return true
        } catch (e) { fail((e as Error).message); return false }
        finally { wait(false) }
    }
    const status = error ? <div role="alert">{error} <button type="button" className={link} onClick={() => reload(n => n + 1)}>Actualizar mi ruta</button></div> :
        busy ? <p role="status">Actualizando mi ruta…</p> : null
    return { journal, update, status }
}

export function SaveReflection({ scope }: { scope: Scope }) {
    const { update, status } = useJournal()
    const [saved, set] = useState<Reflection['result']>()
    if (saved) return <p role="status">Autoevaluación guardada · {label[saved]}. <Link className={link} to="/app">Ver mi ruta</Link></p>
    return <div className="space-y-2">
        <strong>¿Cómo lo resolviste?</strong>
        <p>Opcional. Guarda en tu ruta personal el curso, la competencia, la fecha y tu elección. Tu explicación y tu respuesta se quedan aquí. Puedes borrar las autoevaluaciones desde Inicio.</p>
        {demo && <p>En esta demostración se guarda en el navegador.</p>}
        {status ?? <div className="grid gap-2 sm:grid-cols-2">
            {(['guided', 'independent'] as const).map(result => <button key={result} type="button"
                onClick={async () => { if (await update({ ...scope, result })) set(result) }}>{label[result]}</button>)}
        </div>}
    </div>
}

function StepCard({ step, first }: { step: Step; first?: boolean }) {
    return <article className={'p-4 rounded-xl space-y-2 break-words ' + (first ? 'bg-cream/70' : 'border border-graphite/10')}>
        <div className="flex flex-wrap gap-2 justify-between items-center">
            <h3 className="text-lg font-medium">{step.name}</h3>
            <span className="text-xs text-cobalt">{step.rows.length === 1 ? '1 curso' : step.rows.length + ' cursos'} · {step.due ? 'Repaso pendiente' :
                step.check ? 'Próximo repaso el ' + date(step.check) : 'Práctica sugerida'}</span>
        </div>
        <p>{step.reason}</p>
        <p className="text-graphite/70">{step.target.title}</p>
        <Link className="inline-flex min-h-11 items-center bg-cobalt text-white rounded-xl px-4" to={step.link}>
            {step.due ? 'Hacer el repaso' : 'Practicar ahora'}</Link>
        <details>
            <summary className="cursor-pointer py-2 text-cobalt">Ver mi recorrido</summary>
            <p>Cuestionarios por curso · Última entrega de cada bloque</p>
            <ol>{step.rows.map(r => <li key={r.course} className="py-2 border-b border-graphite/10">
                {r.at ? date(r.at) : 'Sin fecha'} · {r.title} · {r.hits} de {r.answered} aciertos
            </li>)}</ol>
            {!!step.history.length && <>
                <p className="mt-3 font-medium">Mis autoevaluaciones</p>
                <ol>{[...step.history].reverse().map((e,i) => <li key={i} className="mt-1">
                    {date(e.at)} · {step.rows.find(r => r.course === e.course)?.title} · {label[e.result]}
                </li>)}</ol>
            </>}
        </details>
    </article>
}

type Props = { student: string; courses: Curso[]; blocks: Bloque[]; entries: CuestionarioRespuesta[] }
export function LearningRoute({ student, courses, blocks, entries }: Props) {
    const { journal, status, update } = useJournal()
    const [confirm, ask] = useState(false)
    const [notice, announce] = useState('')
    const steps = learningPath(student, courses, blocks, entries, journal?.events ?? [])
    return <section aria-label="Mi ruta de aprendizaje" data-guide="learning-route" className="rounded-2xl bg-white p-4 sm:p-5 shadow-soft space-y-3 text-sm">
        <h2 className="font-serif text-xl">Mi ruta de aprendizaje</h2>
        <p>Reúne competencias con el mismo nombre en tus cursos activos. Los repasos y las autoevaluaciones no cambian tu nota.</p>
        {demo && student === 'demo-alumno-001' && !courses.some(c => c.id === 'c-taller-ruta') &&
            <button className={link} onClick={async () => (await import('../review/firebase')).addRouteExample()}>
                Simular un segundo curso con datos ficticios
            </button>}
        {status}
        {notice && <p role="status">{notice}</p>}
        {steps.length ? <StepCard step={steps[0]} first/> : <p>Responde un cuestionario con competencias para recibir tu primera sugerencia.</p>}
        {steps.length > 1 && <details>
            <summary className="cursor-pointer py-3 font-medium text-cobalt">Ver todas mis competencias ({steps.length})</summary>
            <div className="space-y-2">{steps.slice(1).map(s => <StepCard key={s.key} step={s}/>)}</div>
        </details>}
        <details>
            <summary className="cursor-pointer py-2 text-cobalt">Cómo funciona y cómo borrar mis datos</summary>
            <p>Primero aparecen los repasos pendientes y después los errores repetidos o recientes. Cada curso muestra solo tus respuestas válidas a preguntas etiquetadas.</p>
            <p className="mt-2">Si anotas que necesitaste ayuda, vuelve en 3 días. Si trabajaste sin ayuda, vuelve en 7 días. Cuando repitas sin ayuda al vencer el plazo, prueba en 21 días. Son sugerencias de práctica.</p>
            <p className="mt-2">Se conservan hasta 60 autoevaluaciones, incluidas las de cursos que ya no se muestran. Los avisos locales de 72 h se gestionan por separado en la práctica.</p>
            {demo && <p className="mt-2">Demostración con datos locales de este navegador.</p>}
            {!!journal?.events.length && !status && (!confirm ?
                <button className={link} onClick={() => ask(true)}>Borrar mis autoevaluaciones</button> :
                <div className="mt-3 space-y-1">
                    <p>Se eliminarán las {journal.events.length} autoevaluaciones guardadas de todos tus cursos. Conservarás tus entregas y calificaciones.</p>
                    <div className="flex gap-4 flex-wrap">
                        <button className="min-h-11 text-red-700 underline" onClick={async () => {
                            if (await update()) announce('Autoevaluaciones eliminadas.')
                            ask(false)
                        }}>Confirmar borrado</button>
                        <button className={link} onClick={() => ask(false)}>Cancelar</button>
                    </div>
                </div>)}
        </details>
    </section>
}
