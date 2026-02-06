import type { ShipItem, ShipItemCategory } from '../types/index.js';

export interface WeeklySelection {
  highlights: string[];
  improvements: string[];
  fixes: string[];
}

export function isCustomerFacingPr(pr: { title: string; body: string }): boolean {
  const text = `${pr.title} ${pr.body}`.toLowerCase();
  const blockedPatterns = [
    /\brefactor(?:ing)?\b/,
    /\bchore\b/,
    /\blint(?:ing)?\b/,
    /\bformat(?:ting)?\b/,
    /\bci(?:\/cd)?\b/,
    /\bbuild\b/,
    /\bpipeline\b/,
    /\bdeploy(?:ment)?\b/,
    /\btest(?:s|ing)?\b/,
    /\bunit test\b/,
    /\bintegration test\b/,
    /\be2e\b/,
    /\bobservability\b/,
    /\bmonitoring\b/,
    /\brum\b/,
    /\bapm\b/,
    /\bdependabot\b/,
    /\bbump\b/,
    /\bsentry\b/,
    /\bdatadog\b/,
    /\brollbar\b/,
    /\bmetrics\b/,
    /\btelemetry\b/,
    /\btracing\b/,
    /\blogging\b/,
    /\bsource map\b/,
    /\bsourcemap\b/,
    /\binfra(?:structure)?\b/,
    /\bterraform\b/,
    /\bcloudfront\b/,
    /\blambda\b/,
    /\bauth0\b/,
    /\bmigration\b/,
  ];

  return !blockedPatterns.some((pattern) => pattern.test(text));
}

export function scoreShipItem(item: ShipItem): number {
  const categoryScore = item.category === 'Feature' ? 3 : item.category === 'Improvement' ? 2 : 1;
  const confidenceScore = item.confidence || 0;
  const linearBoost = item.evidenceLinks?.some((link) => link.type === 'linear') ? 0.5 : 0;
  const moduleBoost = item.module && item.module.toLowerCase() !== 'general' ? 0.25 : 0;
  return categoryScore + confidenceScore + linearBoost + moduleBoost;
}

export function fillWeeklySelection(selection: WeeklySelection, items: ShipItem[]): WeeklySelection {
  const selected = new Set([...selection.highlights, ...selection.improvements, ...selection.fixes]);
  const scored = items
    .map((item) => ({ item, score: scoreShipItem(item) }))
    .sort((a, b) => b.score - a.score);

  const fill = (category: ShipItemCategory, existing: string[], limit: number) => {
    if (existing.length >= limit) return existing;
    const next = [...existing];
    for (const entry of scored) {
      if (next.length >= limit) break;
      if (entry.item.category !== category) continue;
      if (selected.has(entry.item.id)) continue;
      selected.add(entry.item.id);
      next.push(entry.item.id);
    }
    return next;
  };

  return {
    highlights: selection.highlights.slice(0, 3),
    improvements: fill('Improvement', selection.improvements.slice(0, 5), 5),
    fixes: fill('Fix', selection.fixes.slice(0, 5), 5),
  };
}

export function extractMissingItems(text: string): string[] {
  const lines = text.split('\n');
  const items: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const headerMatch = line.match(/^\s*missing\s*(items)?\s*:\s*(.*)$/i);
    if (!headerMatch) continue;

    const inline = headerMatch[2]?.trim();
    if (inline) {
      items.push(...inline.split(/[,;]+/).map((value) => value.trim()).filter(Boolean));
    } else {
      for (let j = i + 1; j < lines.length; j += 1) {
        const next = lines[j];
        if (!next.trim()) break;
        const bulletMatch = next.match(/^\s*[-*•]\s+(.*)$/);
        if (!bulletMatch) break;
        items.push(bulletMatch[1].trim());
      }
    }
    break;
  }
  return items;
}
