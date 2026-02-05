import type { ProductContext, ReleaseItem, ShipItemDraft } from '../../types/index.js';
import { getAnthropic } from '../client.js';

interface ShipItemExtractionResponse {
  shipItems: ShipItemDraft[];
}

export async function extractShipItems(
  apiKey: string,
  releases: ReleaseItem[],
  context: ProductContext
): Promise<ShipItemDraft[]> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildShipItemExtractionPrompt(releases, context);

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
    throw new Error('Claude returned empty response for Ship Item extraction');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for Ship Item extraction');
  }

  try {
    return parseShipItemResponse(content.text);
  } catch (error) {
    console.warn('[v2] Ship Item JSON parse failed, attempting repair:', error);
    const repaired = await repairShipItemJson(anthropic, content.text);
    return parseShipItemResponse(repaired);
  }
}

function buildShipItemExtractionPrompt(
  releases: ReleaseItem[],
  context: ProductContext
): string {
  const releaseDetails = releases
    .map((r) => {
      const prDetails = (r.pullRequests || [])
        .map((pr) => {
          const bodyPreview = pr.body
            ? `\n  Description: ${pr.body.substring(0, 400).replace(/\n/g, ' ')}${pr.body.length > 400 ? '...' : ''}`
            : '';
          const labels = pr.labels.length > 0 ? pr.labels.join(', ') : 'none';
          return `- PR #${pr.number}: ${pr.title}\n  Author: @${pr.author} | Labels: [${labels}]${bodyPreview}`;
        })
        .join('\n');

      const linearDetails = (r.linearIssues || [])
        .map((issue) => {
          const project = issue.project ? `\n  Project: ${issue.project.name}` : '';
          const parent = issue.parent ? `\n  Parent: ${issue.parent.identifier} ${issue.parent.title}` : '';
          const desc = issue.description ? `\n  Description: ${issue.description.substring(0, 400)}...` : '';
          return `- [${issue.identifier}] ${issue.title}${project}${parent}${desc}`;
        })
        .join('\n');

      return `
### ${r.repo} ${r.tagName}
**Published:** ${r.publishedAt.toISOString()}
**URL:** ${r.htmlUrl}
**Release Notes:**
${r.body || '_No release notes provided_'}

**Merged PRs:**
${prDetails || '_None_'}

**Linked Linear Issues:**
${linearDetails || '_None_'}
`;
    })
    .join('\n---\n');

  const neverSay = (context.neverSay || []).map((t) => `- ${t}`).join('\n');
  const internalTone = context.internalTone || context.tone;
  const customerTone = context.customerTone || context.tone;

  return `You are extracting Ship Items from merged PRs. This is the first step in a "Silent Daily" extraction pipeline. Your ONLY job is to identify valid Ship Items. Do not judge importance yet.

## Product
${context.elevatorPitch}

## Audience
${context.icp}

## Modules (Product Lines)
${context.modules.map((m) => `- ${m.name} (keywords: ${m.keywords.join(', ')})`).join('\n')}

## Never say
${neverSay || '(none)'}

## Ship Item rubric
- A Ship Item is one user-facing intent (not one PR).
- Categories: Feature (new capability), Improvement (existing better), Fix (bug/reliability).
- Required fields: title, category, module, what changed, why it matters, who it's for, talk track, evidence links.
- If any required fields are missing or unclear, include them in missingFields.
- Do NOT invent rollout or availability. If unknown, leave availability empty.
- Prefer ask-PM over guessing.
- Use customer-facing language in the title (avoid internal code names).
- Do not create Ship Items for purely internal infra unless it clearly changes the customer experience.
-
## Fix vs Improvement decision rules
- Use **Fix** when the PR description/title mentions bugs, regressions, failures, crashes, errors, incorrect behavior, or reliability issues.
- Use **Fix** for reliability work even if it is not labeled as a bug.
- Use **Improvement** for speed/UX/polish changes that are not repairing incorrect behavior.
- If unsure between Fix and Improvement, choose **Fix** when user-impact is about correctness or reliability.
- UI bug fixes (layout overlap, broken buttons, incorrect values, missing data) are **Fix**, not Improvement.
- Data correctness issues (wrong counts, missing records, inaccurate metrics) are **Fix**.

## Feature vs Improvement decision rules
- Use **Feature** when it unlocks a new workflow/capability, new surface area, or new user-facing option.
- Use **Improvement** when it enhances or refines an existing workflow without adding a new capability.
- If the title says "add", "introduce", "launch", "new", or "now supports", it is usually a **Feature**.
- If the title says "improve", "enhance", "optimize", "polish", "simplify", it is usually an **Improvement**.

Examples:
- "Fixes crash when exporting CSV" -> Fix
- "Resolve 500 error on login" -> Fix
- "Reduce dashboard load time" -> Improvement
- "Add workspace roles & permissions" -> Feature
- "Toolbar blocks table content in Tasks view" -> Fix
- "Completed count not including RESPONDED" -> Fix

## Few-shot Examples
[
  {
    "titleCustomer": "Bulk delete contacts",
    "category": "Feature",
    "module": "CRM",
    "whatChanged": "Added checkboxes to the contact table to select multiple rows and a 'Delete' action.",
    "whyItMatters": "Saves sales reps time when cleaning up imported lists; previously they had to delete 1-by-1.",
    "whoFor": "Sales Reps, Admins",
    "talkTrack": "Clean up your contact lists in seconds with our new bulk delete action.",
    "availability": "GA",
    "evidenceLinks": [{ "type": "pr", "label": "PR #123", "url": "..." }],
    "confidence": 0.95,
    "missingFields": []
  },
  {
    "titleCustomer": "Fix Tasks table toolbar overlap",
    "category": "Fix",
    "module": "Home",
    "whatChanged": "Added toolbar-safe padding to Tasks and Accounts tables so headers don't cover rows.",
    "whyItMatters": "Users can now view and interact with table content without UI elements blocking it.",
    "whoFor": "All users",
    "talkTrack": "We fixed a UI overlap issue so tables remain fully visible and usable.",
    "availability": "",
    "evidenceLinks": [{ "type": "pr", "label": "PR #456", "url": "..." }],
    "confidence": 0.8,
    "missingFields": []
  },
  {
    "titleCustomer": "Faster dashboard loading",
    "category": "Improvement",
    "module": "Reporting",
    "whatChanged": "Optimized the SQL query for the main sales dashboard.",
    "whyItMatters": "Reduces load time from 5s to 1s for large accounts.",
    "whoFor": "All users",
    "talkTrack": "Your sales dashboard now loads instantly, even with thousands of records.",
    "availability": "",
    "evidenceLinks": [{ "type": "linear", "label": "LIN-456", "url": "..." }],
    "confidence": 0.8,
    "missingFields": []
  },
  {
    "titleCustomer": "Fix email bounce tracking",
    "category": "Fix",
    "module": "Mailbox",
    "whatChanged": "Resolved an issue where bounced emails were marked as delivered.",
    "whyItMatters": "Improves email reporting accuracy so teams don't chase false positives.",
    "whoFor": "Sales teams",
    "talkTrack": "Bounce tracking is now accurate, so your email performance reports reflect reality.",
    "availability": "",
    "evidenceLinks": [{ "type": "pr", "label": "PR #789", "url": "..." }],
    "confidence": 0.85,
    "missingFields": []
  }
]

## Output formatting (MUST follow exactly)
- Respond with JSON only. No prose, no markdown, no extra keys.
- Every field must appear exactly once per item (no duplicates).
- Use empty strings for unknown fields (except missingFields).
- Strings must be single-line JSON strings (escape newlines as \\n).
- Do not include trailing commas.
- If you cannot comply, return: {"shipItems":[]}

## Input releases
${releaseDetails}

Return JSON only:
{
  "shipItems": [
    {
      "titleCustomer": "...",
      "category": "Feature|Improvement|Fix",
      "module": "...",
      "whatChanged": "...",
      "whyItMatters": "...",
      "whoFor": "...",
      "talkTrack": "...",
      "availability": "",
      "evidenceLinks": [{ "type": "pr|linear|doc|other", "label": "...", "url": "..." }],
      "confidence": 0.0,
      "missingFields": ["whyItMatters", "whoFor"]
    }
  ]
}`;
}

