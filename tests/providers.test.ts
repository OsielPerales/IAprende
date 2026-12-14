import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { providerSecret } from '../functions/src/ai/provider.js'
import { runAI } from '../functions/src/ai/orchestrator.js'
import { evaluatePrompt } from '../functions/src/ai/promptSimulator.js'

const fake = vi.hoisted(() => ({ record: vi.fn(), create: vi.fn(), fetch: vi.fn() }))
vi.mock('../functions/src/ai/usage.js', () => ({ recordUsage: fake.record }))
vi.mock('../functions/src/ai/anthropicClient.js', () => ({ getAnthropic: () => ({ messages: { create: fake.create } }) }))
const request = { messages: [{ role: 'user' as const, content: 'Hola' }] }
const response = (text: string, finishReason = 'STOP') => Response.json({
  candidates: [{ finishReason, content: { role: 'model', parts: [{ thought: true, text: 'interno' }, { text }] } }],
  usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 6, thoughtsTokenCount: 3 },
})
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', fake.fetch)
  vi.stubEnv('AI_PROVIDER', undefined)
  vi.stubEnv('GEMINI_API_KEY', 'fake-test-key')
  vi.stubEnv('GEMINI_MODEL', undefined)
  vi.stubEnv('GEMINI_REASONING_MODEL', undefined)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
it('uses the Gemini SDK by default, translates roles and excludes internal parts', async () => {
  expect(providerSecret()).toBe('GEMINI_API_KEY')
  fake.fetch.mockResolvedValueOnce(response('Listo'))
  const out = await runAI('tutor', { system: 'Tutor', messages: [...request.messages, { role: 'assistant', content: 'Hola' }, ...request.messages] })
  expect(out.content).toEqual([{ type: 'text', text: 'Listo' }])
  const [url, init] = fake.fetch.mock.calls[0]
  expect(url).toContain('gemini-3.5-flash-lite:generateContent')
  expect(url).not.toContain('fake-test-key')
  expect(JSON.parse(init.body).contents.map((m: any) => m.role)).toEqual(['user', 'model', 'user'])
  expect(fake.record).toHaveBeenCalledWith('tutor', expect.objectContaining({ input: 9, output: 9 }))
  expect(fake.create).not.toHaveBeenCalled()
})
it('keeps the structured assessment contract through the real SDK serializer', async () => {
  const data = { score: 4, feedback: 'Bien' }
  fake.fetch.mockResolvedValueOnce(response(JSON.stringify(data)))
  expect(await evaluatePrompt('Ejercicio', '')).toEqual(data)
  const config = JSON.parse(fake.fetch.mock.calls[0][1].body).generationConfig
  expect(JSON.stringify(config)).toContain('feedback')
  expect(config.maxOutputTokens).toBe(600)
})
it('selects the advanced model for courses and grades', async () => {
  for (const task of ['course', 'grade'] as const) {
    fake.fetch.mockResolvedValueOnce(response('Listo'))
    await runAI(task, request)
    expect(fake.fetch.mock.calls.at(-1)?.[0]).toContain('gemini-3.8-flash:generateContent')
  }
})
it.each([['{}','STOP'], ['bad json','STOP'], ['{"score":4,"feedback":"bien"}','SAFETY'], ['{}','MAX_TOKENS']])('discards invalid or partial evaluations %s %s', async (text, status) => {
  fake.fetch.mockResolvedValueOnce(response(text, status))
  await expect(evaluatePrompt('Ejercicio', '')).rejects.toThrow()
  expect(fake.fetch).toHaveBeenCalledOnce()
  expect(fake.create).not.toHaveBeenCalled()
})
it('preserves JSON mode for the existing web proxy', async () => {
  fake.fetch.mockResolvedValueOnce(response('{"puntos":["uno"]}'))
  expect((await runAI('tutor', { ...request, json: true })).content[0]).toEqual({ type: 'text', text: '{"puntos":["uno"]}' })
})
it('switches to Anthropic only when explicitly configured', async () => {
  vi.stubEnv('AI_PROVIDER', 'anthropic')
  expect(providerSecret()).toBe('ANTHROPIC_API_KEY')
  fake.create.mockResolvedValue({ content: [{ type: 'text', text: 'Bien' }] })
  await runAI('tutor', request)
  expect(fake.create).toHaveBeenCalledOnce()
  expect(fake.fetch).not.toHaveBeenCalled()
})
it('rejects unknown providers and missing keys without sending a request', async () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  await expect(runAI('tutor', request)).rejects.toThrow('GEMINI_API_KEY')
  vi.stubEnv('AI_PROVIDER', 'unsupported')
  await expect(runAI('tutor', request)).rejects.toThrow('AI_PROVIDER')
  expect(fake.create).not.toHaveBeenCalled()
  expect(fake.fetch).not.toHaveBeenCalled()
})
it('honors Gemini retry-after without replaying the request on Anthropic', async () => {
  fake.fetch.mockResolvedValueOnce(Response.json({ error: { code: 429, message: 'retry later' } },
    { status: 429, headers: { 'retry-after': '60' } }))
  await expect(runAI('tutor', request)).rejects.toMatchObject({ status: 429 })
  expect(fake.fetch).toHaveBeenCalledOnce()
  expect(fake.create).not.toHaveBeenCalled()
})
it('retries a transient Gemini rejection once on the same provider', async () => {
  fake.fetch.mockResolvedValueOnce(Response.json({ error: { code: 503, message: 'busy' } },
    { status: 503, headers: { 'retry-after': '0' } })).mockResolvedValueOnce(response('Listo'))
  expect(fake.fetch).not.toHaveBeenCalled()
  expect((await runAI('tutor', request)).content[0]).toEqual({ type: 'text', text: 'Listo' })
  expect(fake.fetch).toHaveBeenCalledTimes(2)
  expect(fake.create).not.toHaveBeenCalled()
})

