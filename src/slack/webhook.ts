import type { Digest, InternalWeeklyBrief } from '../types/index.js';
import { buildSlackPayload, buildInternalBriefPayload } from './blocks.js';

interface SlackResponse {
  ok: boolean;
  ts?: string;
  error?: string;
}

export async function postToSlack(
  digest: Digest,
  webhookUrl: string
): Promise<SlackResponse> {
  // Validate webhook URL
  if (!webhookUrl || typeof webhookUrl !== 'string') {
    return { ok: false, error: 'Webhook URL is required' };
  }

  try {
    new URL(webhookUrl);
  } catch {
    return { ok: false, error: `Invalid webhook URL: ${webhookUrl}` };
  }

  const payload = buildSlackPayload(digest);

  let attempts = 0;
  const maxAttempts = 3;
  let lastError: Error | null = null;

  while (attempts < maxAttempts) {
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      // Slack webhooks return 'ok' as plain text on success
      const responseText = await response.text();

      if (response.ok && responseText === 'ok') {
        return { ok: true };
      }

      // Try to parse as JSON for error details
      try {
        const errorJson = JSON.parse(responseText);
        throw new Error(errorJson.error || `Slack API error: ${responseText}`);
      } catch {
        throw new Error(`Slack webhook failed: ${responseText}`);
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      attempts++;
      console.warn(`Slack webhook attempt ${attempts} failed:`, lastError.message);

      if (attempts < maxAttempts) {
        // Exponential backoff: 1s, 2s, 4s
        await sleep(Math.pow(2, attempts - 1) * 1000);
      }
    }
  }

  console.error(
    `Failed to post to Slack after ${maxAttempts} attempts:`,
    lastError?.message
  );
  return { ok: false, error: lastError?.message };
}

export async function postInternalBriefToSlack(
  internal: InternalWeeklyBrief,
  webhookUrl: string
): Promise<SlackResponse> {
  if (!webhookUrl || typeof webhookUrl !== 'string') {
    return { ok: false, error: 'Webhook URL is required' };
  }

  try {
    new URL(webhookUrl);
  } catch {
    return { ok: false, error: `Invalid webhook URL: ${webhookUrl}` };
  }

  const payload = buildInternalBriefPayload(internal);

  let attempts = 0;
  const maxAttempts = 3;
  let lastError: Error | null = null;

  while (attempts < maxAttempts) {
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const responseText = await response.text();

      if (response.ok && responseText === 'ok') {
        return { ok: true };
      }

      try {
        const errorJson = JSON.parse(responseText);
        throw new Error(errorJson.error || `Slack API error: ${responseText}`);
      } catch {
        throw new Error(`Slack webhook failed: ${responseText}`);
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      attempts++;
      console.warn(`Slack webhook attempt ${attempts} failed:`, lastError.message);

      if (attempts < maxAttempts) {
        await sleep(Math.pow(2, attempts - 1) * 1000);
      }
    }
  }

  console.error(
    `Failed to post to Slack after ${maxAttempts} attempts:`,
    lastError?.message
  );
  return { ok: false, error: lastError?.message };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
