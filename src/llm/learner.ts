import type { ReleaseItem, Learnings, LearnedTerm, LearnedModule } from '../types/index.js';
import { getAnthropic } from './client.js';
import { buildExtractionPrompt } from './prompts.js';

export async function extractLearnings(
  apiKey: string,
  releases: ReleaseItem[],
  existingGlossary: Record<string, string>,
  existingModules: string[]
): Promise<Learnings> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildExtractionPrompt(releases, existingGlossary, existingModules);

  try {
    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    if (!response.content || response.content.length === 0) {
      console.warn('Claude returned empty response for learning extraction');
      return { newTerms: [], newModules: [] };
    }
    const content = response.content[0];
    if (content.type !== 'text') {
      console.warn('Unexpected response type from Claude for learning extraction');
      return { newTerms: [], newModules: [] };
    }

    return parseLearningsResponse(content.text);
  } catch (error) {
    console.warn('Failed to extract learnings:', error);
    return { newTerms: [], newModules: [] };
  }
}

function parseLearningsResponse(text: string): Learnings {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn('No JSON found in learning extraction response');
    return { newTerms: [], newModules: [] };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      newTerms?: Array<{ engTerm: string; gtmTerm: string }>;
      newModules?: Array<{ name: string; keywords: string[] }>;
    };

    const newTerms: LearnedTerm[] = (parsed.newTerms || [])
      .filter((t) => t.engTerm && t.gtmTerm)
      .map((t) => ({ engTerm: t.engTerm, gtmTerm: t.gtmTerm }));

    const newModules: LearnedModule[] = (parsed.newModules || [])
      .filter((m) => m.name && Array.isArray(m.keywords))
      .map((m) => ({ name: m.name, keywords: m.keywords }));

    return { newTerms, newModules };
  } catch (error) {
    console.warn('Failed to parse learnings JSON:', error);
    return { newTerms: [], newModules: [] };
  }
}
