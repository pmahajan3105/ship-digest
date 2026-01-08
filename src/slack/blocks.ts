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

  // Header
  blocks.push({
    type: 'header',
    text: {
      type: 'plain_text',
      text: `Shipped Today (${digest.date})`,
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
        text: `*Suggested Talking Points*\n${digest.talkingPoints.map((t) => `> ${t}`).join('\n')}`,
      },
    });
  }

  // Modules (optional - only shown if modules were detected)
  if (digest.modules && digest.modules.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Feature Areas:* ${digest.modules.join(', ')}`,
      },
    });
  }

  // Divider
  blocks.push({ type: 'divider' });

  // Footer with release count only
  const releaseCount = digest.releases.length;
  blocks.push({
    type: 'context',
    elements: [
      {
        type: 'mrkdwn',
        text: `_${releaseCount} release${releaseCount !== 1 ? 's' : ''} analyzed_`,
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
  const releaseCount = digest.releases.length;
  const text = `Shipped today: ${changeCount} customer-facing change${changeCount !== 1 ? 's' : ''} across ${releaseCount} release${releaseCount !== 1 ? 's' : ''}`;

  return { text, blocks };
}
