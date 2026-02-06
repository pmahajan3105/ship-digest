import type { ShipItem, ProductContext } from '../../types/index.js';
import { getAnthropic, getAnthropicModel } from '../client.js';
import { parseJsonObjectFromText, withRetry } from '../utils.js';

export interface ClusterResult {
  mappedItems: Array<{
    originalId: string;
    newModule: string;
    newTitle?: string; // Optional rewrite if merged
    mergedIds?: string[]; // If multiple items were merged
  }>;
}

export async function clusterShipItems(
  apiKey: string,
  items: ShipItem[],
  context: ProductContext
): Promise<ClusterResult> {
  const anthropic = getAnthropic(apiKey);
  const prompt = buildClustererPrompt(items, context);

  const response = await withRetry(
    () => anthropic.messages.create({
      model: getAnthropicModel(),
      max_tokens: 2048,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
    { label: 'clusterShipItems' }
  );

  if (!response.content || response.content.length === 0) {
    throw new Error('Claude returned empty response for clustering');
  }
  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude for clustering');
  }

  return parseClustererResponse(content.text);
}

function buildClustererPrompt(items: ShipItem[], context: ProductContext): string {
  const itemsList = items
    .map(
      (item) => {
        const links = item.evidenceLinks.map(l => l.url).join(', ');
        return `- [${item.id}] ${item.titleCustomer} (Current Module: ${item.module})
  What: ${item.whatChanged}
  Links: ${links}`;
      }
    )
    .join('\n');

  const validModules = context.modules.map((m) => m.name).join(', ');

  return `You are organizing a weekly release brief.
Your job is to map these Ship Items into the correct Product Line and merge duplicates.

## Valid Product Lines (Modules)
${validModules}

## Ship Items
${itemsList}

## Task
1. **Map** every item to exactly one of the Valid Product Lines.
   - If an item doesn't fit perfectly, pick the closest one or "Other".
   - Do NOT invent new modules.
2. **Merge** items that describe the *same* underlying feature update.
   - Example: "Added Export button" and "Backend for Export" -> Merge into "Added Export feature".
   - If items share the same PR or Linear link, they are likely the same feature.
   - If merging, provide a new, unified title.

## Output JSON
{
  "mappedItems": [
    {
      "originalId": "id1",
      "newModule": "Reporting",
      "newTitle": "Optional rewritten title if needed"
    },
    {
      "originalId": "id2",
      "newModule": "Reporting",
      "mergedIds": ["id3", "id4"], // ID2 consumes ID3 and ID4
      "newTitle": "Unified Export Feature"
    }
  ]
}

Rules:
- Every original ID must appear exactly once (either as 'originalId' or inside 'mergedIds').
- 'newModule' MUST be one of the Valid Product Lines.`;
}

function parseClustererResponse(text: string): ClusterResult {
  try {
    const parsed = parseJsonObjectFromText<ClusterResult>(text, 'clustering');
    return {
      mappedItems: Array.isArray(parsed.mappedItems) ? parsed.mappedItems : [],
    };
  } catch (error) {
    console.warn('[v2] Failed to parse clustering response, defaulting to no mappings:', error);
    return { mappedItems: [] };
  }
}
