import { Octokit } from '@octokit/rest';
import { isAfter, parseISO } from 'date-fns';
import type { ReleaseItem } from '../types/index.js';
import { getOctokit } from './client.js';

export async function fetchReleasesFromOrg(
  token: string,
  org: string,
  repos: string[],
  since: Date
): Promise<ReleaseItem[]> {
  const octokit = getOctokit(token);
  const allReleases: ReleaseItem[] = [];

  for (const repo of repos) {
    try {
      const releases = await fetchReleasesFromRepo(octokit, org, repo, since);
      allReleases.push(...releases);
    } catch (error) {
      console.warn(`Failed to fetch releases from ${org}/${repo}:`, error);
    }
  }

  // Sort by publishedAt descending (most recent first)
  allReleases.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());

  return allReleases;
}

async function fetchReleasesFromRepo(
  octokit: Octokit,
  owner: string,
  repo: string,
  since: Date
): Promise<ReleaseItem[]> {
  const releases: ReleaseItem[] = [];

  // Fetch releases with pagination
  const iterator = octokit.paginate.iterator(octokit.rest.repos.listReleases, {
    owner,
    repo,
    per_page: 30,
  });

  for await (const response of iterator) {
    for (const release of response.data) {
      // Skip drafts
      if (release.draft) {
        continue;
      }

      // Skip if no published_at date
      if (!release.published_at) {
        continue;
      }

      const publishedAt = parseISO(release.published_at);

      // Stop if we've gone past our time window
      if (!isAfter(publishedAt, since)) {
        return releases;
      }

      releases.push({
        id: release.id,
        repo,
        tagName: release.tag_name,
        name: release.name || release.tag_name,
        body: release.body || '',
        publishedAt,
        htmlUrl: release.html_url,
        author: release.author?.login || 'unknown',
      });
    }
  }

  return releases;
}

export async function listOrgRepos(token: string, org: string): Promise<string[]> {
  const octokit = getOctokit(token);
  const repos: string[] = [];

  const iterator = octokit.paginate.iterator(octokit.rest.repos.listForOrg, {
    org,
    type: 'all',
    per_page: 100,
  });

  for await (const response of iterator) {
    for (const repo of response.data) {
      if (!repo.archived && !repo.disabled) {
        repos.push(repo.name);
      }
    }
  }

  return repos;
}
