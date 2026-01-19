import type { ProductContext, ReleaseItem, Learnings } from '../../types/index.js';
import { getAnthropic } from '../client.js';
import { formatGlossary } from '../../storage/context.js';

export async function extractLearnings(
  apiKey: string,
  releases: ReleaseItem[],
  existingGlossary: Record<string, string>,
  existingModules: string[]
): Promise<Learnings> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildLearningPrompt(releases, existingGlossary, existingModules);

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
    return { newTerms: [], newModules: [] };
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    return { newTerms: [], newModules: [] };
  }

  try {
    return parseLearnings(content.text);
  } catch (error) {
    console.warn('Failed to parse learnings, skipping:', error);
    return { newTerms: [], newModules: [] };
  }
}

function buildLearningPrompt(
  releases: ReleaseItem[],
  existingGlossary: Record<string, string>,
  existingModules: string[]
): string {
  const releaseContent = releases
    .map((r) => {
      let content = `## ${r.repo} ${r.tagName}\n**Release Notes:**\n${r.body || '_No notes_'}`;

      if (r.pullRequests && r.pullRequests.length > 0) {
        const prText = r.pullRequests
          .map((pr) => {
            const bodyPreview = pr.body
              ? `: ${pr.body.substring(0, 150).replace(/\n/g, ' ')}${pr.body.length > 150 ? '...' : ''}`
              : '';
            return `- ${pr.title}${bodyPreview}`;
          })
          .join('\n');
        content += `\n\n**PRs Merged:**\n${prText}`;
      }

      if (r.linearIssues && r.linearIssues.length > 0) {
        const linearText = r.linearIssues
          .map((i) => {
            const descPreview = i.description
              ? `: ${i.description.substring(0, 150).replace(/\n/g, ' ')}${i.description.length > 150 ? '...' : ''}`
              : '';
            return `- [${i.identifier}] ${i.title}${descPreview}`;
          })
          .join('\n');
        content += `\n\n**Linear Issues:**\n${linearText}`;
      }

      return content;
    })
    .join('\n\n---\n\n');

  return `Analyze these releases (including PRs and Linear issues) and extract new glossary terms and modules.

EXISTING GLOSSARY:
${formatGlossary(existingGlossary)}

EXISTING MODULES:
${existingModules.join(', ')}

CONTENT TO ANALYZE:
${releaseContent}

Task:
1. Identify **new** technical terms or acronyms used in the text that are NOT in the existing glossary.
2. Identify **new** product modules or feature areas that are NOT in the existing modules list.

Return JSON:
{
  "newTerms": [
    { "engTerm": "...", "gtmTerm": "..." }
  ],
  "newModules": [
    { "name": "...", "keywords": ["..."] }
  ]
}

Rules:
- Only include terms/modules that are genuinely new and relevant.
- Skip generic terms (API, UI, fix).
- Respond ONLY with JSON.`;
}

function parseLearnings(text: string): Learnings {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON found in learnings response');
  }

  const parsed = JSON.parse(jsonMatch[0]) as Learnings;
  return {
    newTerms: Array.isArray(parsed.newTerms) ? parsed.newTerms : [],
    newModules: Array.isArray(parsed.newModules) ? parsed.newModules : [],
  };
}
