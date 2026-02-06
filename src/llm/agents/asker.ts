import type { WeeklyDraftBundle, ShipItem } from '../../types/index.js';
import { getAnthropic, getAnthropicModel } from '../client.js';
import { parseJsonObjectFromText, withRetry } from '../utils.js';

export interface PMQuestion {
  shipItemId: string;
  question: string;
}

export async function generatePMQuestions(
  apiKey: string,
  draft: WeeklyDraftBundle,
  items: ShipItem[]
): Promise<PMQuestion[]> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildAskerPrompt(draft, items);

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
    { label: 'generatePMQuestions' }
  );

  if (!response.content || response.content.length === 0) {
    return [];
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    return [];
  }

  return parseAskerResponse(content.text);
}

function buildAskerPrompt(draft: WeeklyDraftBundle, items: ShipItem[]): string {
  // Map highlights back to IDs to give context
  // This is a simplification; in a real robust system we'd track IDs through the draft.
  // For now, we provide the full item list and the draft text.

  const itemsContext = items
    .map((i) => {
      const missing = i.missingFields.filter((field) => field !== 'availability');
      return `- [${i.id}] ${i.titleCustomer} (Status: ${i.status}, Missing: ${missing.join(', ') || 'none'})`;
    })
    .join('\n');

  const draftHighlights = draft.internal.highlights.map((h, i) => {
    return `Highlight #${i + 1}: "${h.title}"\n  Content: ${JSON.stringify(h)}`;
  }).join('\n\n');

  return `You are the Editor of the Weekly Ship Brief.
You have generated a draft, but some critical information might be missing from the **Highlights**.

## The Draft Highlights
${draftHighlights}

## The Source Data
${itemsContext}

## Task
Identify CRITICAL missing information for the **Highlights only**.
- Do not ask about Improvements or Fixes.
- Do not ask about fields that are already "good enough".
- Focus on: Talk Track (how to sell it?) and "Why it matters".

If a Highlight corresponds to a Ship Item that has 'missingFields', you MUST ask about them.
Do NOT ask about availability or rollout timing.

## Example Output
{
  "questions": [
    { 
      "shipItemId": "uuid...", 
      "question": "For 'Bulk Delete', what is the best talk track for GTM?" 
    }
  ]
}

Return JSON:
{
  "questions": [
    { "shipItemId": "uuid...", "question": "Please clarify..." }
  ]
}

Rules:
- Be polite but direct.
- Max 1 question per item.
- If everything looks good, return empty array.
- If a Source Item matches a Highlight, use its ID.`;
}

function parseAskerResponse(text: string): PMQuestion[] {
  try {
    const parsed = parseJsonObjectFromText<{ questions: PMQuestion[] }>(text, 'PM questions');
    return Array.isArray(parsed.questions) ? parsed.questions : [];
  } catch (error) {
    console.warn('[v2] Failed to parse PM question response, defaulting to none:', error);
    return [];
  }
}
