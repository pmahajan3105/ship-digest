import { createClient, type Client, type InValue } from '@libsql/client';
import type {
  Digest,
  ReleaseItem,
  LearnedTerm,
  LearnedModule,
  ShipItem,
  ShipItemStatus,
  WeeklyDraftBundle,
  ContextEntry,
} from '../types/index.js';

let client: Client | null = null;
let currentDbUrl: string | null = null;
let currentAuthToken: string | null = null;

export function getDb(url: string, authToken: string): Client {
  if (!client || currentDbUrl !== url || currentAuthToken !== authToken) {
    client = createClient({
      url,
      authToken,
    });
    currentDbUrl = url;
    currentAuthToken = authToken;
  }
  return client;
}

export function resetDbClient(): void {
  client = null;
  currentDbUrl = null;
  currentAuthToken = null;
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

    CREATE TABLE IF NOT EXISTS ship_items (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      merged_at TEXT,
      module TEXT NOT NULL,
      category TEXT NOT NULL,
      title_customer TEXT NOT NULL,
      what_changed TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      who_for TEXT NOT NULL,
      talk_track TEXT NOT NULL,
      availability TEXT,
      evidence_json TEXT NOT NULL,
      confidence REAL NOT NULL,
      missing_fields TEXT NOT NULL,
      status TEXT NOT NULL,
      owner_pm TEXT,
      source_json TEXT
    );

    CREATE TABLE IF NOT EXISTS clarification_threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ship_item_id TEXT NOT NULL REFERENCES ship_items(id),
      slack_channel_id TEXT NOT NULL,
      thread_ts TEXT NOT NULL,
      last_polled_at TEXT,
      state TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(ship_item_id)
    );

    CREATE TABLE IF NOT EXISTS weekly_releases (
      id TEXT PRIMARY KEY,
      week_start TEXT NOT NULL,
      week_end TEXT NOT NULL,
      internal_draft TEXT,
      customer_draft TEXT,
      approval_state TEXT,
      published_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS intent_clusters (
      id TEXT PRIMARY KEY,
      week_start TEXT NOT NULL,
      week_end TEXT NOT NULL,
      title TEXT NOT NULL,
      member_ship_item_ids TEXT NOT NULL,
      rationale TEXT
    );

    CREATE TABLE IF NOT EXISTS context_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_type TEXT NOT NULL,
      entry_key TEXT NOT NULL,
      entry_value TEXT NOT NULL,
      source TEXT NOT NULL,
      approved_by TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(entry_type, entry_key)
    );

    CREATE INDEX IF NOT EXISTS idx_releases_published ON releases(published_at);
    CREATE INDEX IF NOT EXISTS idx_digests_date ON digests(date);
    CREATE INDEX IF NOT EXISTS idx_releases_digest ON releases(digest_id);
    CREATE INDEX IF NOT EXISTS idx_ship_items_status ON ship_items(status);
    CREATE INDEX IF NOT EXISTS idx_ship_items_created ON ship_items(created_at);
    CREATE INDEX IF NOT EXISTS idx_clarification_threads_ship_item ON clarification_threads(ship_item_id);
    CREATE INDEX IF NOT EXISTS idx_clarification_threads_channel_ts ON clarification_threads(slack_channel_id, thread_ts);
    CREATE INDEX IF NOT EXISTS idx_weekly_releases_week ON weekly_releases(week_start, week_end);
    CREATE INDEX IF NOT EXISTS idx_context_entries_type_key ON context_entries(entry_type, entry_key);
  `);

  await ensureShipItemsMergedAtColumn(db);
}

async function ensureShipItemsMergedAtColumn(db: Client): Promise<void> {
  const result = await db.execute({ sql: 'PRAGMA table_info(ship_items)', args: [] });
  const hasMergedAt = result.rows.some((row) => String(row.name) === 'merged_at');
  if (!hasMergedAt) {
    await db.execute({ sql: 'ALTER TABLE ship_items ADD COLUMN merged_at TEXT', args: [] });
  }
  await db.execute({ sql: 'CREATE INDEX IF NOT EXISTS idx_ship_items_merged ON ship_items(merged_at)', args: [] });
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

export async function saveShipItems(db: Client, items: ShipItem[]): Promise<void> {
  if (items.length === 0) return;

  await db.batch(
    items.map((item) => ({
      sql: `INSERT INTO ship_items (
          id, created_at, merged_at, module, category, title_customer, what_changed, why_it_matters,
          who_for, talk_track, availability, evidence_json, confidence, missing_fields,
          status, owner_pm, source_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        item.id,
        item.createdAt.toISOString(),
        item.mergedAt ? item.mergedAt.toISOString() : null,
        item.module,
        item.category,
        item.titleCustomer,
        item.whatChanged,
        item.whyItMatters,
        item.whoFor,
        item.talkTrack,
        item.availability || null,
        JSON.stringify(item.evidenceLinks),
        item.confidence,
        JSON.stringify(item.missingFields),
        item.status,
        item.ownerPm || null,
        JSON.stringify(item.source || {}),
      ],
    }))
  );
}

