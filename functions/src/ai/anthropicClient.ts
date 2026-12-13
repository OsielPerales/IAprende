import Anthropic from '@anthropic-ai/sdk';

let anthropic: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw Error('Falta ANTHROPIC_API_KEY en el servidor')
  if (!anthropic) {
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return anthropic;
}
