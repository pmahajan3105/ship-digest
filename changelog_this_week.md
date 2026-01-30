# Weekly Changelog (Last 7 Days)

**Window:** 2026-01-23 → 2026-01-30  
**Generated:** 2026-01-30

# **Highlights**

### **1) Template Cloning & Instant Activation**
Added ability to clone existing templates and immediately activate them when creating campaigns. Updated the template menu UI to a 3‑dot dropdown for better organization.

**Why:** Eliminates time spent recreating similar templates from scratch. Teams can duplicate proven templates and deploy them instantly.

**Talk Track:** Stop recreating the same templates. Clone what works and activate instantly when building campaigns—cut template setup time dramatically.

### **2) Company Merge & Review Queue for Data Cleanup**
Launched a company review queue API (list + reject) and a new company merge service to consolidate duplicate records in a single workflow.

**Why:** Gives teams systematic control over data quality. Instead of hunting duplicates manually, you can review flagged companies and merge them—keeping the database clean and analytics accurate.

**Talk Track:** Your company data is now manageable. Review flagged duplicates in a dedicated queue and merge them with one action—no more scattered records throwing off your pipeline metrics.

### **3) Home Page Performance & Account Status Visibility**
Optimized the home API with faster data structures and added an account status field directly to the home actions view.

**Why:** Faster load times for large account lists plus immediate context in the daily view—less clicking between screens to understand account health.

**Talk Track:** Your home page now loads faster and shows account status at a glance—get context instantly without extra clicks.

# **Improvements**
- **Template Menu Clarity** — Updated template menu copy and icons for more intuitive navigation and labeling.
- **Chat Tool Documentation** — Clarified meeting search tool behavior in AI chat to reduce confusion about which tool to use.
- **Organization Timezone Defaulting** — Task datetime conversion now defaults to the organization timezone when none is provided (reduces scheduling mistakes).
- **Home Page Task Prioritization** — Manual tasks and meeting follow‑ups are surfaced at the top of Home so reps don’t miss critical items.

# **Fixes**
- **Chat Disclaimer** — Added a disclaimer to set expectations about capabilities and limitations.
- **Tables No Longer Hidden by Toolbar** — Fixed toolbar overlap so table content remains visible and usable during browsing and bulk actions.

# **Also Shipped (Not in Top Highlights)**
- **Do Not Contact Editable in UI** — Manage contact “do not contact” status directly in the app instead of via API.
- **Default Sequence Template** — Set a default sequence template once and have it applied automatically to new sequences.
- **Firmographic Tier Overrides** — Added endpoints and workflow support to customize firmographic tiers to better match ICP scoring.

# **Notes for GTM**
- Template cloning is a quick win—lead with time savings in demos.
- Company merge + review queue is a strong data hygiene story tied to accurate pipeline forecasting.
- Home performance + account status makes the product feel faster and more contextual—good for adoption.
