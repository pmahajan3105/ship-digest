import { Octokit } from '@octokit/rest';

let octokitInstance: Octokit | null = null;

export function getOctokit(token: string): Octokit {
  if (!octokitInstance) {
    octokitInstance = new Octokit({
      auth: token,
      userAgent: 'ship-digest/1.0.0',
    });
  }
  return octokitInstance;
}
