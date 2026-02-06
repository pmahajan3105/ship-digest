import Anthropic from '@anthropic-ai/sdk';

let anthropicInstance: Anthropic | null = null;
let currentApiKey: string | null = null;
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-4-5-20251001';

export function getAnthropic(apiKey: string): Anthropic {
  if (!anthropicInstance || currentApiKey !== apiKey) {
    anthropicInstance = new Anthropic({
      apiKey,
    });
    currentApiKey = apiKey;
  }
  return anthropicInstance;
}

export function getAnthropicModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
}

export function resetAnthropic(): void {
  anthropicInstance = null;
  currentApiKey = null;
}
