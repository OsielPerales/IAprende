import { GoogleGenAI } from '@google/genai'
import { recordUsage } from './usage.js'
import { provider } from './provider.js'

export async function generateIllustration(prompt: string) {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (provider() !== 'gemini' || !apiKey) throw Error('Generación visual no disponible')
  const start = Date.now()
  const counts = { requests: 1, retries: 0, failures: 1, input: 0, output: 0, elapsedMs: 0 }
  try {
    const client = new GoogleGenAI({ apiKey, vertexai: false })
    const response = await client.models.generateContent({
      model: process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image',
      contents: 'Ilustración didáctica horizontal, clara, sin texto ni logotipos. Escena: ' + prompt,
      config: {
        responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9', imageSize: '1K' },
        httpOptions: { timeout: 50000, retryOptions: { attempts: 1 } },
      },
    })
    counts.input = response.usageMetadata?.promptTokenCount ?? 0
    counts.output = (response.usageMetadata?.candidatesTokenCount ?? 0) + (response.usageMetadata?.thoughtsTokenCount ?? 0)
    const first = response.candidates?.[0]
    const image = first?.content?.parts?.find(p => !p.thought && p.inlineData?.data)?.inlineData
    if (response.promptFeedback?.blockReason || first?.finishReason !== 'STOP' || !image?.data ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(image.mimeType ?? '') ||
        image.data.length > 6000000 || /[^A-Za-z0-9+/=]/.test(image.data)) throw Error('Imagen no disponible')
    counts.failures = 0
    return { url: `data:${image.mimeType};base64,${image.data}` }
  } finally {
    counts.elapsedMs = Date.now() - start
    await recordUsage('image', counts).catch(() => console.warn('Métrica de imagen no disponible'))
  }
}