export async function updateShipItem(
  db: Client,
  itemId: string,
  updates: Partial<ShipItem>
): Promise<void> {
  const fields: string[] = [];
  const args: InValue[] = [];

  const mapField = (key: string, value: InValue) => {
    fields.push(`${key} = ?`);
    args.push(value);
  };

  if (updates.module !== undefined) mapField('module', updates.module);
  if (updates.category !== undefined) mapField('category', updates.category);
  if (updates.titleCustomer !== undefined) mapField('title_customer', updates.titleCustomer);
  if (updates.whatChanged !== undefined) mapField('what_changed', updates.whatChanged);
  if (updates.whyItMatters !== undefined) mapField('why_it_matters', updates.whyItMatters);
  if (updates.whoFor !== undefined) mapField('who_for', updates.whoFor);
  if (updates.talkTrack !== undefined) mapField('talk_track', updates.talkTrack);
  if (updates.mergedAt !== undefined) mapField('merged_at', updates.mergedAt ? updates.mergedAt.toISOString() : null);
  if (updates.availability !== undefined) mapField('availability', updates.availability || null);
  if (updates.evidenceLinks !== undefined) mapField('evidence_json', JSON.stringify(updates.evidenceLinks));
  if (updates.confidence !== undefined) mapField('confidence', updates.confidence);
  if (updates.missingFields !== undefined) mapField('missing_fields', JSON.stringify(updates.missingFields));
  if (updates.status !== undefined) mapField('status', updates.status);
  if (updates.ownerPm !== undefined) mapField('owner_pm', updates.ownerPm || null);
  if (updates.source !== undefined) mapField('source_json', JSON.stringify(updates.source));

  if (fields.length === 0) return;

  args.push(itemId);
  await db.execute({
    sql: `UPDATE ship_items SET ${fields.join(', ')} WHERE id = ?`,
    args,
  });
}

export async function updateShipItemStatus(
  db: Client,
  itemId: string,
  status: ShipItemStatus
): Promise<void> {
  await db.execute({
    sql: 'UPDATE ship_items SET status = ? WHERE id = ?',
    args: [status, itemId],
  });
}

export async function getShipItemsByStatus(
  db: Client,
  status: ShipItemStatus
): Promise<ShipItem[]> {
  const result = await db.execute({
    sql: 'SELECT * FROM ship_items WHERE status = ? ORDER BY created_at DESC',
    args: [status],
  });

  return result.rows.map((row) => parseShipItemRow(row));
}

export async function getShipItemsForWindow(
  db: Client,
  windowStart: Date,
  windowEnd: Date,
  status?: ShipItemStatus
): Promise<ShipItem[]> {
  const args: InValue[] = [
    windowStart.toISOString(),
    windowEnd.toISOString(),
    windowStart.toISOString(),
    windowEnd.toISOString(),
  ];
  let sql = `SELECT * FROM ship_items
    WHERE (merged_at >= ? AND merged_at <= ?)
       OR (merged_at IS NULL AND created_at >= ? AND created_at <= ?)`;
  if (status) {
    sql += ' AND status = ?';
    args.push(status);
  }
  sql += ' ORDER BY COALESCE(merged_at, created_at) DESC';

  const result = await db.execute({ sql, args });
  return result.rows.map((row) => parseShipItemRow(row));
}

export async function getClarificationThreadByShipItem(
  db: Client,
  shipItemId: string
): Promise<{ id: number; shipItemId: string; channelId: string; threadTs: string; state: string; lastPolledAt?: Date } | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM clarification_threads WHERE ship_item_id = ? LIMIT 1',
    args: [shipItemId],
  });
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return {
    id: row.id as number,
    shipItemId: row.ship_item_id as string,
    channelId: row.slack_channel_id as string,
    threadTs: row.thread_ts as string,
    state: row.state as string,
    lastPolledAt: row.last_polled_at ? new Date(row.last_polled_at as string) : undefined,
  };
}

export async function saveClarificationThread(
  db: Client,
  shipItemId: string,
  channelId: string,
  threadTs: string
): Promise<void> {
  await db.execute({
    sql: `INSERT OR REPLACE INTO clarification_threads
        (ship_item_id, slack_channel_id, thread_ts, state)
        VALUES (?, ?, ?, ?)`,
    args: [shipItemId, channelId, threadTs, 'OPEN'],
  });
}

export async function updateClarificationThread(
  db: Client,
  shipItemId: string,
  updates: { state?: string; lastPolledAt?: Date }
): Promise<void> {
  const fields: string[] = [];
  const args: InValue[] = [];
  if (updates.state) {
    fields.push('state = ?');
    args.push(updates.state);
  }
  if (updates.lastPolledAt) {
    fields.push('last_polled_at = ?');
    args.push(updates.lastPolledAt.toISOString());
  }
  if (fields.length === 0) return;
  args.push(shipItemId);
  await db.execute({
    sql: `UPDATE clarification_threads SET ${fields.join(', ')} WHERE ship_item_id = ?`,
    args,
  });
}

