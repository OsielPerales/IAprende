import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const fake = vi.hoisted(() => ({ create: vi.fn(), record: vi.fn() }))
vi.mock('../functions/src/ai/anthropicClient.js', () => ({ getAnthropic: () => ({ messages: { create: fake.create } }) }))
vi.mock('../functions/src/ai/usage.js', () => ({ recordUsage: fake.record }))
import { runAI } from '../functions/src/ai/orchestrator.js'

const request = { messages: [{ role: 'user' as const, content: 'texto privado' }] }
const response = { content: [{ type: 'text', text: 'respuesta privada' }], usage: { input_tokens: 30, output_tokens: 10 } }
const busy = { status: 529, headers: new Headers({ 'retry-after': '0' }) }
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('AI_PROVIDER', 'anthropic')
  vi.stubEnv('ANTHROPIC_MODEL', 'fast')
  vi.stubEnv('ANTHROPIC_REASONING_MODEL', 'reason')
  fake.create.mockResolvedValue(response)
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
it('selects models and caps by task and disables nested retries', async () => {
  await runAI('course', request)
  await runAI('digest', request)
  expect(fake.create.mock.calls[0][0]).toMatchObject({ model: 'reason', max_tokens: 3000 })
  expect(fake.create.mock.calls[1][0]).toMatchObject({ model: 'fast', max_tokens: 200 })
  expect(fake.create.mock.calls[1][1]).toMatchObject({ maxRetries: 0 })
  await expect(runAI('grade', { ...request, max_tokens: 601 })).rejects.toThrow()
  expect(fake.create).toHaveBeenCalledTimes(2)
})
it('records one aggregate without text after a temporary rejection', async () => {
  fake.create.mockRejectedValueOnce(busy)
  expect(await runAI('grade', request)).toEqual(response)
  expect(fake.create).toHaveBeenCalledTimes(2)
  expect(fake.record.mock.calls).toEqual([['grade', { input: 30, output: 10, requests: 1, failures: 0, retries: 1, elapsedMs: expect.any(Number) }]])
})
it('stops after a second rejection', async () => {
  fake.create.mockRejectedValue(busy)
  await expect(runAI('evaluate', request)).rejects.toEqual(busy)
  expect(fake.create).toHaveBeenCalledTimes(2)
  expect(fake.record).toHaveBeenCalledWith('evaluate', expect.objectContaining({ failures: 1, retries: 1 }))
})
it.each([{ status: 400 }, { status: 401 }, { status: 429, headers: new Headers({ 'retry-after': '60' }) }, new Error('timeout')])('does not replay permanent, ambiguous or delayed failures', async error => {
  fake.create.mockRejectedValueOnce(error)
  await expect(runAI('tutor', request)).rejects.toBe(error)
  expect(fake.create).toHaveBeenCalledOnce()
})
it('counts tokens even on truncation', async () => {
  fake.create.mockResolvedValueOnce({ ...response, stop_reason: 'max_tokens' })
  await expect(runAI('path', request)).rejects.toThrow('incompleta')
  expect(fake.record).toHaveBeenCalledWith('path', expect.objectContaining({ failures: 1, output: 10 }))
})
it('still returns a valid answer if recording fails', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  fake.record.mockRejectedValueOnce(Error('privado'))
  expect(await runAI('gaps', request)).toEqual(response)
  expect(warn).toHaveBeenCalledWith('[ia] Métricas no disponibles', 'gaps')
})
