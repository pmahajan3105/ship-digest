import type { Octokit } from '@octokit/rest';
import { isAfter, parseISO } from 'date-fns';

export interface MergedPR {
  number: number;
  title: string;
  body: string;
  author: string;
  labels: string[];
  mergedAt: Date;
  htmlUrl: string;
  baseBranch: string;
}

/**
 * Fetches PRs merged to the default branch within the time window.
 */
export async function fetchMergedPRs(
  octokit: Octokit,
  owner: string,
  repo: string,
  since: Date
): Promise<MergedPR[]> {
  const mergedPRs: MergedPR[] = [];

  try {
    // Get default branch
    const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
    const defaultBranch = repoData.default_branch;

    // Search for merged PRs
    const iterator = octokit.paginate.iterator(octokit.rest.pulls.list, {
      owner,
      repo,
      state: 'closed',
      base: defaultBranch,
      sort: 'updated',
      direction: 'desc',
      per_page: 100,
    });

    for await (const response of iterator) {
      for (const pr of response.data) {
        // Skip if not merged
        if (!pr.merged_at) continue;

        const mergedAt = parseISO(pr.merged_at);

        // We cannot safely early-exit here because API sorting is by "updated",
        // not "merged_at". A recently-updated old PR can appear before newer merges.
        if (!isAfter(mergedAt, since)) {
          continue;
        }

        mergedPRs.push({
          number: pr.number,
          title: pr.title,
          body: pr.body || '',
          author: pr.user?.login || 'unknown',
          labels: pr.labels.map((l) => (typeof l === 'string' ? l : l.name || '')),
          mergedAt,
          htmlUrl: pr.html_url,
          baseBranch: defaultBranch,
        });
      }
    }
  } catch (error) {
    console.warn(`Failed to fetch PRs from ${owner}/${repo}:`, error);
  }

  return mergedPRs;
}

export async function fetchPullRequestMergedAt(
  octokit: Octokit,
  owner: string,
  repo: string,
  pullNumber: number
): Promise<Date | undefined> {
  try {
    const { data } = await octokit.rest.pulls.get({
      owner,
      repo,
      pull_number: pullNumber,
    });
    if (!data.merged_at) return undefined;
    return parseISO(data.merged_at);
  } catch (error) {
    console.warn(`Failed to fetch PR ${owner}/${repo}#${pullNumber}:`, error);
    return undefined;
  }
}

/**
 * Fetches merged PRs from all repos in an org.
 */
export async function fetchMergedPRsFromOrg(
  octokit: Octokit,
  org: string,
  repos: string[],
  since: Date
): Promise<MergedPR[]> {
  const allPRs: MergedPR[] = [];

  for (const repo of repos) {
    const prs = await fetchMergedPRs(octokit, org, repo, since);
    // Add repo name to each PR for context
    allPRs.push(...prs.map(pr => ({ ...pr, repo })));
  }

  // Sort by mergedAt descending
  allPRs.sort((a, b) => b.mergedAt.getTime() - a.mergedAt.getTime());

  return allPRs;
}
