import type { Octokit } from '@octokit/rest';
import type { PullRequest } from '../types/index.js';

// Rate limiting configuration
const PR_BATCH_SIZE = 10;
const PR_BATCH_DELAY_MS = 100;
const MAX_PRS_PER_RELEASE = 50;

/**
 * Fetches all tags for a repository and finds the one immediately before the given tag.
 */
export async function getPreviousTag(
  octokit: Octokit,
  owner: string,
  repo: string,
  currentTag: string
): Promise<string | null> {
  const tags: string[] = [];

  try {
    const iterator = octokit.paginate.iterator(octokit.rest.repos.listTags, {
      owner,
      repo,
      per_page: 100,
    });

    for await (const response of iterator) {
      for (const tag of response.data) {
        tags.push(tag.name);
      }

      // Optimization: stop if we've found the current tag and have at least one after it
      const currentIndex = tags.indexOf(currentTag);
      if (currentIndex >= 0 && currentIndex < tags.length - 1) {
        return tags[currentIndex + 1];
      }
    }

    // Check again after full pagination
    const currentIndex = tags.indexOf(currentTag);
    if (currentIndex >= 0 && currentIndex < tags.length - 1) {
      return tags[currentIndex + 1];
    }

    return null; // First release or tag not found
  } catch (error) {
    console.warn(`Failed to fetch tags for ${repo}:`, error);
    return null;
  }
}

/**
 * Compares two tags and returns the commit SHAs between them.
 * Note: Limited to 250 commits max (GitHub API limit for compare endpoint).
 * For releases with more commits, we'll get the most recent 250.
 */
export async function getCommitsBetweenTags(
  octokit: Octokit,
  owner: string,
  repo: string,
  baseTag: string,
  headTag: string
): Promise<string[]> {
  try {
    const comparison = await octokit.rest.repos.compareCommitsWithBasehead({
      owner,
      repo,
      basehead: `${baseTag}...${headTag}`,
      per_page: 250, // GitHub max for compare endpoint
    });

    // Warn if response was truncated (more commits exist than returned)
    if (comparison.data.total_commits > comparison.data.commits.length) {
      console.warn(
        `  Warning: ${repo} has ${comparison.data.total_commits} commits between ${baseTag}...${headTag}, ` +
        `but only fetched ${comparison.data.commits.length}. Some PRs may be missed.`
      );
    }

    return comparison.data.commits.map((commit) => commit.sha);
  } catch (error) {
    console.warn(`Failed to compare ${baseTag}...${headTag}:`, error);
    return [];
  }
}

/**
 * For a list of commit SHAs, find all associated merged PRs.
 */
async function getPRsFromCommits(
  octokit: Octokit,
  owner: string,
  repo: string,
  commitShas: string[],
  maxPRs: number = MAX_PRS_PER_RELEASE
): Promise<PullRequest[]> {
  const prMap = new Map<number, PullRequest>();

  // Process commits in batches to avoid rate limiting
  for (let i = 0; i < commitShas.length && prMap.size < maxPRs; i += PR_BATCH_SIZE) {
    const batch = commitShas.slice(i, i + PR_BATCH_SIZE);

    const batchPromises = batch.map(async (sha) => {
      try {
        const response = await octokit.rest.repos.listPullRequestsAssociatedWithCommit({
          owner,
          repo,
          commit_sha: sha,
        });

        // Filter to only merged PRs
        return response.data.filter((pr) => pr.merged_at !== null);
      } catch {
        return [];
      }
    });

    const results = await Promise.all(batchPromises);

    for (const prs of results) {
      for (const pr of prs) {
        if (!prMap.has(pr.number) && pr.merged_at) {
          prMap.set(pr.number, {
            number: pr.number,
            title: pr.title,
            body: pr.body || '',
            author: pr.user?.login || 'unknown',
            labels: pr.labels.map((l) => (typeof l === 'string' ? l : l.name || '')),
            mergedAt: new Date(pr.merged_at),
            htmlUrl: pr.html_url,
          });
        }
      }
    }

    // Small delay between batches to respect rate limits
    if (i + PR_BATCH_SIZE < commitShas.length && prMap.size < maxPRs) {
      await sleep(PR_BATCH_DELAY_MS);
    }
  }

  // Sort by merge date (most recent first) and limit
  return Array.from(prMap.values())
    .sort((a, b) => b.mergedAt.getTime() - a.mergedAt.getTime())
    .slice(0, maxPRs);
}

/**
 * Main entry point: fetches all PRs merged between the previous tag and the current tag.
 */
export async function fetchPRsBetweenTags(
  octokit: Octokit,
  owner: string,
  repo: string,
  currentTag: string
): Promise<{ pullRequests: PullRequest[]; previousTag: string | null }> {
  // Step 1: Find the previous tag
  const previousTag = await getPreviousTag(octokit, owner, repo, currentTag);

  if (!previousTag) {
    return { pullRequests: [], previousTag: null };
  }

  // Step 2: Get commits between the two tags
  const commitShas = await getCommitsBetweenTags(octokit, owner, repo, previousTag, currentTag);

  if (commitShas.length === 0) {
    return { pullRequests: [], previousTag };
  }

  // Step 3: Get PRs associated with those commits
  const pullRequests = await getPRsFromCommits(octokit, owner, repo, commitShas);

  return { pullRequests, previousTag };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
