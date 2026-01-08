# Ship Digest

Automated daily Slack digests that translate GitHub releases into GTM-friendly summaries using Claude AI.

## The Problem

GTM teams (Sales, Marketing, Customer Success) lack visibility into what shipped. They learn about features from customers instead of proactively communicating them, leading to:

- Missed sales opportunities
- Inconsistent customer messaging
- Reactive instead of proactive communication

## The Solution

Ship Digest automatically:

1. **Fetches** GitHub releases from your repos
2. **Enriches** with PR details and Linear issues for context
3. **Summarizes** using Claude AI in customer-friendly language
4. **Posts** a formatted digest to Slack
5. **Learns** your product terminology over time

## Example Output

```
Shipped Today (Jan 7, 2026)

Customer-Facing Changes
• Users can now export reports to PDF format
• Dashboard loading time improved by 40%
• New "Quick Actions" menu in the toolbar

Behavior Changes
• CSV exports now include headers by default

Talking Points
> "We just shipped PDF exports - great for customers
   who share reports with stakeholders"

Feature Areas: Billing, Dashboard

─────────────────────────────────────
3 releases analyzed
```

## Quick Start

### 1. Clone and Install

```bash
git clone https://github.com/your-org/ship-digest.git
cd ship-digest
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
# Required
GITHUB_TOKEN=ghp_xxxx           # PAT with repo scope
GITHUB_ORG=your-org             # GitHub organization
GITHUB_REPOS=repo1,repo2        # Comma-separated, or * for all
ANTHROPIC_API_KEY=sk-ant-xxxx   # Claude API key
SLACK_WEBHOOK_URL=https://...   # Slack Incoming Webhook
TURSO_DATABASE_URL=libsql://... # Turso database URL
TURSO_AUTH_TOKEN=xxxx           # Turso auth token

# Optional
LINEAR_API_KEY=lin_api_xxxx     # Enable Linear issue integration
DIGEST_WINDOW_HOURS=24          # Time window (default: 24)
DRY_RUN=false                   # Skip Slack posting if true
```

### 3. Customize Product Context

Edit `config/product.json` to match your product:

```json
{
  "elevatorPitch": "Brief description of your product",
  "icp": "Who your customers are",
  "modules": [
    {
      "name": "Billing",
      "keywords": ["billing", "payment", "invoice"],
      "paths": ["src/billing"]
    }
  ],
  "glossary": {
    "tenant": "workspace",
    "ACL": "permissions"
  },
  "tone": {
    "do": ["Use active voice", "Focus on benefits"],
    "dont": ["Use jargon", "Be vague"]
  }
}
```

### 4. Test Locally

```bash
# Dry run (no Slack post)
DRY_RUN=true npm run dev

# Test with longer window
DRY_RUN=true DIGEST_WINDOW_HOURS=168 npm run dev
```

### 5. Deploy

