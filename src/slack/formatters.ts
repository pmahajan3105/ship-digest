import type { ShipItem, InternalWeeklyBrief, CustomerWeeklyNotes, WeeklyDraftBundle } from '../types/index.js';

const BANNED_HIGHLIGHT_AUDIENCES = new Set([
  'operations teams',
  'customer success managers',
  'admins',
  'sales reps',
  'demand gen teams',
  'demand gen team',
  'demand gen',
  'demand generation teams',
  'demand generation team',
]);

function sanitizeHighlightWhoFor(whoFor: string): string {
  if (!whoFor) return 'Not specified';
  const parts = whoFor
    .split(/,|;|\/|\band\b/gi)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const filtered = parts.filter((part) => !BANNED_HIGHLIGHT_AUDIENCES.has(part.toLowerCase()));
  return filtered.length > 0 ? filtered.join(', ') : 'Not specified';
}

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
    `4) Talk track (one-liner):\n`;
}

export function formatWeeklyDraftPreview(
  bundle: WeeklyDraftBundle,
  weekLabel: string
): string {
  return `*Weekly Ship Brief Drafts (${weekLabel})*\n\n` +
    `*Internal Weekly Brief*\n` +
    formatInternalBrief(bundle.internal);
}

export function formatWeeklyDraftBlocks(
  bundle: WeeklyDraftBundle,
  weekLabel: string
): any[] {
  const blocks: any[] = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: `Weekly Ship Brief Drafts (${weekLabel})`,
        emoji: true
      }
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*Internal Weekly Brief*'
      }
    },
    {
      type: 'divider'
    },
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: bundle.internal.title,
        emoji: true
      }
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*Highlights*'
      }
    }
  ];

  bundle.internal.highlights.forEach((h, i) => {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*${i + 1}) ${h.title}*\n${h.whatChanged}`
      }
    });
    blocks.push({
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `*Why:* ${h.whyItMatters}`
        }
      ]
    });
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Talk Track:* ${h.talkTrack}`
      }
    });
  });

  if (bundle.internal.improvements.length > 0) {
    blocks.push({ type: 'divider' });
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*More Improvements*'
      }
    });
    const improvementsText = bundle.internal.improvements
      .map(b => `• *${b.title}* — ${b.detail}`)
      .join('\n');
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: improvementsText
      }
    });
  }

  if (bundle.internal.fixes.length > 0) {
    blocks.push({ type: 'divider' });
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*More Fixes*'
      }
    });
    const fixesText = bundle.internal.fixes
      .map(b => `• *${b.title}* — ${b.detail}`)
      .join('\n');
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: fixesText
      }
    });
  }

  return blocks;
}

export function formatInternalBrief(internal: InternalWeeklyBrief): string {
  const highlights = internal.highlights
    .map((h, i) => `${i + 1}) *${h.title}*\n• ${h.whatChanged}\n• Why it matters: ${h.whyItMatters}\n• Talk track: ${h.talkTrack}\n• Links: ${h.links.join(' | ')}`)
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

  return `*${internal.title}*\n\n*Highlights*\n${highlights}\n\n*More Improvements*\n${improvements || '• None'}\n\n*More Fixes*\n${fixes || '• None'}${notes}`;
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
