import type { CuestionarioRespuesta } from '../types'

type Question = { id: string; tipo: string; puntos?: number; correcta?: number }

export function grade(questions: Question[], entry?: Pick<CuestionarioRespuesta, 'calificacion' | 'respuestas'>): number | null {
    if (!entry) return null
    const manual = entry.calificacion
    if (manual != null) return Number.isFinite(manual) && manual >= 0 && manual <= 100 ? manual : null
    let earned = 0, total = 0
    for (const q of questions) {
        const points = q.puntos ?? 0
        if (q.tipo !== 'opcion_multiple' || !Number.isInteger(q.correcta)
            || !Number.isFinite(points) || points < 0) return null
        total += points
        if (entry.respuestas[q.id] === q.correcta) earned += points
    }
    return total > 0 ? Math.round(100 * earned / total) : null
}
