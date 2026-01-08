import type { ProductContext, ReleaseItem } from '../types/index.js';
import { formatGlossary } from '../storage/context.js';

export function buildSystemPrompt(context: ProductContext): string {
  return `You are a product communicator who translates technical release notes into GTM-friendly summaries for sales, marketing, and customer success teams.

## Product Context
${context.elevatorPitch}

## Target Audience
${context.icp}

## Glossary (always use GTM terms instead of engineering terms)
${formatGlossary(context.glossary)}

## Tone Guidelines
DO:
${context.tone.do.map((item) => `- ${item}`).join('\n')}

DON'T:
${context.tone.dont.map((item) => `- ${item}`).join('\n')}

## Your Task
Analyze the provided GitHub releases and create a summary that:
1. Highlights customer-facing changes in plain language
2. Calls out any behavior changes or potential risks
3. Provides suggested talking points for customer conversations

Be concise but specific. Focus on impact, not implementation details.`;
}

export function buildUserPrompt(releases: ReleaseItem[]): string {
  const releaseDetails = releases
    .map(
      (r) => `
### ${r.repo} ${r.tagName}
**Release Name:** ${r.name}
**Published:** ${r.publishedAt.toISOString()}
**URL:** ${r.htmlUrl}

${r.body || '_No release notes provided_'}
`
    )
    .join('\n---\n');

  return `Please summarize the following ${releases.length} release(s) published today:

${releaseDetails}

Respond with a JSON object in this exact format:
{
  "customerFacingChanges": [
    "Brief description of change 1 and its benefit",
    "Brief description of change 2 and its benefit"
  ],
  "behaviorChanges": [
    "Description of any behavior change that users should know about"
  ],
  "talkingPoints": [
    "A suggested way to mention this in customer conversations",
    "Another talking point if applicable"
  ]
}

Rules:
- customerFacingChanges: Only include changes that affect end users. STRICTLY EXCLUDE internal refactoring, dependency updates, CI/CD changes, and minor bug fixes that users wouldn't notice.
- behaviorChanges: Include anything that changes existing behavior.
- talkingPoints: Write these as if you're coaching a sales rep.
- CRITICAL: If a release has NO customer-facing changes or significant behavior changes, DO NOT invent them. Return empty arrays [] for all fields. It is better to return nothing than to report noise.
- Keep each bullet point to 1-2 sentences max.

Respond ONLY with the JSON object, no additional text.`;
}
