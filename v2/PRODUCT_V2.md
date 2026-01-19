# Monaco Ship Brief v2 — Product Specification (Internal)

## Summary
Ship Brief v2 produces a **weekly “what shipped” narrative** that GTM teams can confidently reuse with customers. It achieves high quality by:
- **Silent Daily extraction** into small durable Ship Items (prevents end-of-week context overload)
- **Draft First, Ask Second**: The system generates a draft first, then asks PMs for help *only* on the most important items.
- **Clustering by intent**, not PR count
- **Two weekly outputs** (internal enablement + customer-ready copy)

---

## Problem
GTM teams (Sales/CS/Support/Marketing) need a reliable weekly view of what shipped. PRs and Linear alone rarely contain enough “product framing” (value, audience, positioning). As a result:
- Weekly summaries become noisy PR logs or are missing key context
- Messaging is inconsistent across teams
- PMs are asked ad-hoc for explanations late in the week
- Trying to generate weekly notes directly from all PRs risks LLM context-window limits

---

## Goals
1. **High-quality weekly brief** that is readable and actionable (Top 3 highlights + more).
2. **Minimize PM Noise**: Don't nag PMs daily. Ask once a week, and only for what matters.
3. **Stable weekly compilation**: weekly notes are generated from Ship Items, not raw PRs.
4. **Two versions**: internal enablement brief + customer-ready release notes.
5. **Consistent Monaco voice**: naming, tone, and public-safety constraints driven by a shared context pack.

---

## Non-goals (v2)
- No lightweight feedback/eval loop (ratings, emoji polls).
- No automatic publishing without review.
- No real-time “every PR” notifications for GTM.
- No public changelog publishing system (internal-first).

---

## Users & Use cases

### Primary audience
- Sales, CS, Support, Marketing

### Secondary
- PMs (provide missing context + approve weekly drafts)

### Jobs-to-be-done
- GTM: “Tell customers what changed this week in clear language.”
- GTM: “Know the top 3 things worth mentioning right now.”
- GTM: “Have a one-liner talk track.”
- PM: “Don't spam me. Just ask me what's missing for the big stuff.”

---

## Key Definitions

### Ship Item
An atomic “publishable candidate” representing **one user-facing intent** (not one PR). Ship Items are the unit that flows through the system.

**Required fields**
- Title (customer language)
- Category: Feature / Improvement / Fix
- Module/domain
- What changed (1–2 sentences)
- Why it matters (value)
- Who it’s for (persona/segment/use-case)
- Talk track (1 line)
- Evidence links (PR + Linear)

### Intent cluster
A grouping of Ship Items/PRs that represent the same user goal or feature.

---

## Product Experience

### A) Daily flow (Silent)
**Purpose:** compress raw engineering artifacts into durable Ship Items without creating noise.

1. **Ingest** PRs + linked Linear issues for the day.
2. **Extract** Ship Items and save to DB.
3. **Learn** new terms/modules from the content.
4. **DO NOT POST** to Slack. (Silent Mode).

### B) Weekly flow (Triage & Deliverable)
**Purpose:** generate a readable weekly brief, identify critical gaps, and get PM approval in one go.

**Timing:** Friday Morning (Triage)

1. **Select & Cluster:**
   - Load all Ship Items for the week.
   - Select **Top 3 Highlights** (based on impact), **Max 5 Improvements**, **Max 5 Fixes**.
   - Cluster by Product Line (Demand Gen, Chat, etc.).

2. **Draft:**
   - Generate two drafts: Internal Enablement & Customer-Ready.

3. **Ask (Targeted):**
   - Analyze the **Top 3 Highlights**.
   - If critical context (Why it matters, Who it's for) is missing, formulate specific questions.

4. **Post to #ship-approvals:**
   - Post the full Draft Preview.
   - Thread: "⚠️ **Action Required**" with the specific questions for the highlights.
   - PMs reply to the thread to fill in gaps or edit the draft.

5. **Publish:**
   - After PM approval/edits, publish the Internal Weekly Brief to the GTM channel(s).

---

## Output Templates

### Internal Weekly Brief (Top 3 + More)
**Shipped This Week (Week of MMM DD)**

**Top 3 Highlights**
1) **Headline** — 2–3 sentence summary
   - Why it matters
   - Who it’s for
   - Talk track
   - Links (PR/Linear/docs)

2) ...

3) ...

**More Improvements** (Max 5)
- grouped by Product Line
- bullets: what changed + short why + link

**More Fixes** (Max 5)
- customer-noticeable fixes only

**Notes for GTM** (optional)
- Only include if it materially changes how GTM should communicate.

> No standalone “Behavior Changes” section.

### Customer-ready Weekly Release Notes
**What’s New This Week**

**Highlights**
- 3 highlight bullets in customer language, benefit-first

**Improvements**
- short bullets (no internal jargon)

**Fixes**
- short bullets (“Fixed an issue where…”)

---

## Review & Governance
- **Draft First**: PMs see the draft *before* they are asked to do work.
- **Full review required**: The draft is just a proposal. PMs own the final message.
- **Exception handling**: If the AI misses a big item, PMs can reply "Missing: [Item Name]" to the thread, and the system (in future v2.1) could pick it up. For now, they can just edit the text.

---

## Rollout Plan
**Phase 1:** Silent Daily + Weekly Triage Launch.
