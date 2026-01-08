# Ship Digest

A daily GTM-friendly Slack digest generator that summarizes GitHub Releases using Claude AI.

## What This Project Does

1. Fetches GitHub Releases from specified repos (last 24h)
2. Uses Claude to generate customer-friendly summaries
3. Posts formatted digest to Slack via webhook
4. Stores history in Turso (cloud SQLite)

## Tech Stack

- **Language**: TypeScript (ES modules)
- **Runtime**: Node.js 20+
- **Database**: Turso (@libsql/client)
- **LLM**: Claude API (@anthropic-ai/sdk)
- **GitHub**: Octokit (@octokit/rest)
- **Scheduler**: GitHub Actions cron

## Project Structure

```
src/
├── index.ts          # Entry point, loads config from env
├── pipeline.ts       # Main orchestration logic
├── github/           # GitHub API - fetch releases
├── llm/              # Claude integration - generate summaries
├── slack/            # Slack webhook - post messages
├── storage/          # Turso DB + product context JSON
└── types/            # TypeScript interfaces
```

## Key Files

| File | Purpose |
|------|---------|
| `src/pipeline.ts` | Main flow: fetch → summarize → post → save |
| `src/llm/prompts.ts` | Claude system/user prompts |
| `src/llm/summarizer.ts` | Calls Claude API, parses response |
| `src/slack/blocks.ts` | Slack Block Kit message formatting |
| `src/storage/db.ts` | Turso connection and queries |
| `config/product.json` | Product context (glossary, tone, modules) |

## Environment Variables

Required:
- `GITHUB_TOKEN` - GitHub PAT with `repo` scope
- `ANTHROPIC_API_KEY` - Claude API key
- `SLACK_WEBHOOK_URL` - Slack Incoming Webhook
- `GITHUB_ORG` - GitHub organization name
- `GITHUB_REPOS` - Comma-separated repo list (or `*` for all)
- `TURSO_DATABASE_URL` - Turso database URL
- `TURSO_AUTH_TOKEN` - Turso auth token

Optional:
- `DIGEST_WINDOW_HOURS` - Time window (default: 24)
- `DRY_RUN` - Skip Slack posting if "true"

## Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript
npm run dev          # Run with tsx (development)
npm start            # Run compiled JS (production)
npm run typecheck    # Type check without emitting
```

## Testing Locally

```bash
cp .env.example .env
# Fill in credentials

DRY_RUN=true npm run dev                    # Skip Slack
DIGEST_WINDOW_HOURS=168 npm run dev         # Last 7 days
```

## Code Conventions

- ES modules with `.js` extensions in imports
- Async/await for all I/O operations
- Types in `src/types/`, re-exported via index.ts
- No default exports, use named exports
- Console.log for pipeline status output

## Database Schema

Two tables in Turso:
- `digests` - Generated digest JSON, date, Slack timestamp
- `releases` - Individual releases linked to digests

Schema auto-initializes on first run.

## Pipeline Flow

1. Connect to Turso, init schema
2. Fetch releases from GitHub (filter by `published_at`)
3. Load product context from `config/product.json`
4. Generate digest via Claude (may return empty if no significant changes)
5. If empty → exit without posting
6. Post to Slack with Block Kit formatting
7. Save digest + releases to Turso

## Important Behaviors

- **Noise filtering**: Claude returns empty arrays for trivial releases (deps, CI, refactoring). Pipeline skips Slack post if nothing significant.
- **Retry logic**: Claude and Slack calls retry 3x with exponential backoff.
- **Dry run**: Set `DRY_RUN=true` to test without posting to Slack.

## Deployment

Primary: GitHub Actions (`.github/workflows/daily-digest.yml`)
- Runs weekdays at 5 PM UTC (9 AM PT)
- Manual trigger via `workflow_dispatch`

Secrets needed in GitHub:
- `GH_PAT`, `ANTHROPIC_API_KEY`, `SLACK_WEBHOOK_URL`
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`

Variables needed:
- `GITHUB_ORG`, `GITHUB_REPOS`
