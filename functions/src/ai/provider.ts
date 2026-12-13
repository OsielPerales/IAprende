export function provider() {
  const choice = (process.env.AI_PROVIDER ?? 'gemini').trim().toLowerCase()
  if (choice === 'gemini' || choice === 'anthropic') return choice
  throw new Error('AI_PROVIDER debe ser gemini o anthropic')
}

export function providerSecret() {
  return provider() === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY'
}

export function selectModel(name: ReturnType<typeof provider>, advanced: boolean) {
  if (name === 'gemini') return advanced
    ? process.env.GEMINI_REASONING_MODEL || 'gemini-3.8-flash'
    : process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  return advanced
    ? process.env.ANTHROPIC_REASONING_MODEL || 'claude-sonnet-4-6'
    : process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001'
}

export interface AIRequest {
  messages: { role: 'user' | 'assistant'; content: string }[]
  system?: string
  max_tokens?: number
  json?: boolean
  tools?: [{ name: string; description: string; input_schema: { type: 'object'; properties: Record<string, unknown>; required: string[]; additionalProperties?: boolean } }]
  tool_choice?: { type: 'any' } | { type: 'tool'; name: string }
}

export interface AIResult {
  content: ({ type: 'text'; text: string } | { type: 'tool_use'; input: unknown })[]
  stop_reason?: string | null
  usage?: { input_tokens: number; output_tokens: number }
}
