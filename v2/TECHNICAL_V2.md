# Monaco Ship Brief v2 — Technical Specification (Internal)

> This doc describes the v2 system design at the level needed to implement it. It avoids code-level detail and focuses on responsibilities, interfaces, and data contracts.

---

## Architecture Overview (v2)

**Core idea:** "Silent Daily, Batch Weekly". Build a backlog silently, then triage and draft once a week.

### Daily (pipeline: `daily_v2`)
1) Ingest PRs merged to main (time window) + enrich with linked Linear issues.
2) Load Monaco context pack (static + learned).
3) Detect module/domain.
4) **Extractor agent** produces Ship Items (publishable candidates).
5) **Learner agent** extracts new glossary terms and modules.
6) **Persist** to DB (Status: `NEEDS_PM` or `READY`).
7) **Silent Mode**: Do NOT post to Slack.

### Weekly (pipeline: `weekly_v2`)
8) Query *all* Ship Items for the week (New/NeedsPM/Ready).
9) **Selector agent** picks Top 3 Highlights, Max 5 Improvements, Max 5 Fixes.
10) **Clusterer agent** maps items to Product Lines and merges duplicates.
11) **Drafter agent** compiles two outputs (internal + customer-ready).
12) **Asker agent** analyzes the draft and generates specific questions *only* for the Highlights.
13) **Post** to `#ship-approvals`:
    - Main message: The Draft Preview.
    - Thread: Questions for PMs (if any).

### Publish (pipeline: `publish_v2`)
14) Post the final approved internal brief to GTM channel(s).

---

## Agents & Responsibilities

### 1) Extractor Agent (`src/llm/agents/extractor.ts`)
**Goal:** Convert raw PR/Linear signal into normalized Ship Items.
- **Input:** PRs, Linear Issues, Context.
- **Output:** List of `ShipItemDraft` objects.
- **Key Logic:** Robust JSON parsing, filtering internal noise, detecting "heads-up" risks.

### 2) Learner Agent (`src/llm/agents/learner.ts`)
**Goal:** Keep the system smart by learning new terms.
- **Input:** PRs, existing Glossary/Modules.
- **Output:** New glossary terms, new modules.
- **Key Logic:** Only learns high-confidence recurring terms.

### 3) Selector Agent (`src/llm/agents/selector.ts`)
**Goal:** Curate the list.
- **Input:** All weekly Ship Items.
- **Output:** Lists of IDs: `highlights` (max 3), `improvements` (max 5), `fixes` (max 5).
- **Key Logic:** Prioritize user impact and "Feature" category for highlights.

### 4) Clusterer Agent (`src/llm/agents/clusterer.ts`)
**Goal:** Organize the mess.
- **Input:** Selected items.
- **Output:** Mappings of `itemId` -> `Product Line` and `Merged Title`.
- **Key Logic:** Maps to hardcoded Product Lines (Demand Gen, Chat, etc.) and merges duplicates (e.g., 3 PRs for "New Filters").

### 5) Drafter Agent (`src/llm/agents/drafter.ts`)
**Goal:** Write the copy.
- **Input:** Selected & Clustered items + Tone Context.
- **Output:** `WeeklyDraftBundle` (Internal Draft + Customer Draft).
- **Key Logic:** Applies "Talk Track" logic, separate internal/customer tones.

### 6) Asker Agent (`src/llm/agents/asker.ts`)
**Goal:** Fill the gaps.
- **Input:** The generated Draft + Highlight items.
- **Output:** List of specific questions (e.g., "Why does X matter?").
- **Key Logic:** Only asks about *Highlights* that have missing critical fields (Why, Who, Availability).

---

## Data Model

### Core entities
**ShipItem**
- `id`
- `created_at`
- `module` (Product Line)
- `category` (Feature/Improvement/Fix)
- `title_customer`
- `what_changed`
- `why_it_matters`
- `who_for`
- `talk_track`
- `evidence_links`
- `status`: NEW | NEEDS_PM | READY | INCLUDED_IN_WEEKLY | DRAFTED | APPROVED | PUBLISHED

**WeeklyRelease**
- `id`
- `week_start` / `week_end`
- `internal_draft` (JSON)
- `customer_draft` (JSON)
- `approval_state`

**IntentCluster** (View-only for now)
- `title` (Product Line)
- `ship_item_ids`

---

## Monaco Context Pack

### Contents
- **Product Lines**: Hardcoded (Demand Gen, Pipeline, Meeting, CRM, Chat, Reporting).
- **Glossary**: Internal -> Customer terms.
- **Tone**: Do's and Don'ts.

---

## Observability
- **Dry Runs**: `DRY_RUN=true` allows full console preview of daily extraction and weekly drafts.
- **Slack**: All interactions happen in `#ship-approvals` for visibility.