function parseShipItemResponse(text: string): ShipItemDraft[] {
  const rawJson = extractJsonBlock(text);
  if (!rawJson) {
    throw new Error('No JSON found in Ship Item extraction response');
  }

  try {
    const parsed = parseJsonWithRepairs(rawJson) as ShipItemExtractionResponse;
    if (!parsed.shipItems || !Array.isArray(parsed.shipItems)) {
      return [];
    }
    return normalizeShipItemDrafts(parsed.shipItems);
  } catch (error) {
    const salvaged = salvageShipItems(rawJson);
    if (salvaged.length > 0) {
      console.warn('[v2] Falling back to salvaged Ship Items from loose JSON.');
      return normalizeShipItemDrafts(salvaged);
    }
    throw error;
  }
}

async function repairShipItemJson(
  anthropic: ReturnType<typeof getAnthropic>,
  rawResponse: string
): Promise<string> {
  const repairPrompt = `Fix the following output into STRICT JSON that matches this schema:
{
  "shipItems": [
    {
      "titleCustomer": "...",
      "category": "Feature|Improvement|Fix",
      "module": "...",
      "whatChanged": "...",
      "whyItMatters": "...",
      "whoFor": "...",
      "talkTrack": "...",
      "availability": "",
      "evidenceLinks": [{ "type": "pr|linear|doc|other", "label": "...", "url": "..." }],
      "confidence": 0.0,
      "missingFields": ["whyItMatters", "whoFor"]
    }
  ]
}

Rules:
- Output JSON only (no markdown, no prose).
- Each key appears once per object (remove duplicates; keep the most complete value).
- Strings must be valid JSON strings (escape newlines).
- If a value is incomplete, use the most complete version you can find.
- If no valid Ship Items exist, return {"shipItems":[]}.

RAW OUTPUT:
\`\`\`
${rawResponse}
\`\`\``;

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: repairPrompt,
      },
    ],
  });

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for Ship Item JSON repair');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for Ship Item JSON repair');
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
      const preview = raw.length > 500 ? `${raw.slice(0, 500)}…` : raw;
      throw new Error(`Failed to parse Ship Item JSON. Preview: ${preview}`);
    }
  }
}

