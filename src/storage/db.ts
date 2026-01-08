import { createClient, type Client } from '@libsql/client';
import type { Digest, ReleaseItem } from '../types/index.js';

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
      UNIQUE(repo, tag)
    );

    CREATE INDEX IF NOT EXISTS idx_releases_published ON releases(published_at);
    CREATE INDEX IF NOT EXISTS idx_digests_date ON digests(date);
    CREATE INDEX IF NOT EXISTS idx_releases_digest ON releases(digest_id);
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

  // Insert releases
  for (const release of releases) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO releases (digest_id, repo, tag, name, body, published_at, html_url)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        digest.id,
        release.repo,
        release.tagName,
        release.name,
        release.body,
        release.publishedAt.toISOString(),
        release.htmlUrl,
      ],
    });
  }
}

export async function getRecentDigests(db: Client, limit: number = 10): Promise<Digest[]> {
  const result = await db.execute({
    sql: 'SELECT content_json FROM digests ORDER BY date DESC LIMIT ?',
    args: [limit],
  });

  return result.rows.map((row) => JSON.parse(row.content_json as string));
}

export function closeDb(): void {
  if (client) {
    client.close();
    client = null;
  }
}
