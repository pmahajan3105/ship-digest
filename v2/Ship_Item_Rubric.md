# Ship Item Rubric

## What is a Ship Item?
A **Ship Item** is a *user-meaningful* change that a customer (or GTM teammate) would describe as “a thing that shipped,” regardless of how many PRs it took.

A Ship Item must be expressible as:
- **What changed** (in customer language)
- **Why it matters** (value/outcome)
- **Who it’s for** (persona/segment/use-case)

If any of those are missing, the item becomes **NEEDS_PM** and triggers the standardized PM clarification questions.

---

## Categories
Ship Items are categorized into exactly one of the following:

### A) Feature
**Definition:** Net-new capability, new workflow, or major expansion of functionality that enables a *new job-to-be-done* or materially changes what a user can do.

**Counts as Feature when:**
- New user-facing surface (new page, new action, new API endpoint customers use)
- New workflow step or automation that didn’t exist before
- New integration customers can connect/use
- New permission/role capability that unlocks new usage patterns
- Major expansion that changes scope (not just usability polish)

**Examples:**
- “New export to CSV for invoices”
- “Users can assign owners to projects”
- “New Slack notifications integration”
- “Added role-based access controls for billing settings”

### B) Improvement
**Definition:** Existing capability gets better: faster, easier, clearer, more powerful, or more configurable—*without being primarily framed as a defect fix*.

**Counts as Improvement when:**
- UX simplification or clarity improvements
- Performance improvements that users feel (faster loads, smoother workflows)
- Expanded limits/capacity (higher thresholds, more filters)
- Better defaults, smarter suggestions, improved onboarding
- Additional options in an existing feature (not a new net-new area)

**Examples:**
- “Faster search results in the Inbox”
- “More filtering options for reports”
- “Improved onboarding guidance for first-time users”
- “Simplified setup for integrations”

### C) Fix
**Definition:** Corrects unintended behavior, bugs, regressions, reliability issues, or incorrect output.

**Counts as Fix when:**
- Bug affecting correctness
- Regressions
- Error states
- Permission/edge-case misbehavior
- Reliability issues (timeouts, crashes, stuck states)—describe the *symptom* in plain language

**Examples:**
- “Fixed an issue where exports sometimes failed for large datasets”
- “Resolved a bug causing incorrect totals in invoices”
- “Improved reliability of notifications delivery”

---

## Exclusions (don’t create Ship Items by default)
These should be **SKIPPED** unless a PM explicitly marks them customer-relevant.

**Always exclude (internal-only):**
- Refactors, code cleanup, dependency bumps
- Tests, linting, CI tweaks
- Internal dashboards/tools
- Logging/observability changes
- Infrastructure migrations with no user impact
- “Prep work” / scaffolding for future releases
- Documentation-only changes (unless it’s a major new doc for users)
- “Chore” PRs unless they resolve a user-facing issue

**Exclude unless proven customer-visible:**
- Performance improvements with no clear user-visible outcome (needs PM confirmation)
- Vague “improved stability” with no described symptom (needs specifics)
- Changes behind a flag where availability/rollout is unknown (needs PM confirmation)

---

## Classification decision rules
1) **Is it user-facing?**
- If not user-facing → **SKIP** (unless PM says otherwise)
- If user-facing → continue

2) **Is it net-new capability or a new workflow?**
- Yes → **Feature**
- No → continue

3) **Is it correcting unintended behavior?**
- Yes → **Fix**
- No → **Improvement**

4) **Is it too small/noisy to mention?**
Skip if all are true:
- No meaningful user outcome
- No GTM relevance
- “Why it matters” can’t be stated
- No evidence of customer-visible impact

---

## Ship Item completeness gate
A Ship Item is **READY** only if it has:
- Title (customer language)
- Category (Feature/Improvement/Fix)
- What changed (1–2 sentences)
- Why it matters (value)
- Who it’s for (segment/persona/use-case)
- Talk track (1 line)
- Evidence links (PR + Linear)

If missing **Why / Who / Talk track / Availability**, mark **NEEDS_PM** and ask the standardized 5 questions.

---

## Clustering rubric (intent-based)
Multiple PRs should cluster into a single Ship Item if they share the same **user intent**:
- Same Linear epic/parent/project, or
- Same feature name / UI surface, or
- Same user goal (“make invoicing faster”), or
- Fallback: same module + semantically similar titles

**Anti-pattern:** “8 PRs = 8 bullets.”

**Correct:** “1 feature shipped,” optionally with a small “Includes:” list if it improves clarity.