import { generateIllustration } from '../functions/src/ai/image.js'
it('requests one Gemini illustration, skips thoughts and records usage', async () => {
  vi.stubEnv('GEMINI_IMAGE_MODEL', 'image-test')
  fake.record.mockResolvedValue(undefined)
  fake.fetch.mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [
    { thought: true, inlineData: { mimeType: 'image/png', data: 'AAAA' } },
    { inlineData: { mimeType: 'image/png', data: 'YWJj' } },
  ] } }], usageMetadata: { candidatesTokenCount: 10 } }))
  expect(await generateIllustration('Escena')).toEqual({ url: 'data:image/png;base64,YWJj' })
  expect(fake.fetch.mock.calls[0][0]).toContain('image-test:generateContent')
  expect(fake.record).toHaveBeenCalledWith('image', expect.objectContaining({ output: 10, failures: 0 }))
})
it('rejects blocked images and never sends Anthropic requests to Gemini', async () => {
  fake.record.mockResolvedValue(undefined)
  fake.fetch.mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'SAFETY' }] }))
  await expect(generateIllustration('Escena')).rejects.toThrow('Imagen')
  vi.stubEnv('AI_PROVIDER', 'anthropic')
  await expect(generateIllustration('Escena')).rejects.toThrow()
  expect(fake.fetch).toHaveBeenCalledTimes(1)
})

import { interview } from '../functions/src/ai/interview'
it('keeps interview responses structured across providers', async () => {
  const answers = { causa: '¿Dónde se repite?', alternativa: '¿Hay excepciones?', evidencia: 'Validar tres órdenes' }
  fake.fetch.mockResolvedValueOnce(response(JSON.stringify({ ...answers, extra: 'drop' })))
  expect(await interview('Capturas por duplicado')).toEqual(answers)
  vi.stubEnv('AI_PROVIDER','anthropic')
  fake.create.mockResolvedValue({ content: [{ type: 'tool_use', input: answers }] })
  expect(await interview('Capturas por duplicado')).toEqual(answers)
  expect(fake.fetch).toHaveBeenCalledOnce()
})
it('rejects incomplete or oversized interview output', async () => {
  fake.fetch.mockResolvedValueOnce(response(JSON.stringify({ causa: 'texto', alternativa: 'texto', evidencia: 'a'.repeat(241) })))
  await expect(interview('Trabajo repetido')).rejects.toThrow('Entrevista')
})