export async function saveWeeklyRelease(
  db: Client,
  weeklyRelease: {
    id: string;
    weekStart: Date;
    weekEnd: Date;
    internalDraft?: WeeklyDraftBundle['internal'];
    customerDraft?: WeeklyDraftBundle['customer'];
    approvalState?: string;
    publishedAt?: Date;
  }
): Promise<void> {
  await db.execute({
    sql: `INSERT OR REPLACE INTO weekly_releases
      (id, week_start, week_end, internal_draft, customer_draft, approval_state, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      weeklyRelease.id,
      weeklyRelease.weekStart.toISOString(),
      weeklyRelease.weekEnd.toISOString(),
      weeklyRelease.internalDraft ? JSON.stringify(weeklyRelease.internalDraft) : null,
      weeklyRelease.customerDraft ? JSON.stringify(weeklyRelease.customerDraft) : null,
      weeklyRelease.approvalState || null,
      weeklyRelease.publishedAt ? weeklyRelease.publishedAt.toISOString() : null,
    ],
  });
}

export async function saveIntentClusters(
  db: Client,
  params: {
    weekStart: Date;
    weekEnd: Date;
    clusters: Array<{
      id: string;
      title: string;
      shipItemIds: string[];
      rationale?: string;
    }>;
  }
): Promise<void> {
  if (params.clusters.length === 0) return;

  await db.execute({
    sql: 'DELETE FROM intent_clusters WHERE week_start = ? AND week_end = ?',
    args: [params.weekStart.toISOString(), params.weekEnd.toISOString()],
  });

  await db.batch(
    params.clusters.map((cluster) => ({
      sql: `INSERT INTO intent_clusters
        (id, week_start, week_end, title, member_ship_item_ids, rationale)
        VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        cluster.id,
        params.weekStart.toISOString(),
        params.weekEnd.toISOString(),
        cluster.title,
        JSON.stringify(cluster.shipItemIds),
        cluster.rationale || null,
      ],
    }))
  );
}

export async function getWeeklyReleaseById(
  db: Client,
  id: string
): Promise<{
  id: string;
  weekStart: Date;
  weekEnd: Date;
  internalDraft?: WeeklyDraftBundle['internal'];
  customerDraft?: WeeklyDraftBundle['customer'];
  approvalState?: string;
  publishedAt?: Date;
} | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM weekly_releases WHERE id = ? LIMIT 1',
    args: [id],
  });
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return {
    id: row.id as string,
    weekStart: new Date(row.week_start as string),
    weekEnd: new Date(row.week_end as string),
    internalDraft: row.internal_draft ? JSON.parse(row.internal_draft as string) : undefined,
    customerDraft: row.customer_draft ? JSON.parse(row.customer_draft as string) : undefined,
    approvalState: row.approval_state as string | undefined,
    publishedAt: row.published_at ? new Date(row.published_at as string) : undefined,
  };
}

export async function getContextEntries(db: Client): Promise<ContextEntry[]> {
  const result = await db.execute('SELECT * FROM context_entries');
  return result.rows.map((row) => ({
    id: row.id as number,
    entryType: row.entry_type as ContextEntry['entryType'],
    entryKey: row.entry_key as string,
    entryValue: row.entry_value as string,
    source: row.source as string,
    approvedBy: row.approved_by as string | undefined,
    updatedAt: new Date(row.updated_at as string),
  }));
}

export async function upsertContextEntry(
  db: Client,
  entry: Omit<ContextEntry, 'id' | 'updatedAt'>
): Promise<void> {
  await db.execute({
    sql: `INSERT INTO context_entries (entry_type, entry_key, entry_value, source, approved_by)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(entry_type, entry_key) DO UPDATE SET
            entry_value = excluded.entry_value,
            source = excluded.source,
            approved_by = excluded.approved_by,
            updated_at = CURRENT_TIMESTAMP`,
    args: [entry.entryType, entry.entryKey, entry.entryValue, entry.source, entry.approvedBy || null],
  });
}

function parseShipItemRow(row: Record<string, unknown>): ShipItem {
  return {
    id: row.id as string,
    createdAt: new Date(row.created_at as string),
    mergedAt: row.merged_at ? new Date(row.merged_at as string) : undefined,
    module: row.module as string,
    category: row.category as ShipItem['category'],
    titleCustomer: row.title_customer as string,
    whatChanged: row.what_changed as string,
    whyItMatters: row.why_it_matters as string,
    whoFor: row.who_for as string,
    talkTrack: row.talk_track as string,
    availability: (row.availability as string) || undefined,
    evidenceLinks: JSON.parse(row.evidence_json as string),
    confidence: Number(row.confidence),
    missingFields: JSON.parse(row.missing_fields as string),
    status: row.status as ShipItem['status'],
    ownerPm: (row.owner_pm as string) || undefined,
    source: row.source_json ? JSON.parse(row.source_json as string) : undefined,
  };
}

export function closeDb(): void {
  if (client) {
    client.close();
    client = null;
    currentDbUrl = null;
    currentAuthToken = null;
  }
}
