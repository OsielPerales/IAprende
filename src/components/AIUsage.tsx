import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { Activity, RefreshCw } from 'lucide-react'
import { db } from '../lib/firebase'

const labels: Record<string, string> = {
    interview: 'Entrevistas de proceso', image: 'Ilustraciones', tutor: 'Asistente general', course: 'Generación de cursos', grade: 'Evaluación de respuestas',
    path: 'Ruta de aprendizaje', gaps: 'Brechas de conocimiento', analytics: 'Consultas de clase',
    digest: 'Resumen diario', simulate: 'Simulador', evaluate: 'Evaluación de prompts', translate: 'Lectura y traducción',
}
function labelFor(key: string) {
    const [vendor, task] = key.split('_')
    if (!task) return labels[key] ?? key
    return (labels[task] ?? task) + ' · ' + (vendor === 'gemini' ? 'Gemini' : 'Anthropic')
}
const fmt = new Intl.NumberFormat('es-MX')
type Counts = Record<'requests' | 'failures' | 'retries' | 'input' | 'output' | 'elapsedMs', number>
type Data = Record<string, Counts>
const today = () => new Date().toISOString().slice(0, 10)

export function AIUsage() {
    const [day, setDay] = useState(today)
    const [reload, refresh] = useState(0)
    const [data, setData] = useState<Data | null>(null)
    const [error, setError] = useState(false)
    useEffect(() => {
        let active = true
        setData(null)
        setError(false)
        getDoc(doc(db, 'ai_metrics', day)).then(snap => {
            if (active) setData((snap.data() ?? {}) as Data)
        }).catch(() => { if (active) setError(true) })
        return () => { active = false }
    }, [day, reload])
    const rows = Object.entries(data ?? {}).sort((a, b) => b[1].requests - a[1].requests)
    const sum = (key: keyof Counts) => rows.reduce((n, [, row]) => n + row[key], 0)
    return <section aria-label="Actividad de IA" className="bg-white rounded-2xl p-5 shadow-soft border border-graphite/5">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl flex items-center gap-2"><Activity className="text-cobalt w-5" />Actividad de IA</h2>
            <div className="flex items-center gap-2">
                <input type="date" data-guide="usage-day" aria-label="Día de actividad en UTC" value={day} max={today()}
                    onChange={e => { if (e.target.value && e.target.validity.valid) setDay(e.target.value) }}
                    className="border border-graphite/15 rounded-lg p-2 text-sm" />
                <button aria-label="Actualizar actividad" onClick={() => refresh(n => n + 1)}
                    className="p-3 bg-cobalt/10 text-cobalt rounded-xl"><RefreshCw size={16} /></button>
            </div>
        </div>
        <p className="text-xs text-graphite/70 mt-2">Día UTC · Consumo informado por el proveedor{import.meta.env.MODE === 'review' && ' · Datos de ejemplo'}</p>
        {error ? <p role="alert" className="mt-4 text-red-700">No se pudo consultar la actividad. Intenta actualizar.</p>
            : !data ? <p role="status">Consultando actividad…</p>
            : !rows.length ? <p className="mt-4 text-sm">Sin actividad registrada en esta fecha.</p>
            : <>
                <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 my-4">
                    {Object.entries({ Solicitudes: sum('requests'), Tokens: sum('input') + sum('output'), Reintentos: sum('retries'), Fallos: sum('failures') })
                        .map(([label, n]) => <div key={label} className="bg-cream p-3 rounded-xl">
                            <dt className="text-xs text-graphite/70">{label}</dt>
                            <dd className="font-mono text-lg break-all">{fmt.format(n)}</dd>
                        </div>)}
                </dl>
                {rows.map(([task, r]) => <div key={task} className="flex flex-wrap justify-between gap-2 py-3 border-t border-graphite/10 text-sm">
                    <strong>{labelFor(task)}</strong>
                    <div className="text-graphite/75">
                        <p>{fmt.format(r.requests)} solicitudes · {fmt.format(r.failures)} fallos · {fmt.format(r.retries)} reintentos</p>
                        <p className="text-xs mt-1">Tokens de entrada {fmt.format(r.input)} · salida {fmt.format(r.output)} · {(r.elapsedMs / Math.max(1, r.requests) / 1000).toFixed(1)} s en promedio</p>
                    </div>
                </div>)}
            </>}
    </section>
}
