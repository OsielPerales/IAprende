import { provider, selectModel, type AIRequest, type AIResult } from './provider.js'
import { sendGemini } from './geminiClient.js'
import { getAnthropic } from './anthropicClient.js'
import { recordUsage } from './usage.js'

const limits = {
  interview: 900, tutor: 4000, simulate: 1500, evaluate: 600, grade: 600, course: 8000,
  analytics: 400, gaps: 600, path: 400, translate: 2000, digest: 200,
} as const
export type Task = keyof typeof limits
function retryDelay(error: unknown) {
  const e = error as { status?: number; headers?: { get?: (key: string) => string | null } }
  if (![429, 503, 529].includes(e?.status ?? 0)) return null
  const after = e.headers?.get?.('retry-after')
  const wait = after == null ? 500 + Math.random() * 500 : Number(after) * 1000
  return Number.isFinite(wait) && wait >= 0 && wait <= 3000 ? wait : null
}

// Retry only a rejected provider request, never a Firestore write or the whole workflow.
export async function runAI(task: Task, request: AIRequest): Promise<AIResult> {
  const max = request.max_tokens ?? limits[task]
  if (!Number.isInteger(max) || max < 1 || max > limits[task]) throw Error('Límite de salida inválido')
  const selected = provider()
  const model = selectModel(selected, task === 'course' || task === 'grade')
  const timeout = task === 'course' ? 50000 : 22000
  const start = Date.now()
  let retries = 0
  let result: AIResult | undefined
  let failed = true
  try {
    const send = async (): Promise<AIResult> => {
      if (selected === 'gemini') return sendGemini(request, model, max, timeout)
      const { json, ...params } = request
      const message = await getAnthropic().messages.create({
        ...params, model, max_tokens: max, stream: false,
        ...(json ? { system: (params.system ?? '') + '\nDevuelve solo un objeto JSON válido, sin Markdown.' } : {}),
      }, { maxRetries: 0, timeout })
      return {
        content: message.content.filter(c => c.type === 'text' || c.type === 'tool_use'),
        ...(message.usage && { usage: message.usage }),
        ...(message.stop_reason && { stop_reason: message.stop_reason }),
      }
    }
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
    if (request.json) {
      const text = result.content.filter(p => p.type === 'text').map(p => p.text).join('\n')
      const parsed: unknown = JSON.parse(text)
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw Error('Objeto JSON inválido')
    }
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