Set up GitHub Actions (see [Deployment](#deployment)) or run on any scheduler.

## Features

### PR Intelligence

Even when release notes are sparse, Ship Digest fetches all PRs merged between release tags to give Claude rich context about what actually changed.

```
Release v1.2.0 (empty notes)
  ↓
PRs fetched: 15 PRs since v1.1.0
  - PR #234: Add PDF export button
  - PR #235: Optimize dashboard queries
  - PR #236: Fix timezone bug in reports
  ↓
Claude generates meaningful summary
```

### Linear Integration

Issue keys like `ENG-123` in release notes or PR descriptions are automatically resolved to full Linear issue details, providing business context for technical changes.

```env
LINEAR_API_KEY=lin_api_xxxx
```

### Module Detection

Automatically tags releases with product areas based on keywords and file paths. Helps GTM teams understand which parts of the product changed.

### Dynamic Learning

Claude extracts new terminology and product modules from releases. These learnings are saved to the database and used in future digests, improving quality over time.

### Noise Filtering

Claude intelligently filters out noise:
- Dependency updates
- CI/CD changes
- Internal refactoring
- Minor bug fixes users won't notice

If a release has no customer-facing changes, the digest is skipped entirely.

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   GitHub    │     │   Linear    │     │   Claude    │
│  Releases   │     │   Issues    │     │     AI      │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │
       └───────────┬───────┴───────────────────┘
                   │
                   ▼
          ┌────────────────┐
          │    Pipeline    │
          │  (orchestrate) │
          └───────┬────────┘
                  │
       ┌──────────┼──────────┐
       │          │          │
       ▼          ▼          ▼
   ┌───────┐  ┌───────┐  ┌───────┐
   │ Slack │  │ Turso │  │ Learn │
   │ Post  │  │  Save │  │ Terms │
   └───────┘  └───────┘  └───────┘
```

### Pipeline Flow

1. Connect to Turso database
2. Fetch releases from GitHub (filter by `published_at`)
3. Fetch PRs merged between release tags
4. Fetch linked Linear issues (if configured)
5. Load product context (static JSON + learned terms from DB)
6. Detect modules in releases
7. Generate digest via Claude
8. Post to Slack (unless dry run or empty)
9. Extract new learnings from releases
10. Save digest and learnings to database

## Configuration

### Product Context (`config/product.json`)

| Field | Purpose | Example |
|-------|---------|---------|
| `elevatorPitch` | Ground summaries in product value | "We help teams collaborate on data" |
| `icp` | Focus on relevant use cases | "Mid-market B2B SaaS" |
| `modules` | Map code areas to features | `billing/` → "Billing" |
| `glossary` | Engineering → GTM terms | `tenant` → "workspace" |
| `tone.do` | Voice guidelines | "Use active voice" |
| `tone.dont` | Anti-patterns | "Don't use jargon" |

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GITHUB_TOKEN` | Yes | GitHub PAT with `repo` scope |
| `GITHUB_ORG` | Yes | GitHub organization name |
| `GITHUB_REPOS` | Yes | Comma-separated repos or `*` for all |
| `ANTHROPIC_API_KEY` | Yes | Claude API key |
| `SLACK_WEBHOOK_URL` | Yes | Slack Incoming Webhook URL |
| `TURSO_DATABASE_URL` | Yes | Turso database URL |
| `TURSO_AUTH_TOKEN` | Yes | Turso authentication token |
| `LINEAR_API_KEY` | No | Linear API key for issue integration |
| `DIGEST_WINDOW_HOURS` | No | Hours to look back (default: 24) |
| `DRY_RUN` | No | Skip Slack post if "true" |

## Database

Ship Digest uses [Turso](https://turso.tech) (cloud SQLite) for persistence.

### Schema

```sql
-- Generated digests
digests (id, date, content_json, slack_ts, created_at)

-- Individual releases with enrichment data
releases (id, digest_id, repo, tag, name, body, published_at, html_url, extras_json)

-- Learned engineering → GTM terms
glossary (id, eng_term, gtm_term)

-- Learned product modules
learned_modules (id, name, keywords)
```

Schema auto-initializes on first run.

### Audit Trail

The `extras_json` column stores enrichment data for debugging:
- PRs merged between tags
- Linked Linear issues
- Detected modules
- Previous tag reference

## Deployment

### GitHub Actions (Recommended)

Create `.github/workflows/daily-digest.yml`:

```yaml
name: Daily Ship Digest

on:
  schedule:
    - cron: '0 17 * * 1-5'  # Weekdays 5 PM UTC (9 AM PT)
  workflow_dispatch:         # Manual trigger

jobs:
  digest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run build
      - run: npm start
        env:
          GITHUB_TOKEN: ${{ secrets.GH_PAT }}
          GITHUB_ORG: ${{ vars.GITHUB_ORG }}
          GITHUB_REPOS: ${{ vars.GITHUB_REPOS }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
          TURSO_DATABASE_URL: ${{ secrets.TURSO_DATABASE_URL }}
          TURSO_AUTH_TOKEN: ${{ secrets.TURSO_AUTH_TOKEN }}
          LINEAR_API_KEY: ${{ secrets.LINEAR_API_KEY }}
```

### Required GitHub Secrets

- `GH_PAT` - GitHub Personal Access Token
- `ANTHROPIC_API_KEY` - Claude API key
- `SLACK_WEBHOOK_URL` - Slack webhook
- `TURSO_DATABASE_URL` - Turso URL
- `TURSO_AUTH_TOKEN` - Turso token
- `LINEAR_API_KEY` - (Optional) Linear API key

### Required GitHub Variables

- `GITHUB_ORG` - Your GitHub organization
- `GITHUB_REPOS` - Repos to track (or `*`)

## Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript
npm run dev          # Run with tsx (development)
npm start            # Run compiled JS (production)
npm run typecheck    # Type check without emitting
```

## Project Structure

```
ship-digest/
├── src/
│   ├── index.ts           # Entry point
│   ├── pipeline.ts        # Main orchestration
│   ├── github/
│   │   ├── releases.ts    # Fetch releases
│   │   └── prs.ts         # Fetch PRs between tags
│   ├── linear/
│   │   └── client.ts      # Linear issue fetching
│   ├── llm/
│   │   ├── summarizer.ts  # Generate digest
│   │   ├── learner.ts     # Extract learnings
│   │   └── prompts.ts     # Claude prompts
│   ├── slack/
│   │   ├── webhook.ts     # Post to Slack
│   │   └── blocks.ts      # Block Kit formatting
│   ├── storage/
│   │   ├── db.ts          # Turso operations
│   │   └── context.ts     # Product context
│   └── types/             # TypeScript interfaces
├── config/
│   └── product.json       # Product configuration
├── .github/
│   └── workflows/         # GitHub Actions
└── docs/
    └── PRODUCT.md         # Product specification
```

## Tech Stack

- **Runtime**: Node.js 20+
- **Language**: TypeScript (ES modules)
- **Database**: Turso (libSQL)
- **LLM**: Claude API (Haiku 4.5)
- **GitHub**: Octokit
- **Linear**: Linear SDK
- **Slack**: Incoming Webhooks

## License

MIT
