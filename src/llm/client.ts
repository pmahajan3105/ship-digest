import Anthropic from '@anthropic-ai/sdk';

let anthropicInstance: Anthropic | null = null;

export function getAnthropic(apiKey: string): Anthropic {
  if (!anthropicInstance) {
    anthropicInstance = new Anthropic({
      apiKey,
    });
  }
  return anthropicInstance;
}
