## Week of Jan 1–9, 2026 (2025-12-31 → 2026-01-08)

# **Highlights**

### **1) TAM Search Enhancement Suite**
Upgraded TAM search to use premium company data, added company ID filtering, HQ location fields, and industry exclusion.

**Why:** Higher-quality prospect data and more precise targeting, with less manual cleanup.

**Talk Track:** TAM search just got smarter with better data, company filters, HQ locations, and industry exclusions—so you find the right prospects faster.

### **2) LinkedIn URL Support and Bounced Email Filtering**
Added LinkedIn URL enrichment support and automatic bounced email filtering to Findymail.

**Why:** Cleaner lists, better enrichment accuracy, and higher-quality targeting.

**Talk Track:** We now enrich with LinkedIn URLs and auto-filter bounced emails—cleaner data, better targeting out of the box.

### **3) Prospect Search with Custom Job Titles**
Extended the prospect titles endpoint to accept custom input titles beyond predefined lists.

**Why:** Teams can search for niche or company-specific roles and target the exact personas they need.

**Talk Track:** Search for prospects by any custom job title—no longer limited to predefined role lists.

# **Improvements**
- **Firmographic Search Data Upgrade** — Firmographic search now uses premium company data for more accurate results.
- **TAM Search Bulk Action API Refactor** — Streamlined bulk prospecting API parameters for faster, simpler workflow integration.

# **Fixes**
- **Istanbul Client OpenAPI Schema Duplication** — Resolved duplicate OpenAPI schema generation to improve API reliability.

---

## Week of Jan 9–16, 2026 (2026-01-08 → 2026-01-15)

# **Highlights**

### **1) Template Cloning & Activation**
Clone existing templates and activate them immediately during campaign creation. Updated the template toggle into a 3-dot menu.

**Why:** Eliminates rebuild work and reduces friction in campaign setup.

**Talk Track:** Clone any template and activate it instantly—no more rebuilding campaign setups from scratch.

### **2) Account Status Visibility on Home Page**
Added account status to the home page actions display.

**Why:** Reps can prioritize faster by seeing account health at a glance.

**Talk Track:** Account status is now right on the home page so reps can prioritize their day instantly.

### **3) Smarter TAM Search with Reranking & Keywords**
Added Tag/Keyword search and heuristics-based reranking for TAM search.

**Why:** Higher-quality prospect discovery with fewer irrelevant results.

**Talk Track:** TAM search now ranks results smarter and lets you search by keywords—faster, more relevant prospecting.

# **Improvements**
- **Company Review Queue API** — Added `/v1/company/review/` endpoints for structured data quality workflows.
- **Company Merge Utility** — Consolidate duplicate company records to keep data clean.
- **Expanded Prospecting Limits** — Increased prospect and title request limits to 500 for larger datasets.
- **Home Page Performance Optimization** — Faster home page loading with more efficient data retrieval.

# **Fixes**
- **Modal Stacking with Actions Pane** — Confirmation dialogs now appear correctly above the actions pane in bulk operations.

---

## Week of Jan 16–23, 2026 (2026-01-15 → 2026-01-22)

# **Highlights**

### **1) Organization Offboarding Workflow**
Built a complete offboarding service that revokes access, deletes OAuth tokens, and cleans up permissions when customers churn.

**Why:** Secure, complete cleanup reduces risk from orphaned access and credentials.

**Talk Track:** Offboarding is now automated—tokens revoked, access removed, permissions cleaned up in one workflow.

### **2) Unified Inbox Now Default**
Removed the unified inbox feature flag, making the consolidated message center available to all users by default.

**Why:** Eliminates setup friction and keeps reps organized in one place.

**Talk Track:** Unified inbox is now on by default—email, LinkedIn, and chat in one place.

### **3) Completed Metrics Now Include Responses**
Updated completion metrics to count sequences marked as RESPONDED.

**Why:** More accurate engagement reporting that reflects real outcomes.

**Talk Track:** Completion metrics now include responses, giving you a truer picture of engagement.

# **Improvements**
- **Gifting Automation Fully Enabled** — Removed feature flag restrictions so gifting works for all users.
- **Demand Hub Search & Reporting Polish** — Clearer naming and improved UI for easier navigation.
- **AI Model Context Window Fallback Enhanced** — More reliable model switching with validation across fallback options.
- **Company Merge Capabilities Added** — Merge duplicate organizations to improve data quality.
- **Meeting Search Tool Description Clarified** — Clearer guidance on search vs. detailed transcript tools.

# **Fixes**
- **Email Search Count Accuracy** — Message counts now display correctly in email search results.
- **Web Visitor Tracking on Contacts** — Restored web visitor visibility on contact records.
- **Add to Sequence Button for Queued Contacts** — Prevents re-adding already queued contacts.
- **Meeting Recording Validation** — Clear error messaging when a call link is missing.
- **Meeting Recording Playback Controls** — Volume and speed controls now work as expected.

