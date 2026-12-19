import type { Reflection } from '../../functions/src/learningPath'
import type { Bloque, Curso, CuestionarioRespuesta } from '../types'
import { skillsFor } from './competencies'
import { readDue, reminderKey } from './practiceCase'

const keyOf = (label: string) => label.trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('es')
const day = 86400000
type Course = Pick<Curso, 'id' | 'titulo' | 'publicado'>
type Observation = {
    course: string; title: string; skill: string; at: number; hits: number; answered: number; reminder: number | null
}

export function nextCheck(events: Reflection[]) {
    const last = events.at(-1)
    if (!last) return null
    // Repeating immediately does not extend the interval. A guided attempt restarts the sequence.
    let anchor = 0, days = 0
    for (const event of events) {
        const at = Date.parse(event.at)
        if (event.result === 'guided') { anchor = at; days = 3 }
        else if (days < 7) { anchor = at; days = 7 }
        else if (at >= anchor + days * day) { anchor = at; days = 21 }
    }
    return anchor + days * day
}

// Courses must come from the student's current assignments. Matching labels are a navigation aid.
export function learningPath(student: string, assigned: Course[], blocks: Bloque[], entries: CuestionarioRespuesta[],
    events: Reflection[], now = Date.now(), reminder = readDue) {
    const map = new Map<string, Observation[]>()
    const courses = new Map(assigned.filter(c => c.publicado).map(c => [c.id, c]))
    const quizzes = new Map<string, Bloque[]>()
    for (const block of blocks) {
        if (block.tipo !== 'cuestionario' || !courses.has(block.curso_id)) continue
        const list = quizzes.get(block.curso_id) ?? []
        list.push(block)
        quizzes.set(block.curso_id, list)
    }
    const own = entries.filter(e => e.alumno_id === student)
    for (const c of courses.values()) {
        for (const s of skillsFor(c.id, student, quizzes.get(c.id) ?? [], own)) {
            if (!s.answered) continue
            const key = keyOf(s.name)
            const list = map.get(key) ?? []
            list.push({ course: c.id, title: c.titulo, skill: s.name, at: s.lastAnswer ? Date.parse(s.lastAnswer) : 0,
                hits: s.hits, answered: s.answered, reminder: reminder(reminderKey(student, c.id, s.name)) })
            map.set(key, list)
        }
    }
    return [...map].map(([key, rows]) => {
        rows.sort((a,b) => b.at - a.at || a.course.localeCompare(b.course))
        const history = events.filter(e => e.skill === key && rows.some(r => r.course === e.course))
        const latest = history.at(-1)
        const check = nextCheck(history)
        const local = rows.filter(r => r.reminder && r.reminder <= now).sort((a,b) => a.reminder! - b.reminder!)[0]
        const recent = rows[0]
        const missed = rows.filter(r => r.hits < r.answered)
        const practiced = latest && Date.parse(latest.at) >= recent.at
        const due = !!local || !!check && check <= now
        const target = local ?? (practiced && rows.find(r => r.course === latest.course) || recent)
        const priority = due ? 0 : practiced ? (latest.result === 'guided' ? 3 : 5) :
            recent.hits < recent.answered ? (missed.length >= 2 ? 1 : 2) : 4
        const reason = [
            'Ya toca volver a intentarlo. Prueba un caso sin consultar la solución.',
            'Hay respuestas por corregir en varios cursos. Compara dónde cambió el criterio.',
            'Hay respuestas por corregir. Revisa la pista y prueba otro caso.',
            'Anotaste que necesitaste ayuda. Explica el primer paso sin mirar el ejemplo.',
            'Prueba lo aprendido con un caso diferente y justifica tu decisión.',
            'Anotaste que pudiste hacerlo sin ayuda. Intenta explicárselo a otra persona.',
        ][priority]
        const params = new URLSearchParams({ repasar: target.course, competencia: target.skill })
        if (due) params.set('seguimiento', '1')
        return { key, name: target.skill, rows, history, priority, reason, check, due, target,
            link: '/app/calificaciones?' + params.toString() }
    }).sort((a,b) => a.priority - b.priority || (a.check ?? Infinity) - (b.check ?? Infinity)
        || a.target.at - b.target.at || a.name.localeCompare(b.name, 'es'))
}

// Send only an allowlisted teaching strategy. Never interpolate a label or learner data into the system prompt.
export function transferStrategy(student: string, current: string, assigned: Course[], blocks: Bloque[], entries: CuestionarioRespuesta[]) {
    if (!assigned.some(c => c.id === current && c.publicado)) return ''
    const tags = new Set(skillsFor(current, student, blocks, []).map(s => keyOf(s.name)))
    if (!tags.size) return ''
    const prior = learningPath(student, assigned.filter(c => c.id !== current), blocks, entries, [], Date.now(), () => null)
        .filter(s => tags.has(s.key))
    if (!prior.length) return ''
    return prior.some(s => s.rows[0].hits < s.rows[0].answered)
        ? 'Pide una predicción. Contrasta dos ejemplos y ofrece una pista antes de revelar la solución.'
        : 'Pide aplicar el criterio del bloque en un contexto nuevo y justificar qué cambia.'
}
