# Global Ship Digest - Product Specification

## Problem Statement

GTM teams (Sales, Marketing, Customer Success) lack visibility into what shipped to production. They often learn about new features from customers or discover changes accidentally, leading to:

- Missed sales opportunities when new features aren't mentioned
- Inconsistent customer messaging across teams
- Customer confusion when behavior changes unexpectedly
- Reactive rather than proactive customer communication

## Solution

An automated daily Slack digest that translates GitHub Releases into GTM-friendly language, providing:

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

1. A **GitHub Release is published** (not draft)
2. The `published_at` timestamp falls within the digest window (default: last 24 hours)

This approach ensures:
- Clear, auditable source of truth
- Alignment with engineering's release process
- No manual tracking required

## Daily Digest Format

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚀 Shipped Today (Jan 7, 2026)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📦 Customer-Facing Changes
• Users can now export reports to PDF format
• Dashboard loading time improved by 40%
• New "Quick Actions" menu in the toolbar

⚠️ Behavior Changes
• CSV exports now include headers by default
• Session timeout extended from 30min to 2hr

💬 Talking Points
• "We just shipped PDF exports - great for
   customers who share reports with stakeholders"
• "Performance improvements mean faster workflows"

🔗 Release Details
• billing-service v2.4.0 → [View Release]
• dashboard v1.12.0 → [View Release]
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

## Out of Scope (v1)

The following are explicitly **not** included in v1:

- Linear/Jira issue integration
- PR-level detail and commit history
- Real-time notifications (webhook-triggered)
- Multi-channel routing (different digests per team)
- Feedback capture automation from Slack reactions
- Historical search and embedding-based recall

These may be considered for v2 based on adoption and feedback.

## Getting Started

1. Add the Slack webhook URL for your desired channel
2. Configure which GitHub repos to track
3. Update `config/product.json` with your product context
4. Run the digest manually to test, then enable scheduled runs

## Feedback

To improve digest quality:
- Reply in the Slack thread with corrections or suggestions
- Update the glossary in `config/product.json` when terms are mis-translated
- Add new modules as your product grows
