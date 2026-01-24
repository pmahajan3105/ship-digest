# Future Improvements

## Multi-PM Reply Handling (Clarifications)

**Problem:** The system currently parses only the latest reply in a clarification thread. If multiple PMs respond separately, earlier answers are ignored.

**Goal:** Support multiple PMs replying independently, and merge their answers.

**Proposed behavior:**
- Parse all replies in the thread.
- Merge answers by Ship Item + Question.
- Resolve conflicts by most recent reply (or allow explicit override).

**Examples:**
- PM-A answers availability, PM-B answers why it matters → apply both.
- If two PMs answer the same question, keep the latest.

**Suggested implementation:**
- Iterate replies chronologically and extract numbered answers (1), 2), etc.
- Map answers to Ship Item fields by question index.
- Update Ship Item fields incrementally as new replies arrive.
