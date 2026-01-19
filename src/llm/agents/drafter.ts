import type { ShipItem, ProductContext, WeeklyDraftBundle } from '../../types/index.js';
import { getAnthropic } from '../client.js';
import { formatGlossary } from '../../storage/context.js';

export async function compileWeeklyDraft(
  apiKey: string,
  items: ShipItem[],
  context: ProductContext
): Promise<WeeklyDraftBundle> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildDrafterPrompt(items, context);

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
  });

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for weekly draft');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for weekly draft');
  }

  return parseDrafterResponse(content.text);
}

function buildDrafterPrompt(items: ShipItem[], context: ProductContext): string {
  const itemsText = items
    .map((item) => {
      const links = item.evidenceLinks.map((l) => `${l.label}: ${l.url}`).join(', ');
      return `- [${item.id}] ${item.titleCustomer} (${item.module})
  What changed: ${item.whatChanged}
  Why it matters: ${item.whyItMatters}
  Who for: ${item.whoFor}
  Talk track: ${item.talkTrack}
  Availability: ${item.availability || 'unknown'}
  Links: ${links}`;
    })
    .join('\n');

  const internalTone = context.internalTone || context.tone;
  const customerTone = context.customerTone || context.tone;

  return `You are writing the Weekly Ship Brief.
You have been given a curated list of Ship Items that have already been selected and clustered.

## Product
${context.elevatorPitch}

## Audience
${context.icp}

## Glossary
${formatGlossary(context.glossary)}

## Internal Tone
DO: ${internalTone.do.join('; ')}
DON'T: ${internalTone.dont.join('; ')}

## Customer Tone
DO: ${customerTone.do.join('; ')}
DON'T: ${customerTone.dont.join('; ')}

## Example Output (Good Highlight)
Internal:
{
  "title": "Bulk Delete Contacts",
  "whatChanged": "Added checkboxes to select multiple rows and a global delete action.",
  "whyItMatters": "Saves reps hours of manual cleanup time.",
  "whoFor": "Sales Reps, Admins",
  "talkTrack": "Clean up your contact lists in seconds with our new bulk delete action.",
  "links": ["PR #123"]
}

Customer:
{
  "title": "Bulk Delete Contacts",
  "detail": "You can now select multiple contacts and delete them all at once, making list cleanup much faster.",
  "links": ["..."]
}

## Selected Ship Items
${itemsText}

## Task
Draft two outputs:
1. **Internal Weekly Brief:** For Sales/CS/Execs. Includes "Talk Track", "Who it's for", and internal context.
2. **Customer Release Notes:** Public-facing. Polished, benefit-focused, no internal jargon.

**Structure:**
- **Highlights:** Detailed breakdown (What, Why, Who, Talk Track). **MAX 3 ITEMS**.
- **Improvements:** Bulleted list (Title + 1 sentence). **MAX 5 ITEMS**.
- **Fixes:** Bulleted list (Title + 1 sentence). **MAX 5 ITEMS**.

If the input list has more items than the limit, prioritize the most important ones and drop the rest.

## Rules
- Do NOT invent availability if it says "unknown".
- Use the provided links.
- Strictly follow the JSON schema.

Return JSON only:
{
  "internal": {
    "title": "Shipped This Week (Week of MMM DD)",
    "highlights": [
      {
        "title": "...",
        "whatChanged": "...",
        "whyItMatters": "...",
        "whoFor": "...",
        "talkTrack": "...",
        "links": ["..."]
      }
    ],
    "improvements": [
      { "title": "...", "detail": "...", "links": ["..."] }
    ],
    "fixes": [
      { "title": "...", "detail": "...", "links": ["..."] }
    ],
    "notesForGtm": ["..."]
  },
  "customer": {
    "title": "What's New This Week",
    "highlights": [
      { "title": "...", "detail": "...", "links": ["..."] }
    ],
    "improvements": [
      { "title": "...", "detail": "...", "links": ["..."] }
    ],
    "fixes": [
      { "title": "...", "detail": "...", "links": ["..."] }
    ]
  }
}`;
}

function parseDrafterResponse(text: string): WeeklyDraftBundle {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON found in drafter response');
  }

  const parsed = JSON.parse(jsonMatch[0]) as WeeklyDraftBundle;
  // Basic validation could go here
  return parsed;
}
