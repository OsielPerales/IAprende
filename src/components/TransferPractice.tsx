import type { Scope } from '../../functions/src/evidence'
import { SaveReflection } from './LearningRoute'
import { useEffect, useId, useRef, useState } from 'react'
import { generatePracticeCase, isDemoAI } from '../lib/ai'
import { delayMs, readDue, saveDue, workshopCase, type PracticeCase } from '../lib/practiceCase'
import './TransferPractice.css'

function Decision({ activity, teacher, onFinish }: {
    activity?: PracticeCase; teacher: boolean; onFinish: () => void
}) {
    const groupId = useId()
    const [choice, select] = useState<number>()
    const [confidence, setConfidence] = useState('')
    const [reason, write] = useState('')
    const [done, complete] = useState(false)
    const feedback = useRef<HTMLDivElement>(null)
    useEffect(() => { if (done) feedback.current?.focus() }, [done])
    const question = activity?.situation ?? 'Piensa en un caso distinto de tu trabajo. ¿Qué decisión tomarías, en qué dato te apoyarías y cómo comprobarías el resultado?'
    if (teacher) return <div className="transfer-guide">
        <strong>Discusión en tres pasos</strong>
        <ol>
            <li>Lee el caso y deja un minuto para decidir en silencio. <p>{question}</p>
                {activity?.options.map((o, i) => <p key={i}>{i + 1}. {o}</p>)}</li>
            <li>En parejas, contrasten la evidencia y descarten una alternativa.</li>
            <li>{activity?.discussion ?? 'Cambia una condición y pide que cada persona explique si mantendría su decisión.'}</li>
        </ol>
        <details><summary>Guía del instructor</summary>
            {activity && <p>Opción {activity.correct + 1}. {activity.reasoning}</p>}
            <p>Comprueba si identifican un dato verificable, lo conectan con la decisión y explican cómo verificarla. Si falta un paso, modela ese paso con otro ejemplo.</p>
        </details>
    </div>
    return <>
        <fieldset disabled={done}>
            <legend>{question}</legend>
            {activity?.options.map((o, i) =>
                <label className="transfer-choice" key={i}>
                    <input type="radio" checked={choice === i} onChange={() => select(i)} name={groupId} />
                    <span>{o}</span>
                </label>)}
        </fieldset>
        <label>
            <strong>Justifica tu decisión</strong>
            <span>Usa datos ficticios. Tu texto se queda en esta pantalla.</span>
            <textarea rows={3} maxLength={600} value={reason} readOnly={done}
                placeholder="El dato que cambia mi decisión es…"
                onChange={e => write(e.target.value)} />
        </label>
        {activity && !done && <label>¿Qué tan seguro estás? (opcional)
            <select value={confidence} onChange={e => setConfidence(e.target.value)}>
                <option value="">Prefiero omitirlo</option>
                <option value="high">Puedo defender mi decisión</option>
                <option value="low">Tengo dudas</option>
            </select>
        </label>}
        {!done ? <button type="button" className="transfer-action"
            disabled={(!!activity && choice === undefined) || !reason.trim()}
            onClick={() => { complete(true); onFinish() }}>Contrastar mi decisión</button> :
            <div className="transfer-feedback" tabIndex={-1} ref={feedback}>
                {activity && <>
                    <strong>{choice === activity.correct ? 'Coincides con la solución propuesta.' : 'Compara los criterios.'}</strong>
                    <p>Propuesta · {activity.options[activity.correct]}</p>
                    <p>{activity.reasoning}</p>
                    {confidence === 'high' && choice !== activity.correct &&
                        <p>Estabas seguro. Antes de cambiar de opinión, busca qué supuesto explica la diferencia y contrástalo con el instructor.</p>}
                    {confidence === 'low' && choice === activity.correct &&
                        <p>Tu elección coincide aunque tenías dudas. Cubre la solución e intenta explicarla con tus propias palabras.</p>}
                </>}
                <strong>Revisa tu argumento</strong>
                <p>¿Citaste un dato verificable? ¿Explicaste por qué respalda tu decisión y cómo comprobarla?</p>
                <p>{activity?.discussion ?? 'Si cambiara el dato principal, ¿qué harías diferente?'}</p>
            </div>}
    </>
}

