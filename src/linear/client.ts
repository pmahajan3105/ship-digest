import { LinearClient } from '@linear/sdk';

let client: LinearClient | null = null;
let currentApiKey: string | null = null;

export function getLinearClient(apiKey: string): LinearClient {
  if (!client || currentApiKey !== apiKey) {
    client = new LinearClient({ apiKey });
    currentApiKey = apiKey;
  }
  return client;
}

export function resetLinearClient(): void {
  client = null;
  currentApiKey = null;
}

export interface LinearIssue {
  id: string;
  identifier: string; // e.g. ENG-123
  title: string;
  description: string;
  url: string;
  labels: string[];
  project?: {
    id: string;
    name: string;
  };
  parent?: {
    id: string;
    identifier: string;
    title: string;
  };
}

export async function fetchLinearIssues(
  apiKey: string,
  issueKeys: string[]
): Promise<LinearIssue[]> {
  if (issueKeys.length === 0) return [];

  const linear = getLinearClient(apiKey);

  // Deduplicate keys
  const uniqueKeys = [...new Set(issueKeys)];

  console.log(`Fetching ${uniqueKeys.length} Linear issues: ${uniqueKeys.join(', ')}`);

  try {
    // Fetch issues by team key and number (issueSearch is deprecated)
    const fetchPromises = uniqueKeys.map(async (key) => {
      try {
        // Parse team key and issue number from identifier (e.g., "ENG-123")
        const match = key.match(/^([A-Z]+)-(\d+)$/);
        if (!match) {
          console.warn(`Invalid Linear issue key format: ${key}`);
          return null;
        }
        const [, teamKey, numberStr] = match;
        const issueNumber = parseInt(numberStr, 10);

        // Use issues query with filter on team key and number
        const issues = await linear.issues({
          filter: {
            team: { key: { eq: teamKey } },
            number: { eq: issueNumber },
          },
          first: 1,
        });
        return issues.nodes[0] || null;
      } catch {
        console.warn(`Could not find Linear issue: ${key}`);
        return null;
      }
    });

    const foundIssues = (await Promise.all(fetchPromises)).filter(
      (issue): issue is NonNullable<typeof issue> => issue !== null
    );

    if (foundIssues.length === 0) return [];

    // Fetch labels for found issues
    const labelPromises = foundIssues.map(async (issue) => {
      try {
        const labels = await issue.labels();
        const project = await issue.project;
        const parent = await issue.parent;
        return {
          id: issue.id,
          identifier: issue.identifier,
          title: issue.title,
          description: issue.description || '',
          url: issue.url,
          labels: labels.nodes.map(l => l.name),
          project: project ? { id: project.id, name: project.name } : undefined,
          parent: parent ? { id: parent.id, identifier: parent.identifier, title: parent.title } : undefined
        };
      } catch {
        return {
          id: issue.id,
          identifier: issue.identifier,
          title: issue.title,
          description: issue.description || '',
          url: issue.url,
          labels: []
        };
      }
    });

    return Promise.all(labelPromises);
  } catch (error) {
    console.warn('Failed to fetch issues from Linear:', error);
    return [];
  }
}

export function extractIssueKeys(text: string): string[] {
  if (!text) return [];

  const configuredPrefixes = (process.env.LINEAR_KEY_PREFIXES || '')
    .split(',')
    .map((prefix) => prefix.trim().toUpperCase())
    .filter(Boolean);
  const allowedPrefixes = configuredPrefixes.length > 0 ? configuredPrefixes : ['IRW', 'UIP'];

  const escapedPrefixes = allowedPrefixes.map((prefix) => prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`\\b((?:${escapedPrefixes.join('|')})-\\d+)\\b`, 'g');
  const matches = text.match(regex) || [];
  return [...new Set(matches)];
}
