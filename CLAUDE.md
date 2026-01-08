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
| `src/pipeline.ts` | Main flow: fetch PRs → enrich → summarize → learn → post → save |
| `src/github/pulls.ts` | Fetch PRs merged to default branch |
| `src/github/releases.ts` | Fetch GitHub releases (legacy, not primary) |
| `src/linear/client.ts` | Fetch Linear issues by identifier (e.g., IRW-123) |
| `src/llm/prompts.ts` | Claude system/user prompts with filtering rules |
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
2. Fetch PRs merged to main in time window (default 24h)
3. Group PRs by repo, extract Linear issue keys from PR titles/bodies
4. Fetch linked Linear issues if `LINEAR_API_KEY` set
5. Load product context (static from JSON + dynamic from DB)
6. Detect modules from PR content
7. Generate digest via Claude (filters out internal changes)
8. If empty → exit without posting
9. Post to Slack with Block Kit formatting
10. Extract learnings (new terms/modules) from PRs
11. Save digest and learnings to Turso

## Important Behaviors

- **Noise filtering**: Claude filters out internal PRs and returns empty arrays if nothing customer-facing. Pipeline skips Slack post if nothing significant.
- **Linear integration**: Issue keys like `IRW-123` in PR titles/bodies are resolved to full Linear issue details.
- **Dynamic learning**: Claude extracts new glossary terms and modules, saved to DB for future runs.
- **Retry logic**: Claude and Slack calls retry 3x with exponential backoff.
- **Batch operations**: DB inserts are batched for efficiency.
- **Dry run**: Set `DRY_RUN=true` to test without posting to Slack.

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

Primary: GitHub Actions (`.github/workflows/daily-digest.yml`)
- Runs weekdays at 5 PM UTC (9 AM PT)
- Manual trigger via `workflow_dispatch`

Secrets needed in GitHub:
- `GH_PAT`, `ANTHROPIC_API_KEY`, `SLACK_WEBHOOK_URL`
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`

Variables needed:
- `GITHUB_ORG`, `GITHUB_REPOS`
