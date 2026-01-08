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

export interface LinearIssue {
  id: string;
  identifier: string; // e.g. ENG-123
  title: string;
  description: string;
  url: string;
  labels: string[];
}

export async function fetchLinearIssues(
  apiKey: string,
  issueKeys: string[]
): Promise<LinearIssue[]> {
  if (issueKeys.length === 0) return [];

  const linear = getLinearClient(apiKey);

  // Deduplicate keys
  const uniqueKeys = [...new Set(issueKeys)];

  console.log(`Searching for ${uniqueKeys.length} Linear issues: ${uniqueKeys.join(', ')}`);

  try {
    // Phase 1: Search for all issues in parallel
    const searchPromises = uniqueKeys.map(async (key) => {
      try {
        const results = await linear.issueSearch({ query: key });
        return results.nodes.find(i => i.identifier === key) || null;
      } catch {
        console.warn(`Could not find Linear issue: ${key}`);
        return null;
      }
    });

    const foundIssues = (await Promise.all(searchPromises)).filter(
      (issue): issue is NonNullable<typeof issue> => issue !== null
    );

    if (foundIssues.length === 0) return [];

    // Phase 2: Fetch all labels in parallel
    const labelPromises = foundIssues.map(async (issue) => {
      try {
        const labels = await issue.labels();
        return {
          id: issue.id,
          identifier: issue.identifier,
          title: issue.title,
          description: issue.description || '',
          url: issue.url,
          labels: labels.nodes.map(l => l.name)
        };
      } catch {
        // Return issue without labels if label fetch fails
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

    // Matches common linear patterns like ENG-123, API-456
    // Assumes keys are uppercase letters followed by a hyphen and numbers
    const regex = /\b([A-Z]+-\d+)\b/g;
    const matches = text.match(regex);
    return matches ? matches : [];
}

