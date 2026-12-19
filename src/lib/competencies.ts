import type { Bloque, CuestionarioRespuesta } from '../types'

export type Exercise = { key: string; text: string; options: string[]; correct: number; hint: string }
export type Skill = {
    name: string; total: number; answered: number; hits: number; review: Exercise[]; lastAnswer?: string
}
export function level(s: Skill) {
    if (!s.answered) return 'Sin evidencia'
    if (s.review.length) return 'Por reforzar'
    if (s.answered < s.total || s.answered < 2) return 'Evidencia parcial'
    return 'Objetivo alcanzado'
}

// One observation per tagged question. Course grades and visits cannot identify a specific skill.
export function skillsFor(course: string, student: string, blocks: Bloque[], entries: CuestionarioRespuesta[]) {
    const latest = new Map<string, CuestionarioRespuesta>()
    for (const entry of entries) {
        if (entry.alumno_id !== student) continue
        const prev = latest.get(entry.bloque_id)
        if (!prev || prev.enviado_at < entry.enviado_at) latest.set(entry.bloque_id, entry)
    }
    const skills = new Map<string, Skill>()
    for (const b of blocks) {
        if (b.curso_id !== course || b.tipo !== 'cuestionario') continue
        const questions = b.contenido.preguntas
        if (!Array.isArray(questions)) continue
        const answers = latest.get(b.id)?.respuestas
        const ids = new Set<string>()
        for (const q of questions) {
            if (q?.tipo !== 'opcion_multiple' || typeof q.competencia !== 'string' ||
                typeof q.id !== 'string' || !q.id || ids.has(q.id) || typeof q.texto !== 'string' || !q.texto.trim() ||
                !Array.isArray(q.opciones) || q.opciones.length < 2 ||
                !q.opciones.every((v: unknown) => typeof v === 'string' && v.trim()) ||
                !Number.isInteger(q.correcta) || q.correcta < 0 || q.correcta >= q.opciones.length) continue
            const name = q.competencia.trim().replace(/\s+/g, ' ')
            if (!name || name.length > 80) continue
            ids.add(q.id)
            const key = name.normalize('NFC').toLocaleLowerCase('es')
            const skill: Skill = skills.get(key) ?? { name, total: 0, answered: 0, hits: 0, review: [] }
            skills.set(key, skill)
            skill.total++
            const selected = answers?.[q.id]
            if (typeof selected !== 'number' || !Number.isInteger(selected) || selected < 0 || selected >= q.opciones.length) continue
            const sent = latest.get(b.id)?.enviado_at
            if (sent && Number.isFinite(Date.parse(sent)) && (!skill.lastAnswer || Date.parse(sent) > Date.parse(skill.lastAnswer)))
                skill.lastAnswer = sent
            skill.answered++
            if (selected === q.correcta) skill.hits++
            else skill.review.push({
                key: JSON.stringify([b.id, q.id]), text: q.texto, options: q.opciones, correct: q.correcta,
                hint: typeof q.pista === 'string' ? q.pista.trim().slice(0, 240) : '',
            })
        }
    }
    return [...skills.values()].sort((a,b) => b.review.length - a.review.length || a.name.localeCompare(b.name, 'es'))
}

export function groupSkills(course: string, roster: string[], blocks: Bloque[], entries: CuestionarioRespuesta[]) {
    const members = new Set(roster)
    const byStudent = new Map<string, CuestionarioRespuesta[]>()
    for (const r of entries) {
        if (!members.has(r.alumno_id)) continue
        const data = byStudent.get(r.alumno_id) ?? []
        data.push(r)
        byStudent.set(r.alumno_id, data)
    }
    const totals = new Map<string, { name: string; assessed: number; support: number; reached: number }>()
    for (const id of members) {
        for (const skill of skillsFor(course, id, blocks, byStudent.get(id) ?? [])) {
            const row = totals.get(skill.name) ?? { name: skill.name, assessed: 0, support: 0, reached: 0 }
            if (skill.answered) row.assessed++
            if (skill.review.length) row.support++
            if (level(skill) === 'Objetivo alcanzado') row.reached++
            totals.set(skill.name, row)
        }
    }
    return [...totals.values()].sort((a,b) => b.support - a.support)
}

export function skillBlock(course: string, blocks: Bloque[], name: string) {
    return blocks.find(b => b.curso_id === course && b.tipo === 'cuestionario' &&
        Array.isArray(b.contenido.preguntas) && b.contenido.preguntas.some(q =>
            q?.tipo === 'opcion_multiple' && typeof q.competencia === 'string' &&
            q.competencia.trim().replace(/\s+/g, ' ') === name))?.id
}
