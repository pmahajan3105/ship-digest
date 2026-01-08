import { format, parseISO, subDays } from 'date-fns';
import type { Digest } from '../types/index.js';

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
