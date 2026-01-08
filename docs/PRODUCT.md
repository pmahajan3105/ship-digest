# Global Ship Digest - Product Specification

## Problem Statement

GTM teams (Sales, Marketing, Customer Success) lack visibility into what shipped to production. They often learn about new features from customers or discover changes accidentally, leading to:

- Missed sales opportunities when new features aren't mentioned
- Inconsistent customer messaging across teams
- Customer confusion when behavior changes unexpectedly
- Reactive rather than proactive customer communication

## Solution

An automated daily Slack digest that translates merged PRs into GTM-friendly language, providing:

- **What shipped** — in customer terms, not engineering jargon
- **Why it matters** — customer benefits and use cases
- **Suggested talking points** — ready-to-use conversation starters

## User Personas

| Persona | Need |
|---------|------|
| **Sales Rep** | Know what to mention in prospect calls today |
| **CSM** | Proactively inform customers about relevant features |
| **Product Marketer** | Track launches for content planning and campaigns |
| **Support** | Anticipate questions about new functionality |

## Definition of "Shipped"

A change is considered shipped when:

1. A **PR is merged to main branch**
2. The `merged_at` timestamp falls within the digest window (default: last 24 hours)

This approach ensures:
- Clear, auditable source of truth
- Works without formal release tags
- Captures all changes merged to production

## Daily Digest Format

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Shipped Yesterday (Jan 7, 2026)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Customer-Facing Changes
• Bulk delete contacts from table
• LinkedIn profile visible in conversation details
• Opportunity Owner field label clarified

Behavior Changes
• Default contact list sort order updated
• Home page shows stale opportunities first

Suggested Talking Points
• Manage multiple contacts faster with bulk delete actions
• View LinkedIn profiles directly in conversations for richer context

─────────────────────────────────────
48 PRs analyzed
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Product Context Store

To generate relevant, on-brand summaries, the system maintains editable context:

| Context Type | Purpose | Example |
|--------------|---------|---------|
| **Elevator Pitch** | Ground summaries in product value | "We help teams collaborate on data analysis" |
| **ICP** | Focus on relevant use cases | "Mid-market B2B SaaS companies" |
| **Module Map** | Translate code areas to features | `billing/` → "Billing & Subscriptions" |
| **Glossary** | Convert eng terms to GTM terms | `tenant` → "workspace", `ACL` → "permissions" |
| **Tone Guidelines** | Ensure consistent voice | Do: "enables", Don't: "allows users to" |

Product and PM can update `config/product.json` to improve summary quality over time.

## Success Metrics

| Metric | Description | Target |
|--------|-------------|--------|
| **Adoption** | % of GTM team members in the digest channel | >80% |
| **Engagement** | Slack reactions/replies per digest | >5 per week |
| **Coverage** | % of customer-facing releases included | 100% |
| **Accuracy** | Feedback score on summary quality | >4/5 |

## Now Included (v1.1)

The following features have been added:

- **PR-based tracking** - Tracks PRs merged to main instead of GitHub Releases
- **Linear issue integration** - Links like `IRW-123` in PR titles/bodies are resolved to full issue details
- **Smart noise filtering** - Explicit patterns to filter out internal changes (datadog, WAF, auth0, etc.)
- **Dynamic learning** - System learns new glossary terms and modules from PRs
- **Output limits** - Max 5 items per section, 15-20 words per bullet, no duplicates

## Out of Scope (v1)

The following are explicitly **not** included in v1:

- Jira issue integration
- Real-time notifications (webhook-triggered)
- Multi-channel routing (different digests per team)
- Feedback capture automation from Slack reactions
- Historical search and embedding-based recall

These may be considered for v2 based on adoption and feedback.

## Getting Started

1. Add the Slack webhook URL for your desired channel
2. Configure which GitHub repos to track
3. Ensure GitHub token has `repo` and `pull_requests:read` scopes
4. (Optional) Add `LINEAR_API_KEY` to enable Linear issue integration
5. Update `config/product.json` with your product context
6. Run the digest manually to test, then enable scheduled runs

## Feedback

To improve digest quality:
- Reply in the Slack thread with corrections or suggestions
- Update the glossary in `config/product.json` when terms are mis-translated
- Add new modules as your product grows
