import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import type { AIRequest, AIResult } from './provider.js'

export async function sendGemini(request: AIRequest, model: string, max: number, timeout: number): Promise<AIResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) throw Error('Falta GEMINI_API_KEY en el servidor')
  const client = new GoogleGenAI({ apiKey, vertexai: false })
  const schema = request.tools?.[0].input_schema
  let retryAfter: string | null = null
  const response = await client.models.generateContent({
    model,
    contents: request.messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }],
    })),
    config: {
      httpOptions: {
        timeout, retryOptions: { attempts: 1 },
        fetch: async (url, init) => {
          const res = await fetch(url, init)
          retryAfter = res.headers.get('retry-after')
          return res
        },
      },
      systemInstruction: request.system,
      maxOutputTokens: max,
      ...(model.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      ...(schema || request.json ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}),
    },
  }).catch((error: unknown) => {
    const status = (error as { status?: number })?.status
    const headers = new Headers()
    if (retryAfter) headers.set('retry-after', retryAfter)
    throw Object.assign(new Error('Gemini no completó la solicitud'), { status, headers })
  })
  const candidate = response.candidates?.[0]
  const usage = response.usageMetadata
  const result: AIResult = {
    content: [],
    usage: { input_tokens: usage?.promptTokenCount ?? 0,
      output_tokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0) },
  }
  if (response.promptFeedback?.blockReason || candidate?.finishReason !== 'STOP') return result
  const text = candidate.content?.parts?.filter(p => !p.thought).map(p => p.text ?? '').join('').trim()
  if (!text) return result
  if (schema) {
    let input: unknown
    try { input = JSON.parse(text) } catch { return result }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return result
    if (!schema.required.every(field => Object.hasOwn(input as object, field))) return result
    result.content.push({ type: 'tool_use', input })
  } else result.content.push({ type: 'text', text })
  return result
}
