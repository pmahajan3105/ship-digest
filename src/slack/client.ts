interface SlackApiResponse<T> {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
  data?: T;
}

export interface SlackMessage {
  text: string;
  user?: string;
  ts: string;
  thread_ts?: string;
  bot_id?: string;
  subtype?: string;
}

export async function postMessage(params: {
  token: string;
  channel: string;
  text: string;
  blocks?: unknown[];
  threadTs?: string;
}): Promise<{ ok: boolean; ts?: string; channel?: string; error?: string }> {
  return slackApiRequest('chat.postMessage', params.token, {
    channel: params.channel,
    text: params.text,
    blocks: params.blocks,
    thread_ts: params.threadTs,
  });
}

export async function openDm(params: {
  token: string;
  userId: string;
}): Promise<{ ok: boolean; channelId?: string; error?: string }> {
  const response = await slackApiRequest('conversations.open', params.token, {
    users: params.userId,
  });

  if (!response.ok) {
    return { ok: false, error: response.error as string };
  }

  const channelId = (response.channel as { id?: string } | undefined)?.id;
  return { ok: true, channelId };
}

export async function fetchThreadReplies(params: {
  token: string;
  channel: string;
  threadTs: string;
  latest?: string;
}): Promise<{ ok: boolean; messages?: SlackMessage[]; error?: string }> {
  const response = await slackApiRequest('conversations.replies', params.token, {
    channel: params.channel,
    ts: params.threadTs,
    oldest: params.latest,
    inclusive: false,
    limit: 50,
  });

  if (!response.ok) {
    return { ok: false, error: response.error as string };
  }

  return { ok: true, messages: response.messages as SlackMessage[] };
}

export async function getPermalink(params: {
  token: string;
  channel: string;
  messageTs: string;
}): Promise<{ ok: boolean; permalink?: string; error?: string }> {
  const response = await slackApiRequest('chat.getPermalink', params.token, {
    channel: params.channel,
    message_ts: params.messageTs,
  });

  if (!response.ok) {
    return { ok: false, error: response.error as string };
  }

  return { ok: true, permalink: response.permalink as string };
}

async function slackApiRequest(
  method: string,
  token: string,
  body: Record<string, unknown>
): Promise<SlackApiResponse<unknown>> {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  return data as SlackApiResponse<unknown>;
}
