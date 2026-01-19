import type { ShipItem, InternalWeeklyBrief, CustomerWeeklyNotes, WeeklyDraftBundle } from '../types/index.js';

export function formatClarificationMessage(item: ShipItem): string {
  return `:mag: *Ship Item needs PM context*\n` +
    `*Title:* ${item.titleCustomer}\n` +
    `*Module:* ${item.module}\n` +
    `*Category:* ${item.category}\n` +
    `*Missing:* ${item.missingFields.join(', ') || 'unknown'}\n\n` +
    `Please reply using this template:\n` +
    `1) What changed for the user?\n` +
    `2) Who is this for?\n` +
    `3) Why does it matter?\n` +
    `4) Talk track (one-liner):\n` +
    `5) Availability / rollout / docs?\n`;
}

export function formatWeeklyDraftPreview(
  bundle: WeeklyDraftBundle,
  weekLabel: string
): string {
  return `*Weekly Ship Brief Drafts (${weekLabel})*\n\n` +
    `*Internal Weekly Brief*\n` +
    formatInternalBrief(bundle.internal) +
    `\n\n*Customer-ready Release Notes*\n` +
    formatCustomerNotes(bundle.customer);
}

export function formatInternalBrief(internal: InternalWeeklyBrief): string {
  const highlights = internal.highlights
    .map((h, i) => `${i + 1}) *${h.title}*\n• ${h.whatChanged}\n• Why it matters: ${h.whyItMatters}\n• Who it's for: ${h.whoFor}\n• Talk track: ${h.talkTrack}\n• Links: ${h.links.join(' | ')}`)
    .join('\n');

  const improvements = internal.improvements
    .map((b) => `• *${b.title}* — ${b.detail}${b.links.length > 0 ? ` (Links: ${b.links.join(' | ')})` : ''}`)
    .join('\n');

  const fixes = internal.fixes
    .map((b) => `• *${b.title}* — ${b.detail}${b.links.length > 0 ? ` (Links: ${b.links.join(' | ')})` : ''}`)
    .join('\n');

  const notes = internal.notesForGtm && internal.notesForGtm.length > 0
    ? `\n*Notes for GTM*\n${internal.notesForGtm.map((n) => `• ${n}`).join('\n')}`
    : '';

  return `*${internal.title}*\n\n*Top 3 Highlights*\n${highlights}\n\n*More Improvements*\n${improvements || '• None'}\n\n*More Fixes*\n${fixes || '• None'}${notes}`;
}

export function formatCustomerNotes(customer: CustomerWeeklyNotes): string {
  const highlights = customer.highlights
    .map((h) => `• *${h.title}* — ${h.detail}${h.links.length > 0 ? ` (Learn more: ${h.links[0]})` : ''}`)
    .join('\n');

  const improvements = customer.improvements
    .map((b) => `• *${b.title}* — ${b.detail}`)
    .join('\n');

  const fixes = customer.fixes
    .map((b) => `• *${b.title}* — ${b.detail}`)
    .join('\n');

  return `*${customer.title}*\n\n*Highlights*\n${highlights || '• None'}\n\n*Improvements*\n${improvements || '• None'}\n\n*Fixes*\n${fixes || '• None'}`;
}
