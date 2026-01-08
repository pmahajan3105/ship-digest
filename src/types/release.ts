import type { LinearIssue } from '../linear/client.js';

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  author: string;
  labels: string[];
  mergedAt: Date;
  htmlUrl: string;
}

export interface ReleaseItem {
  id: number;
  repo: string;
  tagName: string;
  name: string;
  body: string;
  publishedAt: Date;
  htmlUrl: string;
  author: string;
  linearIssues?: LinearIssue[];
  pullRequests?: PullRequest[];
  previousTag?: string | null;
  detectedModules?: string[];
}
