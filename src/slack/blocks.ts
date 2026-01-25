import { format, parseISO, subDays } from 'date-fns';
import type { Digest, InternalWeeklyBrief } from '../types/index.js';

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

interface SlackBlock {
  type: string;
  text?: {
    type: string;
    text: string;
    emoji?: boolean;
  };
  elements?: Array<{
    type: string;
    text?: string;
    url?: string;
  }>;
}

export function buildSlackBlocks(digest: Digest): SlackBlock[] {
  const blocks: SlackBlock[] = [];

  // Format date as "Jan 7, 2026"
  const yesterday = subDays(new Date(), 1);
  const formattedDate = format(yesterday, 'MMM d, yyyy');

  // Header
  blocks.push({
    type: 'header',
    text: {
      type: 'plain_text',
      text: `Shipped Yesterday (${formattedDate})`,
      emoji: true,
    },
  });

  // Customer-facing changes
  if (digest.customerFacingChanges.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Customer-Facing Changes*\n${digest.customerFacingChanges.map((c) => `• ${c}`).join('\n')}`,
      },
    });
  }

  // Behavior changes / risks
  if (digest.behaviorChanges.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Behavior Changes*\n${digest.behaviorChanges.map((c) => `• ${c}`).join('\n')}`,
      },
    });
  }

  // Talking points
  if (digest.talkingPoints.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Suggested Talking Points*\n${digest.talkingPoints.map((t) => `• ${t}`).join('\n')}`,
      },
    });
  }

  // Divider
  blocks.push({ type: 'divider' });

  // Footer with PR count
  const prCount = digest.releases.reduce((sum, r) => sum + (r.tag.match(/(\d+) PRs/)?.[1] ? parseInt(r.tag.match(/(\d+) PRs/)![1]) : 1), 0);
  blocks.push({
    type: 'context',
    elements: [
      {
        type: 'mrkdwn',
        text: `_${prCount} PR${prCount !== 1 ? 's' : ''} analyzed_`,
      },
    ],
  });

  return blocks;
}

export function buildSlackPayload(digest: Digest): {
  text: string;
  blocks: SlackBlock[];
} {
  const blocks = buildSlackBlocks(digest);

  // Fallback text for notifications
  const changeCount = digest.customerFacingChanges.length;
  const text = `Shipped yesterday: ${changeCount} customer-facing change${changeCount !== 1 ? 's' : ''}`;

  return { text, blocks };
}

export function buildInternalBriefBlocks(internal: InternalWeeklyBrief): SlackBlock[] {
  const blocks: SlackBlock[] = [];

  blocks.push({
    type: 'header',
    text: {
      type: 'plain_text',
      text: internal.title,
      emoji: true,
    },
  });

  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*Highlights*\n${internal.highlights
        .map((h, idx) => {
          const links = h.links.length > 0 ? `\n• Links: ${h.links.join(' | ')}` : '';
          return `${idx + 1}) *${h.title}*\n• ${h.whatChanged}\n• Why it matters: ${h.whyItMatters}\n• Talk track: ${h.talkTrack}${links}`;
        })
        .join('\n')}`,
    },
  });

  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*More Improvements*\n${internal.improvements
        .map((b) => `• *${b.title}* — ${b.detail}${b.links.length > 0 ? ` (Links: ${b.links.join(' | ')})` : ''}`)
        .join('\n') || '• None'}`,
    },
  });

  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*More Fixes*\n${internal.fixes
        .map((b) => `• *${b.title}* — ${b.detail}${b.links.length > 0 ? ` (Links: ${b.links.join(' | ')})` : ''}`)
        .join('\n') || '• None'}`,
    },
  });

  if (internal.notesForGtm && internal.notesForGtm.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Notes for GTM*\n${internal.notesForGtm.map((n) => `• ${n}`).join('\n')}`,
      },
    });
  }

  return blocks;
}

export function buildInternalBriefPayload(internal: InternalWeeklyBrief): {
  text: string;
  blocks: SlackBlock[];
} {
  const blocks = buildInternalBriefBlocks(internal);
  return {
    text: internal.title,
    blocks,
  };
}
