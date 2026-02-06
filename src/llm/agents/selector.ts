import type { ShipItem } from '../../types/index.js';
import { getAnthropic, getAnthropicModel } from '../client.js';
import { parseJsonObjectFromText, withRetry } from '../utils.js';

export interface SelectionResult {
  highlights: string[]; // Ship Item IDs
  improvements: string[];
  fixes: string[];
}

export async function selectWeeklyCandidates(
  apiKey: string,
  items: ShipItem[]
): Promise<SelectionResult> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildSelectionPrompt(items);

  const response = await withRetry(
    () => anthropic.messages.create({
      model: getAnthropicModel(),
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
    { label: 'selectWeeklyCandidates' }
  );

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for weekly selection');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for weekly selection');
  }

  return parseSelectionResponse(content.text);
}

function buildSelectionPrompt(items: ShipItem[]): string {
  const itemsList = items
    .map(
      (item) =>
        `- [${item.id}] ${item.titleCustomer} (Category: ${item.category}, Module: ${item.module})
  What: ${item.whatChanged}
  Why: ${item.whyItMatters}
  Confidence: ${item.confidence} | Status: ${item.status}`
    )
    .join('\n');

  return `You are the Editor of a weekly product release brief.
Your job is to select the most impactful items from this list for the weekly update.

## Candidates
${itemsList}

## Task
1. Select **EXACTLY 3 Highlights** (Highest user impact, major features, big announcements). If fewer than 3 good highlights exist, select fewer, but never more than 3.
2. Select **MAX 5 Improvements** (Nice-to-haves, polish, minor updates).
3. Select **MAX 5 Fixes** (Important bug fixes, reliability wins).

## Rules
- You MUST return IDs from the list.
- Do not invent items.
- If you don't have enough items for a section, return fewer (or none).
- Prioritize items with "Feature" category for Highlights.
- Prioritize items with High Confidence and READY status.
- Strict limit: Max 3 Highlights, Max 5 Improvements, Max 5 Fixes.
- For Highlights, prioritize customer-facing outcomes over internal infra.
- Avoid items that are purely backend/refactor/internal tooling unless they clearly change user experience.
- Prefer items with strong "Why it matters" and clear user benefit.
- If two items describe the same feature, pick the stronger one as a Highlight and put the other in Improvements or drop it.
- For Improvements, prioritize clear usability, speed, workflow efficiency, or quality-of-life gains.
- Prefer Improvements that change a user workflow or remove friction (not purely internal cleanup).

Return JSON only:
{
  "highlights": ["id1", "id2", "id3"],
  "improvements": ["id4", "id5"],
  "fixes": ["id6", "id7"]
}`;
}

function parseSelectionResponse(text: string): SelectionResult {
  try {
    const parsed = parseJsonObjectFromText<SelectionResult>(text, 'weekly selection');
    return {
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 3) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 5) : [],
      fixes: Array.isArray(parsed.fixes) ? parsed.fixes.slice(0, 5) : [],
    };
  } catch (error) {
    console.warn('[v2] Failed to parse weekly selection response, defaulting to empty selection:', error);
    return { highlights: [], improvements: [], fixes: [] };
  }
}
