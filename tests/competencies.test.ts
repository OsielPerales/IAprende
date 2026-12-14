import { expect, it } from 'vitest'
import type { Bloque, CuestionarioRespuesta } from '../src/types'
import { groupSkills, level, skillsFor } from '../src/lib/competencies'

const q = { id: 'q1', competencia: 'Análisis de fuentes', pista: 'Verifica el origen', texto: 'Elige', tipo: 'opcion_multiple', correcta: 0, opciones: ['A', 'B'] }
const quiz: Bloque = { id: 'b', curso_id: 'c', tipo: 'cuestionario', orden: 1, created_at: '',
    contenido: { preguntas: [q, { ...q, id: 'q2', competencia: ' ANÁLISIS   de fuentes ' }] } }
const entry: CuestionarioRespuesta = { id: 'r', alumno_id: 'a', bloque_id: 'b', calificacion: 100,
    respuestas: { q1: 0, q2: 1 }, enviado_at: '2026-01-01' }

it('normalizes skill names and uses item outcomes even when the overall grade is 100', () => {
    const result = skillsFor('c', 'a', [quiz], [entry])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ total: 2, hits: 1, answered: 2 })
    expect(level(result[0])).toBe('Por reforzar')
    expect(result[0].review[0].hint).toBe('Verifica el origen')
})
it('separates courses, pupils and missing attempts', () => {
    expect(skillsFor('other', 'a', [quiz], [entry])).toEqual([])
    expect(level(skillsFor('c', 'other', [quiz], [entry])[0])).toBe('Sin evidencia')
})
it('one correct answer is partial evidence, including a one-item quiz', () => {
    const single = { ...quiz, contenido: { preguntas: [q] } }
    expect(level(skillsFor('c', 'a', [single], [entry])[0])).toBe('Evidencia parcial')
    expect(level(skillsFor('c', 'a', [quiz], [{ ...entry, respuestas: { q1: 0, q2: -1 } }])[0])).toBe('Evidencia parcial')
})
it('requires all items and uses the latest submission once', () => {
    const latest = { ...entry, enviado_at: '2026-02-01', respuestas: { q1: 0, q2: 0 } }
    expect(level(skillsFor('c', 'a', [quiz], [latest, entry])[0])).toBe('Objetivo alcanzado')
})
it('excludes untagged, malformed and open questions and ignores duplicate IDs', () => {
    const invalid = { ...quiz, contenido: { preguntas: [
        { ...q, competencia: '' }, { ...q, tipo: 'abierta' }, { ...q, correcta: 9 }, { ...q, opciones: null }, null,
    ] } }
    expect(skillsFor('c', 'a', [invalid], [entry])).toEqual([])
    const repeated = { ...quiz, contenido: { preguntas: [q, q] } }
    expect(skillsFor('c', 'a', [repeated], [entry])[0].total).toBe(1)
})
it('aggregates distinct members without including outside students', () => {
    const result = groupSkills('c', ['a', 'a', 'b', 'c'], [quiz], [
        entry, { ...entry, alumno_id: 'other' }, { ...entry, alumno_id: 'b', respuestas: { q1: 0, q2: 0 } },
    ])
    expect(result).toEqual([{ name: q.competencia, assessed: 2, support: 1, reached: 1 }])
})
