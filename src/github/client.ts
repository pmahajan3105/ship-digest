import { Octokit } from '@octokit/rest';

let octokitInstance: Octokit | null = null;
let currentToken: string | null = null;

export function getOctokit(token: string): Octokit {
  if (!octokitInstance || currentToken !== token) {
    octokitInstance = new Octokit({
      auth: token,
      userAgent: 'ship-digest/1.0.0',
    });
    currentToken = token;
  }
  return octokitInstance;
}

export function resetOctokit(): void {
  octokitInstance = null;
  currentToken = null;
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
