import { createClient, type Client } from '@libsql/client';
import type { Digest, ReleaseItem, LearnedTerm, LearnedModule } from '../types/index.js';

let client: Client | null = null;

export function getDb(url: string, authToken: string): Client {
  if (!client) {
    client = createClient({
      url,
      authToken,
    });
  }
  return client;
}

export async function initializeSchema(db: Client): Promise<void> {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS digests (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      content_json TEXT NOT NULL,
      slack_ts TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      digest_id TEXT REFERENCES digests(id),
      repo TEXT NOT NULL,
      tag TEXT NOT NULL,
      name TEXT,
      body TEXT,
      published_at TEXT NOT NULL,
      html_url TEXT,
      extras_json TEXT,
      UNIQUE(repo, tag)
    );

    CREATE INDEX IF NOT EXISTS idx_releases_published ON releases(published_at);
    CREATE INDEX IF NOT EXISTS idx_digests_date ON digests(date);
    CREATE INDEX IF NOT EXISTS idx_releases_digest ON releases(digest_id);

    CREATE TABLE IF NOT EXISTS glossary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      eng_term TEXT UNIQUE NOT NULL,
      gtm_term TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learned_modules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      keywords TEXT NOT NULL
    );
  `);
}

export async function saveDigest(
  db: Client,
  digest: Digest,
  releases: ReleaseItem[],
  slackTs?: string
): Promise<void> {
  // Insert digest
  await db.execute({
    sql: `INSERT INTO digests (id, date, content_json, slack_ts) VALUES (?, ?, ?, ?)`,
    args: [digest.id, digest.date, JSON.stringify(digest), slackTs || null],
  });

  // Insert releases in batch with extras (PRs and Linear issues for audit)
  if (releases.length > 0) {
    await db.batch(
      releases.map((release) => {
        const extras = {
          pullRequests: release.pullRequests || [],
          linearIssues: release.linearIssues || [],
          previousTag: release.previousTag || null,
          detectedModules: release.detectedModules || [],
        };
        return {
          sql: `INSERT OR IGNORE INTO releases (digest_id, repo, tag, name, body, published_at, html_url, extras_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            digest.id,
            release.repo,
            release.tagName,
            release.name,
            release.body,
            release.publishedAt.toISOString(),
            release.htmlUrl,
            JSON.stringify(extras),
          ],
        };
      })
    );
  }
}

export async function getRecentDigests(db: Client, limit: number = 10): Promise<Digest[]> {
  const result = await db.execute({
    sql: 'SELECT content_json FROM digests ORDER BY date DESC LIMIT ?',
    args: [limit],
  });

  const digests: Digest[] = [];
  for (const row of result.rows) {
    try {
      digests.push(JSON.parse(row.content_json as string));
    } catch (error) {
      console.warn('Failed to parse digest JSON, skipping row:', error);
    }
  }
  return digests;
}

export async function getLearnedGlossary(db: Client): Promise<Record<string, string>> {
  const result = await db.execute('SELECT eng_term, gtm_term FROM glossary');
  const glossary: Record<string, string> = {};
  for (const row of result.rows) {
    glossary[row.eng_term as string] = row.gtm_term as string;
  }
  return glossary;
}

export async function getLearnedModules(db: Client): Promise<LearnedModule[]> {
  const result = await db.execute('SELECT name, keywords FROM learned_modules');
  const modules: LearnedModule[] = [];
  for (const row of result.rows) {
    try {
      modules.push({
        name: row.name as string,
        keywords: JSON.parse(row.keywords as string),
      });
    } catch (error) {
      console.warn(`Failed to parse keywords for module ${row.name}, skipping:`, error);
    }
  }
  return modules;
}

export async function saveLearnedTerms(db: Client, terms: LearnedTerm[]): Promise<void> {
  if (terms.length === 0) return;

  await db.batch(
    terms.map((term) => ({
      sql: 'INSERT OR IGNORE INTO glossary (eng_term, gtm_term) VALUES (?, ?)',
      args: [term.engTerm, term.gtmTerm],
    }))
  );
}

export async function saveLearnedModules(db: Client, modules: LearnedModule[]): Promise<void> {
  if (modules.length === 0) return;

  await db.batch(
    modules.map((mod) => ({
      sql: 'INSERT OR IGNORE INTO learned_modules (name, keywords) VALUES (?, ?)',
      args: [mod.name, JSON.stringify(mod.keywords)],
    }))
  );
}

export function closeDb(): void {
  if (client) {
    client.close();
    client = null;
  }
}
