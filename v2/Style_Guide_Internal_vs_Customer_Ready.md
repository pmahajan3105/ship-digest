# Prompt-Level Style Guide: Internal vs Customer-Ready

## Shared style principles (both outputs)
- Lead with **user outcome**, not implementation.
- Prefer **plain language**.
- Use Monaco’s canonical naming (from the Monaco context pack).
- Keep each item scannable.
- Never invent rollout/availability. If unknown: omit availability statements or ask the PM.

---

## A) Internal Weekly Brief (GTM enablement)

### Voice & tone
- Confident, helpful, enablement-forward
- Friendly but not hypey
- Optimize for: “what shipped” + “why it matters” + “what to say”

### Length targets
- **Top 3 highlights:** 2–3 sentences each + 1 talk track line
- **More improvements/fixes:** 1 sentence each (optional short value clause)
- Avoid walls of text.

### Required structure per highlight
1) **Headline (customer language)**
2) **What changed** (1–2 sentences)
3) **Why it matters** (explicit benefit)
4) **Who it’s for** (if non-obvious)
5) **Talk track** (one line)
6) **Links** (PR/Linear/docs)

### Allowed phrases (internal)
- “If a customer asks…”, “Positioning: …”, “Enablement note: …”, “Support heads-up: …”

### Internal-only content (allowed)
- Light context on strategy (“helps reduce onboarding friction”)
- Internal next steps (“Docs update planned”)
- Evidence links (PR/Linear)

### Internal example (good)
**Highlight:** Faster exports for large datasets

Users can now export large datasets more reliably and with fewer failures. This reduces time spent retrying exports and improves trust in reporting workflows.

**Who it’s for:** Ops and finance-heavy customers

**Talk track:** “Exports are more reliable on big datasets—less time troubleshooting, more time using the data.”

Links: PR, Linear, docs

---

## B) Customer-ready Weekly Release Notes (public-safe)

### Voice & tone
- Clear, concise, customer-benefit oriented
- Minimal adjectives; no internal language
- Avoid anything that sounds apologetic or exposes internal issues

### Length targets
- Highlights: 1–2 sentences each
- Improvements/fixes: single-sentence bullets

### Hard bans (do not use)
- Internal language: “refactor”, “re-architected”, “rewrote”, “under the hood”
- Risky tone: “quick fix”, “hack”, “temporary workaround”
- Internals: “feature flag”, “behind a flag” (unless PM explicitly approves)
- Incidents: “incident”, “outage”, “root cause”
- Apologies/blame: “we messed up”, “sorry”, “apologize”
- Codenames/internal project names or internal team names

### Availability rule (most important)
- Only say “Now available,” “GA,” “Rolling out,” or “Available to all customers” if PM explicitly confirmed.
- If availability is unknown: omit availability statements entirely.
- If limited: use safe phrasing only if PM confirms (e.g., “Available to select customers”).

### Customer-ready phrasing patterns
**Feature**
- “You can now ___ so you can ___.”
- “New: ___.”

**Improvement**
- “___ is now faster/easier/more flexible.”
- “Improved ___ to help you ___.”

**Fix**
- “Fixed an issue where ___.”
- “Improved reliability of ___.”

### Customer-ready examples (good)
- **New:** You can now assign owners to projects, making it easier to track accountability and follow-ups.
- **Improvement:** Reports load faster, especially on larger datasets.
- **Fix:** Fixed an issue where some exports could fail for large files.

---

## Rewrite examples (internal → customer-ready)

### Example 1
**Bad (internal-y):** “Refactored the billing pipeline; reduces latency by 30%.”

**Internal (ok):** “Billing pages now load faster, reducing waiting time when reviewing invoices.”

**Customer-ready:** “Billing pages load faster, especially when viewing invoices.”

### Example 2
**Bad:** “Enabled X behind flag for enterprise.”

**Internal:** “Feature X is ready; rollout status TBD—PM please confirm availability.”

**Customer-ready (only after PM confirmation):** “Feature X is now available to Enterprise customers.”

---

## “Ask PM instead of guessing” triggers
If the model is about to claim any of the following without explicit info, it must ask the PM:
- “Now available”, “Rolling out”, “GA”, “Available to all customers”, “Available to Enterprise”, “Available to select customers”
- Any percentage improvement or benchmark claim
- Any security/privacy implication claim
- Any timeline (“this week”, “next week”) beyond the reporting window

---

## Weekly structure requirements (both outputs)
Both weekly outputs must follow this structure:
- **Top 3 Highlights**
- **More improvements**
- **More fixes**

Internal can optionally include a short “Notes for GTM” section; customer-ready should not.
