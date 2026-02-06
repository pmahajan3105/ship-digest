# Ship Digest

A daily GTM-friendly Slack digest generator that summarizes merged PRs using Claude AI.

## What This Project Does

1. Fetches PRs merged to main branch (last 24h by default)
2. Extracts Linear issue keys from PR titles/bodies for business context
3. Uses Claude to generate customer-friendly summaries (filters out internal changes)
4. Posts formatted digest to Slack via webhook
5. Stores history in Turso (cloud SQLite)
6. Learns new glossary terms and modules from PRs

## Current Configuration

- **GitHub Org**: monacoinc
- **Primary Repo**: monaco
- **Linear Integration**: Enabled (IRW-* issue keys)
- **Slack Format**: "Shipped Yesterday (Jan 7, 2026)" with bullets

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
├── pipeline.ts       # RUN_MODE dispatcher
├── pipeline_v2.ts    # v2 orchestration (daily/weekly/publish)
├── pipeline/         # Pure helper logic (selection/filtering/scoring)
├── github/           # GitHub API - fetch releases and PRs
├── linear/           # Linear API - fetch linked issues
├── llm/              # Claude integration - multi-agent extraction/selection/drafting
├── slack/            # Slack webhook - post messages
├── storage/          # Turso DB + product context JSON
└── types/            # TypeScript interfaces
```

## Key Files

| File | Purpose |
|------|---------|
| `src/pipeline.ts` | RUN_MODE dispatcher for v2 flows |
| `src/pipeline_v2.ts` | Daily extraction, weekly triage, weekly publish |
| `src/pipeline/helpers.ts` | Customer-facing filter and selection/scoring helpers |
| `src/github/pulls.ts` | Fetch PRs merged to default branch |
| `src/linear/client.ts` | Fetch Linear issues by identifier (e.g., IRW-123) |
| `src/llm/agents/*.ts` | v2 agent prompts + parsing (extractor, learner, selector, clusterer, drafter, asker) |
| `src/llm/utils.ts` | Shared LLM retry + JSON parsing/repair helpers |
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
npm test             # Run unit tests (vitest)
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

## Pipeline Flow (v2)

1. `daily_v2`: fetch merged PRs, extract Ship Items, persist to Turso (silent by default)
2. `weekly_v2`: load items in window, select top candidates, cluster modules, draft weekly brief, optionally post triage to Slack
3. `publish_v2`: publish approved weekly brief to Slack and mark as published

## Important Behaviors

- **Noise filtering**: deterministic keyword filtering runs before extraction.
- **Linear integration**: issue keys (prefix-filtered) are resolved to full Linear issue details.
- **Dynamic learning**: daily learning agent extracts glossary/module hints into DB.
- **Retry logic**: LLM calls retry with exponential backoff; Slack webhook posting retries 3x.
- **Batch operations**: DB inserts are batched for efficiency.
- **Dry run**: set `DRY_RUN=true` to preview without posting.

## Prompt Filtering Rules

The prompt in `src/llm/prompts.ts` has explicit rules to filter internal changes:

**SKIP these PR patterns:**
- Monitoring: datadog, source map, RUM, APM, sentry, logging, metrics
- Infrastructure: WAF, CloudFront, CDN, Lambda, S3, terraform
- Auth internals: auth0, cookie, session, token
- Performance: async DB, query planner, concurrency, cache
- AI/ML backend: bump prompt version, detector version, model version
- Data backend: WorldDB, firmographic, enrichment, email verification
- DevOps: chore:, deployment, staging config, CI/CD
- Code quality: refactor:, cleanup, cln:, remove unused
- Security patches: vulnerability, CVE, patch
- UI internals: component, layout, toolbar, PageBody, padding

**INCLUDE these:**
- New UI features, buttons, columns users interact with
- Behavior changes users would notice (defaults changed, UI moved)
- Bulk actions (delete, update) users can perform

**Output limits:**
- Max 5 items per section
- Max 15 words per bullet (20 for talking points)
- No duplicates across sections

## Deployment

GitHub Actions:
- `.github/workflows/daily-digest.yml` (daily silent extraction)
- `.github/workflows/weekly-triage.yml` (weekly triage draft)
- `.github/workflows/weekly-publish.yml` (manual publish by release id)

Secrets needed in GitHub:
- `GH_PAT`, `ANTHROPIC_API_KEY`, `SLACK_WEBHOOK_URL`
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`

Variables needed:
- `GITHUB_ORG`, `GITHUB_REPOS`
