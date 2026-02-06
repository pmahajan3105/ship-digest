import { describe, expect, it } from 'vitest';
import { extractJsonBlock, parseJsonObjectFromText, parseJsonWithRepairs } from '../src/llm/utils.js';

describe('extractJsonBlock', () => {
  it('extracts fenced json blocks', () => {
    const text = '```json\n{"a":1}\n```';
    expect(extractJsonBlock(text)).toBe('{"a":1}');
  });

  it('extracts first object when not fenced', () => {
    const text = 'prefix {"a":1} suffix';
    expect(extractJsonBlock(text)).toBe('{"a":1}');
  });
});

describe('parseJsonWithRepairs', () => {
  it('repairs trailing commas', () => {
    const parsed = parseJsonWithRepairs('{"a": 1,}', 'test') as { a: number };
    expect(parsed.a).toBe(1);
  });

  it('repairs literal newlines inside json strings', () => {
    const raw = '{"message":"line1\nline2"}';
    const parsed = parseJsonWithRepairs(raw, 'test') as { message: string };
    expect(parsed.message).toBe('line1\nline2');
  });
});

describe('parseJsonObjectFromText', () => {
  it('parses object from mixed model text', () => {
    const parsed = parseJsonObjectFromText<{ ok: boolean }>('Result:\n{"ok": true}', 'sample');
    expect(parsed.ok).toBe(true);
  });
});
