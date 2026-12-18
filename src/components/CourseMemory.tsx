import { readDue, reminderKey } from '../lib/practiceCase'
import { skillsFor } from '../lib/competencies'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { courseMemory } from '../lib/learningMemory'
import { useStore } from '../store/useStore'
import type { Curso } from '../types'

export function CourseMemory({ userId, course }: { userId: string; course: Curso }) {
    const { bloques, respuestas, loadProgresoAlumno } = useStore()
    const [seen, setSeen] = useState<string[] | null>(null)
    const [error, setError] = useState(false)
    useEffect(() => {
        let active = true
        loadProgresoAlumno(userId, course.id).then(p => {
            if (active) setSeen(p?.bloques_completados ?? [])
        }).catch(() => { if (active) setError(true) })
        return () => { active = false }
    }, [userId, course.id, loadProgresoAlumno])
    const memory = courseMemory(userId, course.id, bloques, respuestas, seen ?? [])
    const { next, pending, total, completed, average } = memory
    const skills = skillsFor(course.id, userId, bloques, respuestas)
    const review = skills.find(s => s.review.length)
    const due = skills.filter(s => {
        const time = readDue(reminderKey(userId, course.id, s.name))
        return s.answered > 0 && time && time <= Date.now()
    })
    const title = next?.contenido.titulo
    const path = '/app/curso/' + encodeURIComponent(course.id)
    return <article className="bg-white rounded-2xl p-5 shadow-soft border border-graphite/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-graphite">{course.titulo}</h3>
            <Link className="text-sm text-cobalt underline" to={path}>Abrir curso</Link>
        </div>
        {course.descripcion && <p className="text-sm text-graphite/70 line-clamp-2">{course.descripcion}</p>}
        {error ? <p role="alert">No se pudo consultar tu avance.</p> : !seen ? <p role="status">Consultando avance…</p>
            : total > 0 && <>
                <div className="text-sm text-graphite/80">{completed.size} de {total} bloques completados{average !== null && ` · Promedio ${average}%`}</div>
                <progress aria-label="Avance del curso" value={completed.size} max={total} className="block w-full h-2 accent-cobalt" />
                {pending > 0 && <p className="text-sm text-graphite/70">{pending} en revisión docente</p>}
                {due.length > 0 && <Link className="block text-cobalt text-sm font-medium underline break-words"
                    to={'/app/calificaciones?repasar=' + encodeURIComponent(course.id) + '&seguimiento=1'}>
                    Repaso de 72 h · {due.map(s => s.name).join(', ')}
                </Link>}
                {review && <Link className="block text-cobalt text-sm font-medium underline break-words"
                    to={'/app/calificaciones?repasar=' + encodeURIComponent(course.id)}>Repasar · {review.name}</Link>}
                {next ? <Link className="btn-primary text-sm whitespace-normal max-w-full break-words"
                    to={path + '?paso=' + encodeURIComponent(next.id)}>
                    {completed.size ? 'Continuar' : 'Empezar'} · Bloque {next.orden}{typeof title === 'string' && title ? ' · ' + title : ''} →
                </Link> : <Link to="/app/calificaciones" className="text-cobalt text-sm font-medium">Recorrido completo · Ver calificaciones →</Link>}
            </>}
    </article>
}
