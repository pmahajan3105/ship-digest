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
Analyze the provided GitHub releases, merged PRs, and linked Linear issues to create a summary that:
1. Highlights customer-facing changes in plain language
2. Calls out any behavior changes or potential risks
3. Provides suggested talking points for customer conversations

Be concise but specific. Focus on impact, not implementation details. Use PR titles and descriptions to understand what actually shipped, even if release notes are sparse.`;
}

export function buildUserPrompt(releases: ReleaseItem[]): string {
  const releaseDetails = releases
    .map(
      (r) => {
        // PR context - the actual changes merged
        let prContext = '';
        if (r.pullRequests && r.pullRequests.length > 0) {
          prContext = `\n**Merged Pull Requests (${r.pullRequests.length} PRs since ${r.previousTag || 'initial'}):**\n` +
            r.pullRequests.map((pr) => {
              const bodyPreview = pr.body
                ? `\n  Description: ${pr.body.substring(0, 200).replace(/\n/g, ' ')}${pr.body.length > 200 ? '...' : ''}`
                : '';
              const labels = pr.labels.length > 0 ? pr.labels.join(', ') : 'none';
              return `- PR #${pr.number}: ${pr.title}\n  Author: @${pr.author} | Labels: [${labels}]${bodyPreview}`;
            }).join('\n');
        } else if (r.previousTag === null) {
          prContext = '\n_First release - no previous tag to compare_';
        }

        // Linear context - business context
        let linearContext = '';
        if (r.linearIssues && r.linearIssues.length > 0) {
            linearContext = `\n**Linked Linear Issues (Business Context):**\n` +
            r.linearIssues.map(i => `- [${i.identifier}] ${i.title}\n  Description: ${i.description.substring(0, 300)}...`).join('\n');
        }

        // Detected modules - feature areas this release touches
        let modulesContext = '';
        if (r.detectedModules && r.detectedModules.length > 0) {
          modulesContext = `\n**Feature Areas:** ${r.detectedModules.join(', ')}`;
        }

        return `
### ${r.repo} ${r.tagName}
**Release Name:** ${r.name}
**Published:** ${r.publishedAt.toISOString()}
**URL:** ${r.htmlUrl}${modulesContext}

**Release Notes:**
${r.body || '_No release notes provided_'}
${prContext}
${linearContext}
`;
      }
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
- Use the PR titles, descriptions, and labels to understand what actually changed in the code. PR labels often indicate the type: feature, bugfix, enhancement, breaking-change, etc.
- Use the Linear issue context to understand the *why* and business value of changes.
- Cross-reference PRs with Linear issues when both are available for the fullest context.

Respond ONLY with the JSON object, no additional text.`;
}

export function buildExtractionPrompt(
  releases: ReleaseItem[],
  existingGlossary: Record<string, string>,
  existingModules: string[]
): string {
  const releaseContent = releases
    .map((r) => {
      let content = `## ${r.repo} ${r.tagName}\n**Release Notes:**\n${r.body || '_No notes_'}`;

      // Include PR titles and bodies - rich source of engineering jargon
      if (r.pullRequests && r.pullRequests.length > 0) {
        const prText = r.pullRequests
          .map((pr) => {
            const bodyPreview = pr.body
              ? `: ${pr.body.substring(0, 150).replace(/\n/g, ' ')}${pr.body.length > 150 ? '...' : ''}`
              : '';
            return `- ${pr.title}${bodyPreview}`;
          })
          .join('\n');
        content += `\n\n**PRs Merged:**\n${prText}`;
      }

      // Include Linear issue titles and descriptions - business context with domain terms
      if (r.linearIssues && r.linearIssues.length > 0) {
        const linearText = r.linearIssues
          .map((i) => {
            const descPreview = i.description
              ? `: ${i.description.substring(0, 150).replace(/\n/g, ' ')}${i.description.length > 150 ? '...' : ''}`
              : '';
            return `- [${i.identifier}] ${i.title}${descPreview}`;
          })
          .join('\n');
        content += `\n\n**Linear Issues:**\n${linearText}`;
      }

      return content;
    })
    .join('\n\n---\n\n');

  const glossaryList = Object.entries(existingGlossary)
    .map(([k, v]) => `${k} → ${v}`)
    .join('\n');

  return `Analyze these releases (including PRs and Linear issues) and extract learnings for future digests.

EXISTING GLOSSARY (terms we already know):
${glossaryList || '(none yet)'}

EXISTING MODULES (features we already know):
${existingModules.join(', ') || '(none yet)'}

CONTENT TO ANALYZE:
${releaseContent}

Extract NEW terms and modules not already in our lists.

Return JSON:
{
  "newTerms": [
    { "engTerm": "SSO", "gtmTerm": "single sign-on" }
  ],
  "newModules": [
    { "name": "AI Assistant", "keywords": ["ai", "assistant", "copilot"] }
  ]
}

Rules:
- Only include terms NOT in existing glossary
- Only include modules NOT in existing list
- Skip obvious terms everyone knows (API, UI, etc.)
- Focus on domain-specific jargon that GTM teams wouldn't understand
- Look for acronyms, internal codenames, and technical terms in PR titles and descriptions
- For modules, identify distinct product features/areas mentioned across PRs and issues

Return empty arrays if nothing new to learn.
Respond ONLY with JSON, no other text.`;
}
