# Ship Digest

A daily GTM-friendly Slack digest generator that summarizes GitHub Releases using Claude AI.

## What This Project Does

1. Fetches GitHub Releases from specified repos (last 24h)
2. Fetches PRs merged between release tags for richer context
3. Fetches linked Linear issues for business context (optional)
4. Uses Claude to generate customer-friendly summaries
5. Posts formatted digest to Slack via webhook
6. Stores history in Turso (cloud SQLite)
7. Learns new glossary terms and modules from releases

## Tech Stack

- **Language**: TypeScript (ES modules)
- **Runtime**: Node.js 20+
- **Database**: Turso (@libsql/client)
- **LLM**: Claude API (@anthropic-ai/sdk)
- **GitHub**: Octokit (@octokit/rest)
- **Linear**: Linear SDK (@linear/sdk) - optional
- **Scheduler**: GitHub Actions cron

## Project Structure

```
src/
├── index.ts          # Entry point, loads config from env
├── pipeline.ts       # Main orchestration logic
├── github/           # GitHub API - fetch releases and PRs
├── linear/           # Linear API - fetch linked issues
├── llm/              # Claude integration - generate summaries + learn
├── slack/            # Slack webhook - post messages
├── storage/          # Turso DB + product context JSON
└── types/            # TypeScript interfaces
```

## Key Files

| File | Purpose |
|------|---------|
| `src/pipeline.ts` | Main flow: fetch → enrich → summarize → learn → post → save |
| `src/github/prs.ts` | Fetch PRs merged between release tags |
| `src/github/releases.ts` | Fetch GitHub releases from org repos |
| `src/linear/client.ts` | Fetch Linear issues by identifier |
| `src/llm/prompts.ts` | Claude system/user prompts |
| `src/llm/summarizer.ts` | Calls Claude API, parses response |
| `src/llm/learner.ts` | Extracts new glossary terms and modules |
| `src/slack/blocks.ts` | Slack Block Kit message formatting |
| `src/storage/db.ts` | Turso connection, queries, batch inserts |
| `src/storage/context.ts` | Load/merge static and dynamic context |
| `config/product.json` | Product context (glossary, tone, modules) |

## Environment Variables

Required:
- `GITHUB_TOKEN` - GitHub PAT with `repo` and `pull_requests:read` scopes
- `ANTHROPIC_API_KEY` - Claude API key
- `SLACK_WEBHOOK_URL` - Slack Incoming Webhook
- `GITHUB_ORG` - GitHub organization name
- `GITHUB_REPOS` - Comma-separated repo list (or `*` for all)
- `TURSO_DATABASE_URL` - Turso database URL
- `TURSO_AUTH_TOKEN` - Turso auth token

Optional:
- `LINEAR_API_KEY` - Linear API key for issue integration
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

Four tables in Turso:
- `digests` - Generated digest JSON, date, Slack timestamp
- `releases` - Individual releases linked to digests
- `glossary` - Learned engineering → GTM term mappings
- `learned_modules` - Learned product modules with keywords

Schema auto-initializes on first run.

## Pipeline Flow

1. Connect to Turso, init schema
2. Fetch releases from GitHub (filter by `published_at`)
3. Fetch PRs merged between release tags (enrichment)
4. Fetch linked Linear issues if `LINEAR_API_KEY` set (enrichment)
5. Load product context (static from JSON + dynamic from DB)
6. Generate digest via Claude (may return empty if no significant changes)
7. If empty → exit without posting
8. Post to Slack with Block Kit formatting
9. Extract learnings (new terms/modules) from releases
10. Save digest, releases, and learnings to Turso

## Important Behaviors

- **Noise filtering**: Claude returns empty arrays for trivial releases (deps, CI, refactoring). Pipeline skips Slack post if nothing significant.
- **PR intelligence**: Even with sparse release notes, PRs between tags provide rich context for Claude.
- **Linear integration**: Links like `ENG-123` in release notes are resolved to full issue details.
- **Dynamic learning**: Claude extracts new glossary terms and modules, saved to DB for future runs.
- **Retry logic**: Claude and Slack calls retry 3x with exponential backoff.
- **Batch operations**: DB inserts are batched for efficiency.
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
