import { describe, expect, it } from 'vitest';
import type { ShipItem } from '../src/types/index.js';
import { fillWeeklySelection, isCustomerFacingPr, scoreShipItem } from '../src/pipeline/helpers.js';

function buildItem(overrides: Partial<ShipItem>): ShipItem {
  return {
    id: overrides.id || 'item-1',
    createdAt: new Date('2026-02-01T00:00:00Z'),
    mergedAt: new Date('2026-02-01T00:00:00Z'),
    module: overrides.module || 'Home',
    category: overrides.category || 'Improvement',
    titleCustomer: overrides.titleCustomer || 'Title',
    whatChanged: overrides.whatChanged || 'Changed',
    whyItMatters: overrides.whyItMatters || 'Matters',
    whoFor: overrides.whoFor || 'Sales',
    talkTrack: overrides.talkTrack || 'Track',
    availability: overrides.availability,
    evidenceLinks: overrides.evidenceLinks || [],
    confidence: overrides.confidence ?? 0.5,
    missingFields: overrides.missingFields || [],
    status: overrides.status || 'READY',
    ownerPm: overrides.ownerPm,
    source: overrides.source || { repo: 'monaco', prNumbers: [1], linearKeys: [] },
  };
}

describe('isCustomerFacingPr', () => {
  it('does not false-positive match "changelog" as "log"', () => {
    expect(isCustomerFacingPr({ title: 'Add changelog feature', body: '' })).toBe(true);
  });

  it('does not false-positive match "release notes" as blocked release infra', () => {
    expect(isCustomerFacingPr({ title: 'Release notes viewer for customers', body: '' })).toBe(true);
  });

  it('blocks clear internal/infra style PR content', () => {
    expect(isCustomerFacingPr({ title: 'chore: tighten logging pipeline', body: 'datadog metrics update' })).toBe(false);
  });
});

describe('scoreShipItem', () => {
  it('scores feature with linear evidence higher than plain improvement', () => {
    const feature = buildItem({
      id: 'feature',
      category: 'Feature',
      confidence: 0.8,
      evidenceLinks: [{ type: 'linear', label: 'IRW-1', url: 'https://linear.app' }],
    });
    const improvement = buildItem({ id: 'improvement', category: 'Improvement', confidence: 0.8 });
    expect(scoreShipItem(feature)).toBeGreaterThan(scoreShipItem(improvement));
  });
});

describe('fillWeeklySelection', () => {
  it('fills improvements/fixes without duplicating selected highlights', () => {
    const items: ShipItem[] = [
      buildItem({ id: 'h1', category: 'Feature', confidence: 0.9 }),
      buildItem({ id: 'i1', category: 'Improvement', confidence: 0.8 }),
      buildItem({ id: 'i2', category: 'Improvement', confidence: 0.7 }),
      buildItem({ id: 'f1', category: 'Fix', confidence: 0.75 }),
    ];

    const filled = fillWeeklySelection(
      { highlights: ['h1'], improvements: [], fixes: [] },
      items
    );

    expect(filled.highlights).toEqual(['h1']);
    expect(filled.improvements).toContain('i1');
    expect(filled.improvements).toContain('i2');
    expect(filled.fixes).toContain('f1');

    const all = new Set([...filled.highlights, ...filled.improvements, ...filled.fixes]);
    expect(all.size).toBe(
      filled.highlights.length + filled.improvements.length + filled.fixes.length
    );
  });
});
