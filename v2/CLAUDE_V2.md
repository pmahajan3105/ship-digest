# Ship Brief v2 (Internal)

This repo generates **internal ship communication** for Monaco: a weekly enablement brief for Sales/CS/Support/Marketing, plus a customer‑ready version. It is powered by a daily ingestion + extraction workflow that prevents context-window blowups and improves quality via a PM clarification loop.

---

## What v2 does (at a glance)

### Daily (mostly silent)
1. **Ingest**: Collect PRs merged to `main` in the configured window and enrich with linked Linear issues.
2. **Extract**: Convert raw PR/Linear signal into **Ship Items** (small, durable, publishable candidates).
3. **Clarify (only when needed)**: If the system can’t confidently describe user impact, it posts a thread in **`#ship-approvals`** with 4–5 standardized questions for the owning PM.
4. **Persist**: Store Ship Items and clarification answers for weekly compilation.

### Weekly (the deliverable)
5. **Cluster by intent**: Combine multiple PRs/tickets into one user-facing “thing shipped” (not PR count).
6. **Draft two outputs**:
   - **Internal Weekly Brief** (enablement)
   - **Customer‑ready Weekly Release Notes** (public-safe copy)
7. **Full review** in `#ship-approvals` before anything is posted to the GTM channel(s).

> **No standalone “Behavior Changes” section** in v2. If a change is a true heads‑up, it becomes a short “Heads‑up” line under the relevant item.

---

## Key Concepts

### Ship Item
The atomic unit of communication. A Ship Item represents **one user-facing intent** (e.g., “New billing export”), even if it took 8 PRs.

Required fields:
- Title (customer language)
- Category: Feature / Improvement / Fix
- Module / domain
- What changed (1–2 sentences)
- Why it matters (value)
- Who it’s for (persona/segment/use-case)
- Talk track (1 line)
- Evidence links (PR + Linear)
- Confidence + missing fields

### Monaco context pack
A shared context bundle used by all agents:
- Canonical feature/module names
- Product elevator pitch + ICP
- Glossary + “customer-safe” vocabulary
- “Never say” rules (internal codenames, infra details, unconfirmed rollout claims)
- Tone/voice examples for internal vs customer-ready outputs

---

## Slack surfaces

### `#ship-approvals` (PM clarifications + weekly review)
All clarification threads and weekly drafts land here.

**Standard clarification questions (always the same):**
1) One sentence: what changed for the user?
2) Who is this for? (persona/segment/use-case)
3) Why does it matter? (value / problem solved)
4) What should GTM say? (one-liner talk track)
5) Availability / rollout / docs? (GA? limited? links/screenshots)

### GTM distribution channel(s)
Only receives the approved **Internal Weekly Brief** (and optionally the customer‑ready draft if you choose).

---

## Auto-learning loop (v2)

v1 learned glossary terms and modules from observed content. v2 keeps that, and expands learning in a safer way:

**What we learn**
- Canonical naming: “feature X should be called Y”
- Synonyms and glossary entries (internal term → customer-friendly term)
- Module mapping improvements (paths/labels → module)
- Reusable talk-track phrasing approved by PMs

**Where it learns from**
- PM clarification answers (high-quality, explicit product intent)
- Approved weekly edits (final reviewed copy)
- Explicit “add to glossary” signals (optional)

**Guardrails**
- Do not learn rollout claims unless PM explicitly confirms them.
- Keep internal vs customer vocabulary separate.
- Don’t auto-learn from raw PR diffs; prefer PM-confirmed context.

---

## Operating principles (quality rules)

- If “why it matters” is missing → ask PM, do not guess.
- If availability/rollout is unclear → omit from customer-ready copy and ask PM.
- Cluster by intent → “one feature shipped” rather than “many PRs shipped”.
- Customer-ready output must be public-safe: no internal codenames, no infra details, no invented claims.

---

## Outputs

### Internal Weekly Brief (Top 3 + More)
- Top 3 Highlights
- More Improvements
- More Fixes
- Optional short “Notes for GTM” (only if meaningful)

### Customer-ready Weekly Release Notes
- Highlights (Top 3)
- Improvements
- Fixes

---

## What’s next
- Keep full review initially. Once trust is high, consider reducing review burden (out of scope for v2).
