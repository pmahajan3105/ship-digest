import { afterEach, describe, expect, it } from 'vitest';
import { extractIssueKeys } from '../src/linear/client.js';

describe('extractIssueKeys', () => {
  afterEach(() => {
    delete process.env.LINEAR_KEY_PREFIXES;
  });

  it('filters out generic hyphenated tokens like HTTP-200 and SHA-256', () => {
    const text = 'Fix IRW-123 and UIP-45 but ignore HTTP-200 SHA-256 CVE-2025';
    expect(extractIssueKeys(text)).toEqual(['IRW-123', 'UIP-45']);
  });

  it('respects LINEAR_KEY_PREFIXES override', () => {
    process.env.LINEAR_KEY_PREFIXES = 'ENG,OPS';
    const text = 'Includes ENG-88 OPS-9 IRW-123';
    expect(extractIssueKeys(text)).toEqual(['ENG-88', 'OPS-9']);
  });
});
