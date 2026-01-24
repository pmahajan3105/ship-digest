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
    max_tokens: 4096,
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

  try {
    return parseDrafterResponse(content.text);
  } catch (error) {
    console.warn('[v2] Weekly draft JSON parse failed, attempting repair:', error);
    const repaired = await repairWeeklyDraftJson(anthropic, content.text);
    try {
      return parseDrafterResponse(repaired);
    } catch (repairError) {
      console.warn('[v2] Weekly draft JSON repair failed, attempting strict repair:', repairError);
      const strictRepaired = await repairWeeklyDraftJsonStrict(anthropic, content.text);
      return parseDrafterResponse(strictRepaired);
    }
  }
}

function buildDrafterPrompt(items: ShipItem[], context: ProductContext): string {
  const itemsText = items
    .map((item) => {
      const links = item.evidenceLinks.map((l) => `${l.label}: ${l.url}`).join(', ');
      return `- [${item.id}] ${item.titleCustomer} (${item.module})\n  What changed: ${item.whatChanged}\n  Why it matters: ${item.whyItMatters}\n  Who for: ${item.whoFor}\n  Talk track: ${item.talkTrack}\n  Availability: ${item.availability || 'unknown'}\n  Links: ${links}`;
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
  const rawJson = extractJsonBlock(text);
  if (!rawJson) {
    throw new Error('No JSON found in drafter response');
  }

  const parsed = parseJsonWithRepairs(rawJson) as WeeklyDraftBundle;
  return parsed;
}

async function repairWeeklyDraftJson(
  anthropic: ReturnType<typeof getAnthropic>,
  rawResponse: string
): Promise<string> {
  const repairPrompt = `Fix the following output into STRICT JSON that matches this schema:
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
}

Rules:
- Output JSON only (no markdown, no prose).
- Each key appears once per object (remove duplicates; keep the most complete value).
- Strings must be valid JSON strings (escape newlines).
- If a value is incomplete, use the most complete version you can find.
- If no valid draft exists, return {"internal":{"title":"","highlights":[],"improvements":[],"fixes":[],"notesForGtm":[]},"customer":{"title":"","highlights":[],"improvements":[],"fixes":[]}}.

RAW OUTPUT:
\`\`\`
${rawResponse}
\`\`\``;

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: repairPrompt,
      },
    ],
  });

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for weekly draft JSON repair');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for weekly draft JSON repair');
  }

  return content.text;
}

async function repairWeeklyDraftJsonStrict(
  anthropic: ReturnType<typeof getAnthropic>,
  rawResponse: string
): Promise<string> {
  const repairPrompt = `Convert the following into STRICT, minified JSON that matches this schema.
Return a SINGLE LINE JSON string with all newlines escaped as \\n.
Do not include any commentary or markdown.

Schema:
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
}

If the input is unusable, return:
{"internal":{"title":"","highlights":[],"improvements":[],"fixes":[],"notesForGtm":[]},"customer":{"title":"","highlights":[],"improvements":[],"fixes":[]}}

RAW OUTPUT:
\`\`\`
${rawResponse}
\`\`\``;

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: repairPrompt,
      },
    ],
  });

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for weekly draft strict repair');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for weekly draft strict repair');
  }

  return content.text;
}

function extractJsonBlock(text: string): string | null {
  const fencedMatch = text.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return text.slice(start, end + 1);
  }

  return null;
}

function parseJsonWithRepairs(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const withoutTrailingCommas = raw.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(withoutTrailingCommas);
    } catch (error) {
      const sanitized = sanitizeJsonStringNewlines(withoutTrailingCommas);
      const escaped = sanitizeJsonStringQuotes(sanitized);
      try {
        return JSON.parse(escaped);
      } catch {
        const preview = raw.length > 500 ? `${raw.slice(0, 500)}…` : raw;
        throw new Error(`Failed to parse weekly draft JSON. Preview: ${preview}`);
      }
    }
  }
}

function sanitizeJsonStringNewlines(raw: string): string {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];

    if (ch === '"' && !escaped) {
      inString = !inString;
      result += ch;
      continue;
    }

    if (inString && (ch === '\n' || ch === '\r')) {
      // Normalize any newline inside strings
      result += '\\n';
      continue;
    }

    if (ch === '\\' && !escaped) {
      escaped = true;
      result += ch;
      continue;
    }

    escaped = false;
    result += ch;
  }

  return result;
}

function sanitizeJsonStringQuotes(raw: string): string {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];

    if (ch === '"' && !escaped) {
      if (inString) {
        let j = i + 1;
        while (j < raw.length && /\s/.test(raw[j])) {
          j += 1;
        }
        const next = raw[j];
        if (next === ',' || next === '}' || next === ']' || next === ':') {
          inString = false;
          result += ch;
          continue;
        }
        result += '\\"';
        continue;
      } else {
        inString = true;
        result += ch;
        continue;
      }
    }

    if (ch === '\\' && inString && !escaped) {
      escaped = true;
      result += ch;
      continue;
    }

    escaped = false;
    result += ch;
  }

  return result;
}
