import { expect, it } from 'vitest'
import { journalRequest, type Journal, type Reflection } from '../functions/src/learningPath'
import { learningPath, nextCheck, transferStrategy } from '../src/lib/learningPath'
import type { Bloque, CuestionarioRespuesta } from '../src/types'

const courses = ['a', 'b', 'c'].map(id => ({ id, titulo: 'Privado ' + id, publicado: true }))
const blocks: Bloque[] = courses.map((c,i) => ({
    id: c.id, curso_id: c.id, orden: 1, tipo: 'cuestionario', created_at: '',
    contenido: { preguntas: [{ id: 'q', texto: 'Prueba', tipo: 'opcion_multiple', correcta: 1, opciones: ['A','B'],
        competencia: [' Verificación de resultados ', 'VERIFICACIÓN   DE RESULTADOS', 'Costos'][i] }] },
}))
const answer = (id: string, date: string, index = 0): CuestionarioRespuesta => ({
    id, alumno_id: 'u', bloque_id: id, calificacion: null, enviado_at: date, respuestas: { q: index, note: 'secreto' },
})
const entries = [answer('a','2026-01-02'), answer('a','2026-01-01',1), answer('b','2026-02-01'), answer('c','2026-03-01')]
const at = '2026-04-02T12:00:00Z'
const now = Date.parse(at)
const day = 86400000
const entry: Reflection = { course: 'a', skill: 'verificación de resultados', result: 'independent', at }
it('merges normalized labels across active courses only and links to the latest matching skill', () => {
    const data = learningPath('u', [...courses, courses[1]], blocks, [...entries].reverse(), [], now)
    expect(data).toHaveLength(2)
    expect(data[0].rows.map(r => r.course)).toEqual(['b','a'])
    expect(data[0].priority).toBe(1)
    expect(new URL(data[0].link, 'https://example.org').searchParams.get('repasar')).toBe('b')
    expect(JSON.stringify(data)).not.toContain('secreto')
    expect(learningPath('v', courses, blocks, entries, [entry], now)).toEqual([])
    expect(learningPath('u', [{ ...courses[0], publicado: false }], blocks, entries, [entry], now)).toEqual([])
})
it('omits former assignments, malformed answers, self reports from retired courses and unanswered quizzes', () => {
    const data = learningPath('u', courses.slice(1), blocks, [entries[2], answer('c', at, 99)], [entry], now)
    expect(data).toHaveLength(1)
    expect(data[0].history).toEqual([])
    expect(data[0].priority).toBe(2)
})
it('puts a due reminder ahead of repeated errors and keeps practices distinct from grades', () => {
    const data = learningPath('u', courses, blocks, entries, [entry], now, k => k.includes('Costos') ? now : null)
    expect(data[0].link).toContain('seguimiento=1')
    expect(data[0].target.course).toBe('c')
    expect(data[1].rows[0].hits).toBe(0)
    expect(data[1].priority).toBe(5)
    expect(learningPath('u', courses, blocks, entries, [entry], now + 7*day)[0].due).toBe(true)
})
it('does not treat a newer correct answer as a repeated error or leak stale guidance', () => {
    const data = learningPath('u', courses, blocks, [...entries, answer('b','2026-05-01',1)], [entry], now + 40*day)
    expect(data.find(s => s.name.includes('VERIF'))?.rows[0].hits).toBe(1)
    expect(transferStrategy('u', 'a', courses, blocks, [...entries, answer('b','2026-05-01',1)])).toContain('contexto nuevo')
})
it('uses 3, 7 and 21 day checks, without rewarding immediate repetition', () => {
    const later = (n: number) => ({ ...entry, at: new Date(now + n*day).toISOString() })
    expect(nextCheck([])).toBeNull()
    expect(nextCheck([entry, later(1)])).toBe(now + 7*day)
    expect(nextCheck([entry, later(7)])).toBe(now + 28*day)
    expect(nextCheck([entry, later(7), { ...later(8), result: 'guided' }])).toBe(now + 11*day)
})
it('offers an allowlisted prompt only when a different assigned course has a matching skill', () => {
    const hint = transferStrategy('u','a',courses,blocks,entries)
    expect(hint).toContain('predicción')
    expect(hint).not.toMatch(/Privado|secreto|resultados|VERIF|Prueba/)
    expect(transferStrategy('u','a',[courses[0]],blocks,entries)).toBe('')
    expect(transferStrategy('u','c',courses,blocks,entries)).toBe('')
    expect(transferStrategy('u','a',courses.slice(1),blocks,entries)).toBe('')
})
function setup() {
    const docs: Record<string, any> = { 'grupos/g': {}, 'curso_grupos/a_g': { curso_id: 'a', grupo_id: 'g' },
        'cursos/a': { publicado: true }, 'bloques/a': blocks[0], 'grupo_alumnos/g_u': { grupo_id: 'g', alumno_id: 'u' } }
    const run = (op: Record<string,unknown>, uid='u') => journalRequest(op, { uid, role: 'alumno' }, {
        async read(k) { return docs[k] }, async list() { return [] }, write(k, row: Journal) { docs[k] = row },
    }, at)
    return { run, docs }
}
const add = { action: 'journalAdd', group: 'g', course: 'a', skill: 'VERIFICACIÓN DE RESULTADOS', block: 'a',
    result: 'independent', version: 0 }
it('validates scope, account, choice and ignores text and client time', async () => {
    const { run } = setup()
    await expect(run(add, 'outsider')).rejects.toMatchObject({ status: 403 })
    for (const patch of [{ student: 'u' }, { group: 'h' }, { skill: 'Otra' }, { block: 'b' }])
        await expect(run({ ...add, ...patch })).rejects.toMatchObject({ status: 403 })
    await expect(run({ ...add, result: 'pass' })).rejects.toMatchObject({ status: 400 })
    const saved = await run({ ...add, text: 'secreto', at: 'otro' })
    expect(saved).toEqual({ version: 1, events: [entry] })
})
it('bounds history, clears it after unenrollment and rejects replay', async () => {
    const { run, docs } = setup()
    for (let version=0; version<62; version++) await run({ ...add, version })
    expect((await run({ action: 'journalRead' })).events).toHaveLength(60)
    delete docs['grupo_alumnos/g_u']
    expect(await run({ action: 'journalClear', version: 62 })).toEqual({ version: 63, events: [] })
    await expect(run({ ...add, version: 62 })).rejects.toMatchObject({ status: 409 })
})
