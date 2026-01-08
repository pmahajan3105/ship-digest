# Global Ship Digest - Technical Specification

## Architecture Overview

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────┐
│  GitHub Repos   │────▶│  Digest CLI  │────▶│    Slack    │
│  (Merged PRs)   │     │  (Node.js)   │     │  (Webhook)  │
└─────────────────┘     └──────┬───────┘     └─────────────┘
        │                      │
        │               ┌──────┴──────────┐
        │               ▼                 ▼
        │        ┌──────────┐      ┌──────────┐
        │        │  Claude  │      │  Turso   │
        │        │   API    │      │ (SQLite) │
        │        └──────────┘      └──────────┘
        │
        ▼
┌─────────────────┐
│     Linear      │
│  (Issue API)    │
└─────────────────┘
```

## Tech Stack

| Component | Choice | Rationale |
|-----------|--------|-----------|
| Language | TypeScript | Type safety, excellent ecosystem |
| Runtime | Node.js 20+ | LTS, native fetch support |
| GitHub Client | @octokit/rest | Official SDK, fully typed |
| LLM | Claude API | Strong at structured output |
| Database | Turso (@libsql/client) | Cloud SQLite, persistent across runs |
| Config | JSON files | Easy to edit, version-controlled |
| Scheduler | GitHub Actions | Free, built-in secrets management |

## Project Structure

```
ship-digest/
├── src/
│   ├── index.ts                 # CLI entry point
│   ├── pipeline.ts              # Main orchestration
│   ├── github/
│   │   ├── client.ts            # Octokit setup
│   │   ├── pulls.ts             # Fetch merged PRs (primary)
│   │   └── releases.ts          # Fetch releases (legacy)
│   ├── linear/
│   │   └── client.ts            # Linear issue fetching
│   ├── llm/
│   │   ├── client.ts            # Anthropic SDK setup
│   │   ├── prompts.ts           # Prompt templates with filtering rules
│   │   ├── summarizer.ts        # Generate digest
│   │   └── learner.ts           # Extract new terms/modules
│   ├── slack/
│   │   ├── blocks.ts            # Block Kit formatting
│   │   └── webhook.ts           # POST to Slack
│   ├── storage/
│   │   ├── db.ts                # Turso database operations
│   │   └── context.ts           # Load product context
│   └── types/
│       ├── release.ts           # ReleaseItem interface
│       ├── digest.ts            # Digest interface
│       └── config.ts            # Config types
├── config/
│   └── product.json             # Product context (editable)
├── docs/
│   ├── PRODUCT.md               # Product specification
│   └── TECHNICAL.md             # This file
├── .env.example
├── .github/
│   └── workflows/
│       └── daily-digest.yml     # Scheduled workflow
├── package.json
└── tsconfig.json
```

## Data Models

### ReleaseItem (from merged PRs)

```typescript
interface ReleaseItem {
  id: number;
  repo: string;
  tagName: string;        // e.g., "48 PRs merged"
  name: string;
  body: string;           // Combined PR titles
  publishedAt: Date;
  htmlUrl: string;
  author: string;
  pullRequests?: {        // Merged PRs
    number: number;
    title: string;
    body: string;
    author: string;
    labels: string[];
    mergedAt: Date;
    htmlUrl: string;
  }[];
  linearIssues?: {        // Linked Linear issues
    id: string;
    identifier: string;   // e.g., "IRW-123"
    title: string;
    description: string;
    url: string;
    labels: string[];
  }[];
  detectedModules?: string[];
}
```

### Digest (generated output)

```typescript
interface Digest {
  id: string;             // UUID
  date: string;           // ISO date (YYYY-MM-DD)
  customerFacingChanges: string[];
  behaviorChanges: string[];
  talkingPoints: string[];
  releases: {
    repo: string;
    tag: string;
    url: string;
  }[];
  generatedAt: Date;
}
```

### ProductContext (from config JSON)

```typescript
interface ProductContext {
  elevatorPitch: string;
  icp: string;
  modules: {
    name: string;
    keywords: string[];
    paths: string[];
  }[];
  glossary: Record<string, string>;
  tone: {
    do: string[];
    dont: string[];
  };
}
```

## Database Schema (Turso)

```sql
CREATE TABLE digests (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  content_json TEXT NOT NULL,
  slack_ts TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE releases (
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
```

Schema is auto-initialized on first run.

## Pipeline Flow

```typescript
async function runPipeline(config: Config): Promise<void> {
  // 0. Connect to Turso database
  const db = getDb(config.tursoDbUrl, config.tursoAuthToken);
  await initializeSchema(db);

  // 1. Fetch PRs merged to main in time window
  const allPRs = await fetchMergedPRs(octokit, org, repos, since);

  if (allPRs.length === 0) {
    return; // Nothing to report
  }

  // 2. Group PRs by repo, extract Linear issue keys
  const releases = groupPRsByRepo(allPRs);

  // 3. Fetch linked Linear issues (if configured)
  for (const release of releases) {
    const issueKeys = extractIssueKeys(release.pullRequests);
    release.linearIssues = await fetchLinearIssues(issueKeys);
  }

  // 4. Load product context (static + dynamic from DB)
  const context = mergeContexts(staticContext, dynamicContext);

  // 5. Detect modules from PR content
  for (const release of releases) {
    release.detectedModules = detectModules(release, context.modules);
  }

  // 6. Generate GTM digest via Claude (filters internal changes)
  const digest = await generateDigest(releases, context);

  // 7. Post to Slack (if significant content)
  if (hasContent(digest)) {
    await postToSlack(digest, webhookUrl);
  }

  // 8. Extract learnings and save
  const learnings = await extractLearnings(releases);
  await saveLearnedTerms(db, learnings);
  await saveDigest(db, digest, releases);
}
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GITHUB_TOKEN` | Yes | GitHub PAT with `repo` and `read:org` scopes |
| `ANTHROPIC_API_KEY` | Yes | Claude API key |
| `SLACK_WEBHOOK_URL` | Yes | Slack Incoming Webhook URL |
| `GITHUB_ORG` | Yes | GitHub organization name |
| `GITHUB_REPOS` | Yes | Comma-separated repo list (or `*` for all) |
| `TURSO_DATABASE_URL` | Yes | Turso database URL |
| `TURSO_AUTH_TOKEN` | Yes | Turso auth token |
| `LINEAR_API_KEY` | No | Linear API key for issue integration |
| `DIGEST_WINDOW_HOURS` | No | Time window (default: 24) |
| `DRY_RUN` | No | Skip Slack if "true" |

## Turso Setup

1. Create account at [turso.tech](https://turso.tech)
2. Install CLI: `brew install tursodatabase/tap/turso`
3. Login: `turso auth login`
4. Create database: `turso db create ship-digest`
5. Get URL: `turso db show ship-digest --url`
6. Create token: `turso db tokens create ship-digest`

## GitHub Actions Setup

### Required Secrets

- `GH_PAT` — GitHub Personal Access Token with `repo` scope
- `ANTHROPIC_API_KEY` — Your Anthropic API key
- `SLACK_WEBHOOK_URL` — Slack Incoming Webhook URL
- `TURSO_DATABASE_URL` — Turso database URL
- `TURSO_AUTH_TOKEN` — Turso auth token

### Required Variables

- `GITHUB_ORG` — Your GitHub organization name
- `GITHUB_REPOS` — Comma-separated list of repos to track

### Schedule

Default: Weekdays at 5 PM UTC (9 AM PT / 12 PM ET)

```yaml
schedule:
  - cron: '0 17 * * 1-5'
```

### Manual Trigger

You can trigger the workflow manually with options:
- `dry_run`: Skip Slack posting (for testing)
- `window_hours`: Override the time window

## Error Handling

| Scenario | Handling |
|----------|----------|
| GitHub API rate limit | Exponential backoff, log warning |
| No releases found | Exit gracefully, no Slack post |
| Claude API error | Retry 3x with backoff, then fail |
| Slack webhook fails | Retry 3x, still save to Turso |
| Turso connection error | Fail with error message |
| Malformed release body | Skip release, log warning |

## Local Development

```bash
# Install dependencies
npm install

# Copy env example and configure
cp .env.example .env

# Run in development mode
npm run dev

# Run with dry-run (skip Slack)
DRY_RUN=true npm run dev

# Build for production
npm run build

# Run production build
npm start
```

## Testing

```bash
# Type check
npm run typecheck

# Dry run against real data
DRY_RUN=true npm run dev

# Test with shorter window
DIGEST_WINDOW_HOURS=168 DRY_RUN=true npm run dev  # Last 7 days
```

## Deployment Options

### Option 1: GitHub Actions (Recommended)

1. Push this repo to GitHub
2. Configure secrets and variables in repo settings
3. Enable the workflow

### Option 2: Self-hosted cron

```bash
# Add to crontab
0 9 * * 1-5 cd /path/to/ship-digest && npm start >> /var/log/ship-digest.log 2>&1
```

### Option 3: Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY dist ./dist
COPY config ./config
CMD ["node", "dist/index.js"]
```

Run with environment variables:
```bash
docker run -e GITHUB_TOKEN=... -e TURSO_DATABASE_URL=... ship-digest
```

## Extending

### Adding new LLM providers

1. Create new client in `src/llm/`
2. Implement the same prompt structure
3. Update `generateDigest()` to use config flag

### Multi-channel routing (v2)

1. Add channel mapping to config: module → Slack channel
2. Detect modules in each release
3. Post filtered digests to relevant channels

### Adjusting noise filtering

Edit `src/llm/prompts.ts` to add/remove patterns:
- Add terms to "MUST SKIP" list for internal changes
- Add examples to "GOOD/BAD examples" to guide Claude
- Adjust word limits in the JSON schema