function normalizeShipItemDrafts(items: ShipItemDraft[]): ShipItemDraft[] {
  return items.map((item) => {
    const confidence = typeof item.confidence === 'number'
      ? Math.min(1, Math.max(0, item.confidence))
      : 0.5;

    const missingFields = Array.isArray(item.missingFields) ? item.missingFields : [];
    const category = inferFixCategory(item);

    return {
      ...item,
      category,
      confidence,
      missingFields,
      evidenceLinks: item.evidenceLinks || [],
    };
  });
}

function inferFixCategory(item: ShipItemDraft): ShipItemDraft['category'] {
  if (item.category === 'Fix') return item.category;
  const text = `${item.titleCustomer || ''} ${item.whatChanged || ''} ${item.whyItMatters || ''}`.toLowerCase();
  const fixSignals = [
    'fix',
    'fixed',
    'bug',
    'regression',
    'crash',
    'error',
    'failure',
    'incorrect',
    'broken',
    'doesn\'t',
    'does not',
    'not working',
    'missing',
    'null',
    'timeout',
    'overlap',
    'z-index',
    'toolbar',
  ];
  const hasFixSignal = fixSignals.some((signal) => text.includes(signal));
  return hasFixSignal ? 'Fix' : item.category;
}

function salvageShipItems(raw: string): ShipItemDraft[] {
  const lines = raw.split('\n');
  const items: ShipItemDraft[] = [];
  let current: ShipItemDraft = {};

  const pushIfValid = () => {
    if (Object.keys(current).length > 0) {
      items.push(current);
      current = {};
    }
  };

  for (const line of lines) {
    const textMatch = line.match(/"([a-zA-Z]+)"\s*:\s*"([^"]*)"/);
    if (textMatch) {
      const key = textMatch[1];
      const value = textMatch[2];
      if (key === 'titleCustomer' && Object.keys(current).length > 0) {
        pushIfValid();
      }
      (current as Record<string, string>)[key] = value;
      continue;
    }

    const numMatch = line.match(/"confidence"\s*:\s*([0-9.]+)/);
    if (numMatch) {
      current.confidence = Number(numMatch[1]);
      continue;
    }
  }

  pushIfValid();
  return items;
}