export function TransferPractice({ skill, storageKey, scope, focus, followUp }: { skill: string; storageKey?: string; scope?: Scope; focus?: boolean; followUp?: boolean }) {
    const teacher = !storageKey
    const [due, setDue] = useState(() => storageKey ? readDue(storageKey) : null)
    const [delayed, setDelayed] = useState(() => !!due && due <= Date.now())
    const [error, fail] = useState('')
    const [pending, wait] = useState(false)
    const [mode, start] = useState<{ source: 'local' | 'ai'; activity?: PracticeCase }>()
    const [finished, finish] = useState(false)
    const controller = useRef<AbortController | null>(null)
    useEffect(() => () => controller.current?.abort(), [])
    const local = workshopCase(skill, delayed || !!followUp)

    async function generate() {
        if (controller.current) return
        const request = new AbortController()
        controller.current = request
        wait(true)
        fail('')
        const timer = setTimeout(() => request.abort(), 30000)
        try {
            const data = await generatePracticeCase(skill, delayed || !!followUp, request.signal)
            if (!request.signal.aborted) start({ source: 'ai', activity: data })
            else fail('La solicitud tardó demasiado. Puedes practicar sin IA.')
        } catch {
            fail('No se pudo obtener un caso válido. Puedes continuar sin IA.')
        } finally {
            clearTimeout(timer)
            controller.current = null
            wait(false)
        }
    }

    function schedule(time: number | null) {
        if (!storageKey || !saveDue(storageKey, time)) {
            fail('Este navegador no permitió cambiar el aviso. Revisa el almacenamiento local.')
            return
        }
        fail('')
        setDue(time)
        setDelayed(false)
    }

    return <details className="transfer-practice" open={focus || delayed || undefined}>
        <summary>{teacher ? 'Preparar una práctica de grupo' : delayed ? 'Repaso de 72 h disponible' : 'Resolver otro caso sin pistas'}</summary>
        <div className="transfer-body">
            <p>{teacher ? 'Revisa el caso antes de usarlo. El grupo no recibe nada automáticamente.' :
                'Decide y explica tu razonamiento antes de comparar. Esta práctica no cambia tu calificación.'}</p>
            {!mode ? <>
                <button type="button" className="transfer-action" disabled={pending} onClick={() => { fail(''); start({ source: 'local', activity: local }) }}>
                    {local ? 'Usar caso del taller' : 'Usar guía sin IA'}
                </button>
                {!isDemoAI && <>
                    <p>Si eliges IA, se enviarán al tutor la etiqueta «{skill}» y el tipo de práctica. Consume cuota.</p>
                    <button type="button" disabled={pending} onClick={generate}>{pending ? 'Preparando caso…' : 'Generar caso con IA'}</button>
                </>}
            </> : <>
                <div className="transfer-label">{mode.source === 'local' ? (mode.activity ? 'Caso del taller' : 'Práctica abierta') : 'Borrador de IA · Comprueba los datos y la solución'}</div>
                <Decision activity={mode.activity} teacher={teacher} onFinish={() => finish(true)} />
                {finished && scope && <SaveReflection scope={scope}/>}
                {(teacher || finished || mode.source === 'ai') && <button type="button" onClick={() => { start(undefined); finish(false) }}>{!teacher && !finished ? 'Descartar caso y texto' : 'Volver a elegir práctica'}</button>}
            </>}
            {storageKey && (due || finished) && <div className="transfer-reminder">
                <p>{due ? 'Aviso local · ' + new Date(due).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) :
                    'Vuelve a aplicar este criterio en 72 horas. El aviso solo se verá al entrar desde esta cuenta y navegador.'}</p>
                {due ? <button type="button" onClick={() => schedule(null)}>{delayed && finished ? 'Cerrar seguimiento' : 'Quitar aviso'}</button> :
                    <button type="button" onClick={() => schedule(Date.now() + delayMs)}>Recordármelo en 72 h</button>}
            </div>}
            {error && <p role="alert">{error}</p>}
        </div>
    </details>
}
