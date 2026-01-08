import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';
import type { Digest, ProductContext, ReleaseItem } from '../types/index.js';
import { getAnthropic } from './client.js';
import { buildSystemPrompt, buildUserPrompt } from './prompts.js';

interface SummaryResponse {
  customerFacingChanges: string[];
  behaviorChanges: string[];
  talkingPoints: string[];
}

export async function generateDigest(
  apiKey: string,
  releases: ReleaseItem[],
  context: ProductContext
): Promise<Digest> {
  const anthropic = getAnthropic(apiKey);

  const systemPrompt = buildSystemPrompt(context);
  const userPrompt = buildUserPrompt(releases);

  let attempts = 0;
  const maxAttempts = 3;
  let lastError: Error | null = null;

  while (attempts < maxAttempts) {
    try {
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: userPrompt,
          },
        ],
      });

      const content = response.content[0];
      if (content.type !== 'text') {
        throw new Error('Unexpected response type from Claude');
      }

      const summary = parseSummaryResponse(content.text);

      return {
        id: uuidv4(),
        date: format(new Date(), 'yyyy-MM-dd'),
        customerFacingChanges: summary.customerFacingChanges,
        behaviorChanges: summary.behaviorChanges,
        talkingPoints: summary.talkingPoints,
        releases: releases.map((r) => ({
          repo: r.repo,
          tag: r.tagName,
          url: r.htmlUrl,
        })),
        generatedAt: new Date(),
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      attempts++;
      console.warn(`Claude API attempt ${attempts} failed:`, lastError.message);

      if (attempts < maxAttempts) {
        // Exponential backoff: 1s, 2s, 4s
        await sleep(Math.pow(2, attempts - 1) * 1000);
      }
    }
  }

  throw new Error(
    `Failed to generate digest after ${maxAttempts} attempts: ${lastError?.message}`
  );
}

function parseSummaryResponse(text: string): SummaryResponse {
  // Try to extract JSON from the response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON object found in Claude response');
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as SummaryResponse;

    // Validate required fields
    if (!Array.isArray(parsed.customerFacingChanges)) {
      parsed.customerFacingChanges = [];
    }
    if (!Array.isArray(parsed.behaviorChanges)) {
      parsed.behaviorChanges = [];
    }
    if (!Array.isArray(parsed.talkingPoints)) {
      parsed.talkingPoints = [];
    }

    return parsed;
  } catch (error) {
    throw new Error(`Failed to parse Claude response as JSON: ${error}`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
