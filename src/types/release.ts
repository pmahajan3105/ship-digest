export interface ReleaseItem {
  id: number;
  repo: string;
  tagName: string;
  name: string;
  body: string;
  publishedAt: Date;
  htmlUrl: string;
  author: string;
}
