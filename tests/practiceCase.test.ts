import { afterEach, expect, it, vi } from 'vitest'
import { caseRequest, delayMs, parsePracticeCase, readDue, reminderKey, saveDue, workshopCase } from '../src/lib/practiceCase'

const send = vi.hoisted(() => vi.fn())
vi.mock('../src/lib/http', () => ({ authenticatedFetch: send }))
afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.resetModules()
    send.mockReset()
})

const skill = 'Verificación de resultados'
const sample = workshopCase(skill, false)!

it('offers distinct cases at follow-up for the two seed skills and an open route for other topics', () => {
    for (const name of [skill, 'Diseño de instrucciones']) {
        const pair = [false, true].map(stage => parsePracticeCase(JSON.stringify(workshopCase(name, stage))))
        expect(pair[0].situation).not.toBe(pair[1].situation)
    }
    expect(workshopCase('Otra actividad', false)).toBeUndefined()
})
it('rejects invalid keys, duplicate options, oversized, incomplete and HTML responses', () => {
    for (const bad of [null, 'x', { ...sample, correct: '1' }, { ...sample, correct: 3 },
        { ...sample, options: ['Sí', ' SÍ ', 'No'] }, { ...sample, options: ['Sí', 'No'] },
        { ...sample, situation: 'x'.repeat(501) }, { ...sample, reasoning: '<a>Ver</a>' },
        { ...sample, discussion: 'https://example.org' }, { ...sample, discussion: null }]) {
        expect(() => parsePracticeCase(JSON.stringify(bad))).toThrow()
    }
    expect(() => caseRequest('a'.repeat(81), false)).toThrow()
})
it('uses the authenticated proxy only with a skill and a stage and discards unknown fields', async () => {
    vi.stubEnv('VITE_AI_PROXY_URL', 'https://example.test')
    const { generatePracticeCase } = await import('../src/lib/ai')
    const signal = new AbortController().signal
    send.mockResolvedValue({ json: async () => ({ choices: [{ message: { content: JSON.stringify({ ...sample, extra: 'omit' }) } }] }) })
    expect(await generatePracticeCase(skill, true, signal)).toEqual(sample)
    const [url, request] = send.mock.calls[0]
    expect(url).toBe('https://example.test')
    expect(request.signal).toBe(signal)
    const { messages, response_format } = JSON.parse(request.body)
    expect(response_format.type).toBe('json_object')
    expect(messages).toHaveLength(2)
    expect(JSON.parse(messages[1].content)).toEqual({ competencia: skill, contexto: expect.stringContaining('Seguimiento') })
    send.mockResolvedValue({ json: async () => ({ choices: [] }) })
    await expect(generatePracticeCase(skill, false, signal)).rejects.toThrow()
})
it('never calls an AI provider in demo mode', async () => {
    vi.stubEnv('VITE_AI_PROXY_URL', 'demo')
    const { generatePracticeCase } = await import('../src/lib/ai')
    await expect(generatePracticeCase(skill, false, new AbortController().signal)).rejects.toThrow()
    expect(send).not.toHaveBeenCalled()
})
it('stores only the local due timestamp and isolates users, courses and skills', () => {
    const cache = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: cache.get.bind(cache), setItem: cache.set.bind(cache), removeItem: cache.delete.bind(cache) })
    const key = reminderKey('a', 'b', skill)
    const due = Date.now() + delayMs
    expect(delayMs).toBe(259200000)
    expect(saveDue(key, due)).toBe(true)
    expect([...cache.values()]).toEqual([String(due)])
    expect(readDue(key)).toBe(due)
    for (const other of [reminderKey('a', 'c', skill), reminderKey('x', 'b', skill), reminderKey('a', 'b', 'otro')])
        expect(readDue(other)).toBeNull()
    expect(saveDue(key, null)).toBe(true)
    expect(cache.size).toBe(0)
    cache.set(key, 'corrupt')
    expect(readDue(key)).toBeNull()
})
it('keeps practice available when local storage is disabled', () => {
    vi.stubGlobal('localStorage', null)
    expect(readDue('key')).toBeNull()
    expect(saveDue('key', 123)).toBe(false)
})
