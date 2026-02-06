# Ship Digest

Automated daily Slack digests that translate merged PRs into GTM-friendly summaries using Claude AI.

## The Problem

GTM teams (Sales, Marketing, Customer Success) lack visibility into what shipped. They learn about features from customers instead of proactively communicating them, leading to:

- Missed sales opportunities
- Inconsistent customer messaging
- Reactive instead of proactive communication

## The Solution

Ship Digest automatically:

1. **Fetches** PRs merged to main branch from your repos
2. **Enriches** with Linear issues for business context
3. **Summarizes** using Claude AI (filters out internal changes)
4. **Posts** a formatted digest to Slack
5. **Learns** your product terminology over time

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
SLACK_WEBHOOK_URL=https://...   # Slack Incoming Webhook (for v1 / publish)
TURSO_DATABASE_URL=libsql://... # Turso database URL
TURSO_AUTH_TOKEN=xxxx           # Turso auth token

# v2 Required (Slack Bot)
SLACK_BOT_TOKEN=xoxb-...        # Bot User OAuth Token
SHIP_APPROVALS_CHANNEL_ID=C...  # Channel ID for internal triage

# Optional
LINEAR_API_KEY=lin_api_xxxx     # Enable Linear issue integration
LINEAR_KEY_PREFIXES=IRW,UIP     # Allowed Linear prefixes for key extraction
DIGEST_WINDOW_HOURS=24          # Time window (default: 24)
ANTHROPIC_MODEL=claude-haiku-4-5-20251001 # Model override (e.g. claude-sonnet-4-5-20250929)
DRY_RUN=false                   # Skip Slack posting if true
SILENT_MODE=false               # If true, saves to DB but skips Slack (for daily_v2)
```

### 3. Customize Product Context

Edit `config/product.json` to match your product:

```json
{
  "elevatorPitch": "Brief description of your product",
  "icp": "Who your customers are",
  "modules": [
    {
      "name": "Demand Gen",
      "keywords": ["campaign", "lead"],
      "paths": ["src/marketing"]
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

## v2 Workflow (Silent Daily / Batch Weekly)

Ship Digest v2 uses a "Draft First, Ask Second" approach to minimize noise for PMs while ensuring high-quality weekly briefs.

### 1. Daily: Silent Extraction
Runs every weekday to fetch PRs, extract "Ship Items", and save them to the database.
**It does NOT post to Slack.** It just builds the backlog.

```bash
npm run daily:silent
```

### 2. Weekly: Triage (Friday Morning)
Runs once a week to:
1. Select the **Top 3 Highlights**, **5 Improvements**, and **5 Fixes**.
2. Generate a draft Weekly Brief.
3. Post the draft to `#ship-approvals`.
4. Thread specific questions *only* for the Highlights if critical info is missing.

```bash
# Preview locally
DRY_RUN=true npm run weekly:triage

# Post to Slack
npm run weekly:triage
```

### 3. Weekly: Publish (Friday Afternoon)
After PMs have replied to the thread or approved the draft:

```bash
npm run weekly:publish
```

### Slack Bot Setup
Create a Slack app with a bot user, then add these scopes:
- `chat:write`
- `channels:read`
- `channels:history` (to read PM replies)
- `groups:history`
- `im:history`
- `mpim:history`

Invite the bot to your `#ship-approvals` channel.

## Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript
npm run dev          # Run with tsx (development)
npm start            # Run compiled JS (production)
npm test             # Run unit tests (vitest)

# v2 Workflows
npm run daily:silent   # Run silent daily extraction
npm run weekly:triage  # Run weekly triage & draft
npm run weekly:publish # Publish final brief
```

## Project Structure

```
ship-digest/
├── src/
│   ├── index.ts           # Entry point
│   ├── pipeline_v2.ts     # v2 Orchestration (Agents & Workflow)
│   ├── llm/
│   │   ├── agents/        # Specialized LLM Agents
│   │   │   ├── extractor.ts  # Extracts items from PRs
│   │   │   ├── learner.ts    # Learns new terms
│   │   │   ├── selector.ts   # Selects weekly candidates
│   │   │   ├── clusterer.ts  # Groups items by product line
│   │   │   ├── drafter.ts    # Writes the brief
│   │   │   └── asker.ts      # Generates PM questions
│   │   └── client.ts      # Anthropic client
│   ├── storage/
│   │   ├── db.ts          # Turso operations
│   │   └── context.ts     # Product context
│   └── types/             # TypeScript interfaces
├── config/
│   └── product.json       # Product configuration
└── .github/
    └── workflows/         # GitHub Actions
```

## Tech Stack

- **Runtime**: Node.js 20+
- **Language**: TypeScript (ES modules)
- **Database**: Turso (libSQL)
- **LLM**: Claude API (Haiku 4.5)
- **GitHub**: Octokit
- **Linear**: Linear SDK
- **Slack**: Incoming Webhooks & Web API

## License

MIT
