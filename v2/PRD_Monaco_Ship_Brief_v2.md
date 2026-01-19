# PRD: Monaco Ship Brief v2

## 1) Background
Today the brief is generated from PRs merged to main plus linked Linear issues on a daily cadence. Output quality is inconsistent because PR/Linear often lacks product framing and PMs don’t reliably write contextual summaries.

## 2) Goals
1. Produce a **high-quality weekly brief** that GTM teams can confidently use.
2. **"Draft First, Ask Second"**: Minimize PM workload.
3. Keep weekly generation **context-safe** by using daily extracted "Ship Items".
4. Generate **two weekly outputs**: Internal & Customer-ready.

## 3) Users & Jobs-to-be-Done
**Primary users:** Sales, CS, Support, Marketing
**Secondary users:** PMs (Reviewers)

### GTM JTBD
- “Tell customers what changed this week in clear language.”
- “Know the top 3 things worth mentioning right now.”

### PM JTBD
- “Don't nag me every day.”
- “Show me the draft, and I'll tell you if it's wrong.”

## 4) Product Experience & Workflow

### A) Daily flow (Silent)
**Purpose:** Build the backlog without noise.
1. **Ingest & Extract:** Create Ship Items from PRs.
2. **Save:** Store in DB.
3. **Silent:** No Slack posts.

### B) Weekly flow (Triage - Friday AM)
**Purpose:** Create the draft and get approval.
1. **Select:** Top 3 Highlights, Max 5 Improvements, Max 5 Fixes.
2. **Draft:** AI writes the full brief.
3. **Ask:** AI identifies *only* critical missing info for the Highlights.
4. **Post:**
   - **Main Message:** The full Draft Preview.
   - **Thread:** "⚠️ Action Required" with specific questions for PMs (if any).

### C) Weekly flow (Publish - Friday PM)
1. **Approve:** PMs review the draft in Slack.
2. **Publish:** System posts the final version to GTM channels.

## 5) Output Formats

### Internal Weekly Brief
- **Top 3 Highlights** (Deep dive: Why, Who, Talk Track)
- **Improvements** (Bullet list, Max 5)
- **Fixes** (Bullet list, Max 5)

### Customer-ready Notes
- **Highlights** (Benefit-first)
- **Improvements** (Clean bullets)
- **Fixes** (Customer-facing only)

## 6) Success Criteria
- **Zero Daily Noise**: PMs are not disturbed during the week.
- **High Completion Rate**: PMs actually answer the weekly triage questions because there are few of them (max 3-5).
- **Quality**: GTM teams trust the "Top 3" list.

## 7) Rollout Plan
**Phase 1:** Silent Daily + Weekly Triage Launch.
