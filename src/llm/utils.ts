export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  label?: string;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const label = options.label ?? 'operation';

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const retryable = isRetryableError(error);
      if (!retryable || attempt === maxAttempts) {
        throw error;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[llm] ${label} attempt ${attempt}/${maxAttempts} failed: ${message}. Retrying in ${delayMs}ms.`);
      await sleep(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`${label} failed after retries`);
}

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return true;
  const maybeStatus = (error as { status?: unknown }).status;
  const status = typeof maybeStatus === 'number' ? maybeStatus : undefined;
  if (status === undefined) return true;
  if (status === 408 || status === 409 || status === 429) return true;
  return status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseJsonObjectFromText<T>(text: string, contextLabel: string): T {
  const rawJson = extractJsonBlock(text);
  if (!rawJson) {
    throw new Error(`No JSON found in ${contextLabel} response`);
  }
  return parseJsonWithRepairs(rawJson, contextLabel) as T;
}

export function extractJsonBlock(text: string): string | null {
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

export function parseJsonWithRepairs(raw: string, contextLabel: string = 'LLM'): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const withoutTrailingCommas = raw.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(withoutTrailingCommas);
    } catch {
      const sanitized = sanitizeJsonStringNewlines(withoutTrailingCommas);
      const escaped = sanitizeJsonStringQuotes(sanitized);
      try {
        return JSON.parse(escaped);
      } catch {
        const preview = raw.length > 500 ? `${raw.slice(0, 500)}...` : raw;
        throw new Error(`Failed to parse ${contextLabel} JSON. Preview: ${preview}`);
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
      }

      inString = true;
      result += ch;
      continue;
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
