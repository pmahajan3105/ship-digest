# Weekly Changelog (Last 7 Days)

**Window:** 2026-01-30 -> 2026-02-06  
**Generated:** 2026-02-06  
**Run mode:** `daily:silent` + `weekly:triage` (`DRY_RUN=true`)  
**Model:** `claude-sonnet-4-5-20250929`

# **Highlights**

### **1) Contact Custom Fields Now Available Across Core Workflows**
Contact custom fields are now available in settings, supported in CSV ingestion, visible in contact tables, and usable in downstream sequence/template workflows.

**Why:** Teams can model account/contact data to their process without spreadsheet side systems.

**Talk Track:** You can now define contact custom fields once and use them end-to-end across imports, views, and execution workflows.

### **2) AI Summaries Added to Home Nudges**
Home page nudges now include AI-generated summaries that explain context and next-step intent.

**Why:** Reps can triage daily work faster with fewer clicks and less context switching.

**Talk Track:** Home is more actionable now; AI summaries make it easier to decide what to do next immediately.

### **3) Task + Meeting Details Are Mobile-Responsive**
Task and meeting detail pages now adapt to mobile/tablet layouts using tabbed patterns.

**Why:** Better usability for on-the-go reps and managers working off smaller screens.

**Talk Track:** Monaco task and meeting workflows now work cleanly on mobile without layout friction.

# **Improvements**
- **Do-Not-Contact in CSV Uploads** — CSV contact uploads now support `do_not_contact` values for compliance-safe list operations.
- **Home Action UX Context** — Added/updated action metadata and home UI elements to improve prioritization clarity.
- **Entity Detail Layout Polish** — Responsive and skeleton/loading refinements across task/meeting detail surfaces.
- **Sequence/Template Editing QoL** — Subject preview and template rendering defaults were improved for messaging workflows.

# **Fixes**
- **ICP Visibility Restored** — Account ICP signals are visible again by default.
- **Task Response Correctness** — Fixed response-state edge cases to prevent duplicate/incorrect task response behavior.
- **Unipile Mapping/Reliability Fixes** — Addressed user mapping/connectivity edge cases in Unipile-driven flows.

# **Also Shipped (Not in Top Picks)**
- Restriction of contact custom fields to checkbox type for schema consistency.
