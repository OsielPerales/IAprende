import { grade } from './grade'
import type { Bloque, CuestionarioRespuesta } from '../types'

export function courseMemory(userId: string, courseId: string, blocks: Bloque[], entries: CuestionarioRespuesta[], seen: string[]) {
    const list = blocks.filter(b => b.curso_id === courseId).sort((a, b) => a.orden - b.orden)
    const visited = new Set(Array.isArray(seen) ? seen : [])
    const submitted = new Map<string, CuestionarioRespuesta>()
    for (const entry of entries) {
        if (entry.alumno_id !== userId) continue
        const previous = submitted.get(entry.bloque_id)
        if (!previous || previous.enviado_at < entry.enviado_at) submitted.set(entry.bloque_id, entry)
    }
    const completed = new Set<string>()
    const scores: number[] = []
    let pending = 0
    for (const b of list) {
        if (b.tipo !== 'cuestionario') {
            if (visited.has(b.id)) completed.add(b.id)
            continue
        }
        const entry = submitted.get(b.id)
        if (!entry) continue
        completed.add(b.id)
        const questions = b.contenido.preguntas
        const score = grade(Array.isArray(questions) ? questions : [], entry)
        if (score == null) pending++
        else scores.push(score)
    }
    const next = list.find(b => !completed.has(b.id))
    const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
    return { completed, total: list.length, scores, average, pending, next }
}

// Only numeric summaries and a teaching strategy. Never pass the source records to the tutor.
export function tutorSummary(memory: ReturnType<typeof courseMemory>) {
    const { average, completed, total, pending } = memory
    const strategy = average == null ? 'Pregunta primero qué entiende del tema.'
        : average < 70 ? 'Explica paso a paso con un ejemplo sencillo.'
        : average < 90 ? 'Propón un ejercicio breve de aplicación.'
        : 'Propón un reto de transferencia a otra situación.'
    return `Avance: ${completed.size} de ${total} bloques. Pendientes de revisión: ${pending}. ${strategy}`
}
