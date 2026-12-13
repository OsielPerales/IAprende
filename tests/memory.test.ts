import { afterEach, expect, it, vi } from 'vitest'
import { courseMemory, tutorSummary } from '../src/lib/learningMemory'
import type { Bloque, CuestionarioRespuesta } from '../src/types'
const send = vi.hoisted(() => vi.fn())
vi.mock('../src/lib/http', () => ({ authenticatedFetch: send }))
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); vi.resetModules() })

const blocks: Bloque[] = ['texto', 'cuestionario', 'texto', 'cuestionario'].map((tipo, n) => ({
    id: 'b' + n, curso_id: 'c', orden: n + 1, tipo: tipo as Bloque['tipo'], created_at: '',
    contenido: { preguntas: [{ id: 'p', tipo: n === 3 ? 'abierta' : 'opcion_multiple', puntos: 100, correcta: 0 }] },
}))
const answer = (bloque_id: string, calificacion: number | null = null): CuestionarioRespuesta => ({
    id: 'private', alumno_id: 'u', bloque_id, calificacion, respuestas: { p: 0, note: 'personal' },
    feedback_maestro: 'privado', enviado_at: '2026-12-01',
})
it('uses current blocks only and never counts a quiz without a submission', () => {
    const m = courseMemory('u', 'c', [...blocks].reverse(), [
        { ...answer('b1', 15), alumno_id: 'other' }, answer('deleted', 100),
    ], ['deleted', 'b0', 'b1', 'b0'])
    expect(m.completed.size).toBe(1)
    expect(m.next?.id).toBe('b1')
    expect(m.average).toBeNull()
    expect(courseMemory('u', 'other', blocks, [answer('b1')], ['b0']).total).toBe(0)
})
it('scores objective quizzes and reports open work as pending without lowering the average', () => {
    const m = courseMemory('u', 'c', blocks, [answer('b1'), answer('b3')], ['b0', 'b2'])
    expect(m.next).toBeUndefined()
    expect(m.average).toBe(100)
    expect(m.pending).toBe(1)
    expect(m.completed.size).toBe(4)
})
it('takes the latest submission only, including a zero grade', () => {
    const m = courseMemory('u', 'c', blocks, [
        { ...answer('b1', 0), enviado_at: '2026-12-02' }, answer('b1', 90), answer('b3', 60),
    ], [])
    expect(m.average).toBe(30)
    expect(m.pending).toBe(0)
    expect(tutorSummary(m)).toContain('paso a paso')
    expect(tutorSummary(m)).not.toMatch(/private|personal|privado|30|60/)
})
it('sends optional summary and only the last two exchanges, without chat metadata', async () => {
    vi.stubEnv('VITE_AI_PROXY_URL', 'https://example.test')
    const { askTutor } = await import('../src/lib/ai')
    send.mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) })
    await askTutor('Duda', 'Lección', 'Curso')
    const first = JSON.parse(send.mock.calls[0][1].body)
    expect(first.messages).toHaveLength(2)
    expect(first.messages[0].content).not.toContain('Avance:')
    const turns = Array.from({ length: 6 }, (_, i) => ({
        role: i % 2 === 0 ? 'user' as const : 'assistant' as const, content: 'turno' + i, timestamp: 'privado',
    }))
    await askTutor('Duda', 'Lección', 'Curso', 'Avance: 2 de 4', turns)
    const second = JSON.parse(send.mock.calls[1][1].body)
    expect(second.messages).toHaveLength(6)
    expect(second.messages[0].content).toContain('Avance: 2 de 4')
    expect(second.messages[1].content).toBe('turno2')
    expect(JSON.stringify(second)).not.toMatch(/privado|turno0|turno1/)
})
