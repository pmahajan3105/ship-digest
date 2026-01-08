import type { ProductContext, ReleaseItem } from '../types/index.js';
import { formatGlossary } from '../storage/context.js';

export function buildSystemPrompt(context: ProductContext): string {
  return `You are a GTM communicator. Your job: translate merged PRs into SHORT, scannable summaries for sales and customer success.

## Product
${context.elevatorPitch}

## Audience
${context.icp}

## Glossary
${formatGlossary(context.glossary)}

## Rules
- ONLY include changes customers can see or use
- SKIP: refactors, internal tooling, CI/CD, dependencies, test fixes, code cleanup
- Be ruthless - if in doubt, leave it out
- Max 10 words per bullet point
- Focus on WHAT changed, not HOW`;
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

Respond with JSON:
{
  "customerFacingChanges": ["max 15 words each"],
  "behaviorChanges": ["max 15 words each"],
  "talkingPoints": ["max 20 words each"]
}

Rules:
- MAX 5 items per array
- MAX 15 words per bullet (20 for talking points)
- NO DUPLICATES across sections - each item must be unique

WHAT TO INCLUDE:
- customerFacingChanges = NEW UI features, buttons, columns, or capabilities users interact with
- behaviorChanges = changes to EXISTING behavior users will notice (defaults changed, UI moved)
- talkingPoints = what sales would SAY to a customer (focus on their benefit, not our improvement)

MUST SKIP these PR patterns (they are internal):
- Monitoring/Observability: datadog, source map, RUM, APM, sentry, logging, metrics
- Infrastructure: WAF, CloudFront, CDN, Lambda, S3, terraform
- Auth internals: auth0, cookie, session, token
- Performance: async DB, query planner, concurrency, prefork, cache
- AI/ML backend: bump prompt version, detector version, model version, eval, extraction
- Data backend: WorldDB, firmographic, enrichment, email verification, bounced filtering
- DevOps: chore:, deployment, staging config, CI/CD
- Code quality: refactor:, cleanup, cln:, remove unused, fix typo
- Security patches: vulnerability, CVE, patch
- UI internals: component, layout, toolbar, PageBody, padding, spacing (unless it's a NEW visible feature)

GOOD examples (include these):
- "Bulk delete contacts from table" = YES (user action)
- "Combined score column in contacts table" = YES (new UI)
- "LinkedIn profile in conversation view" = YES (new feature)
- "Default contact list sort changed" = YES (behavior change)

BAD examples (skip these):
- "Enable server-side source map resolution" = NO (monitoring)
- "Bump OOO extraction prompt version" = NO (AI backend)
- "Add Datadog error span attributes" = NO (observability)
- "Fix auth0 cookie accumulation" = NO (auth internals)
- "Async DB operations for list API" = NO (performance)
- "PageBody component with toolbar-safe padding" = NO (UI internal)
- "Findymail email verification with bounced filtering" = NO (backend enrichment)
- "Task extraction includes additional fields" = NO (backend)
- "Only 3 fields searchable on endpoint" = NO (backend optimization)

If nothing truly customer-facing, return empty arrays [].
Better to return nothing than noise.

Respond ONLY with JSON.`;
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
