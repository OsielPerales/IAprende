import type { Message, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/messages'
import { getAnthropic } from './anthropicClient.js'
import { recordUsage } from './usage.js'

const limits = {
  tutor: 4000, simulate: 1500, evaluate: 600, grade: 600, course: 3000,
  analytics: 400, gaps: 600, path: 400, translate: 2000, digest: 200,
} as const
export type Task = keyof typeof limits
type Request = Omit<MessageCreateParamsNonStreaming, 'model' | 'max_tokens' | 'stream'> & { max_tokens?: number }

export function modelFor(task: Task) {
  if (task === 'course' || task === 'grade') return process.env.ANTHROPIC_REASONING_MODEL || 'claude-sonnet-4-6'
  return process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001'
}

function retryDelay(error: unknown) {
  const e = error as { status?: number; headers?: { get?: (key: string) => string | null } }
  if (![429, 503, 529].includes(e?.status ?? 0)) return null
  const after = e.headers?.get?.('retry-after')
  const wait = after == null ? 500 + Math.random() * 500 : Number(after) * 1000
  return Number.isFinite(wait) && wait >= 0 && wait <= 3000 ? wait : null
}

// Retry only a rejected provider request, never a Firestore write or the whole workflow.
export async function runAI(task: Task, request: Request): Promise<Message> {
  const max = request.max_tokens ?? limits[task]
  if (!Number.isInteger(max) || max < 1 || max > limits[task]) throw Error('Límite de salida inválido')
  const model = modelFor(task)
  const params = { ...request, model, max_tokens: max, stream: false as const }
  const start = Date.now()
  let retries = 0
  let result: Message | undefined
  let failed = true
  try {
    const send = () => getAnthropic().messages.create(params, { maxRetries: 0, timeout: task === 'course' ? 50000 : 22000 })
    try {
      result = await send()
    } catch (error) {
      const delay = retryDelay(error)
      if (delay === null) throw error
      await new Promise(resolve => setTimeout(resolve, delay))
      retries++
      result = await send()
    }
    if (result.stop_reason === 'max_tokens' || !result.content?.length) throw Error('Respuesta incompleta del proveedor')
    failed = false
    return result
  } finally {
    try {
      await recordUsage(task, {
        requests: 1, retries, failures: Number(failed), elapsedMs: Date.now() - start,
        input: result?.usage?.input_tokens ?? 0, output: result?.usage?.output_tokens ?? 0,
      })
    } catch {
      console.warn('[ia] Métricas no disponibles', task)
    }
  }
}
