import { subHours, subDays } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import type { Config, ReleaseItem, ShipItem, ShipItemDraft, ShipItemStatus, ShipItemCategory } from './types/index.js';
import { listOrgRepos, getOctokit, fetchMergedPRs, fetchPullRequestMergedAt } from './github/index.js';
import { loadProductContext, loadDynamicContext, mergeContexts, detectModules } from './storage/context.js';
import {
  getDb,
  initializeSchema,
  saveShipItems,
  updateShipItem,
  updateShipItemStatus,
  getShipItemsByStatus,
  getShipItemsForWindow,
  getClarificationThreadByShipItem,
  saveClarificationThread,
  updateClarificationThread,
  saveWeeklyRelease,
  saveIntentClusters,
  getWeeklyReleaseById,
  upsertContextEntry,
  closeDb,
  saveLearnedTerms,
  saveLearnedModules
} from './storage/db.js';
import { extractShipItems } from './llm/agents/extractor.js';
import { extractLearnings } from './llm/agents/learner.js';
import { selectWeeklyCandidates } from './llm/agents/selector.js';
import { clusterShipItems } from './llm/agents/clusterer.js';
import { compileWeeklyDraft } from './llm/agents/drafter.js';
import { generatePMQuestions } from './llm/agents/asker.js';
import { extractIssueKeys, fetchLinearIssues } from './linear/client.js';
import { postInternalBriefToSlack } from './slack/webhook.js';
import { formatClarificationMessage, formatWeeklyDraftPreview, formatInternalBrief, formatWeeklyDraftBlocks } from './slack/formatters.js';
import { postMessage, openDm, fetchThreadReplies, getPermalink } from './slack/client.js';
import type { MergedPR } from './github/pulls.js';

const REQUIRED_FIELDS: Array<keyof ShipItemDraft> = [
  'titleCustomer',
  'category',
  'module',
  'whatChanged',
  'whyItMatters',
  'whoFor',
  'talkTrack',
];

// --- 1. DAILY (Silent Extraction) ---
export async function runDailyV2(config: Config): Promise<void> {
  const hasExplicitRange = Boolean(config.dailyStartDate || config.dailyEndDate);
  if ((config.dailyStartDate && !config.dailyEndDate) || (!config.dailyStartDate && config.dailyEndDate)) {
    throw new Error('Both DAILY_START_DATE and DAILY_END_DATE must be provided together.');
  }
  const windowStart = config.dailyStartDate ? new Date(config.dailyStartDate) : subHours(new Date(), config.digestWindowHours);
  const windowEnd = config.dailyEndDate ? new Date(config.dailyEndDate) : new Date();
  if (hasExplicitRange && (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEnd.getTime()))) {
    throw new Error('Invalid DAILY_START_DATE or DAILY_END_DATE. Use YYYY-MM-DD format.');
  }
  if (hasExplicitRange && windowStart >= windowEnd) {
    throw new Error('DAILY_START_DATE must be earlier than DAILY_END_DATE.');
  }
  if (hasExplicitRange) {
    console.log(`[v2] Fetching PRs merged between ${windowStart.toISOString()} and ${windowEnd.toISOString()}`);
  } else {
    console.log(`[v2] Fetching PRs merged since ${windowStart.toISOString()}`);
  }

  const db = getDb(config.tursoDbUrl, config.tursoAuthToken);
  await initializeSchema(db);

  // 1. Fetch & Prepare Data
  const releases = await fetchAndEnrichReleases(config, windowStart, windowEnd);
  if (releases.length === 0) {
    console.log('[v2] No PRs merged.');
    closeDb();
    return;
  }

  // 2. Load Context
  const context = await getFullContext(db);

  // 3. Extract Ship Items (Agent 1)
  // deterministic filter first
  const filteredReleases = releases.map((release) => ({
    ...release,
    pullRequests: (release.pullRequests || []).filter((pr) => isCustomerFacingPr(pr)),
  }));

  const drafts = await extractShipItems(config.anthropicApiKey, filteredReleases, context);
  const shipItems = drafts.map((draft) => buildShipItem(draft, releases, context));

  await saveShipItems(db, shipItems);
  console.log(`[v2] Saved ${shipItems.length} Ship Items (Status: NEW/NEEDS_PM)`);

  // 4. Learn Context (Agent 2)
  const existingModules = context.modules.map((m) => m.name);
  const learnings = await extractLearnings(config.anthropicApiKey, releases, context.glossary, existingModules);
  if (learnings.newTerms.length > 0 || learnings.newModules.length > 0) {
    await saveLearnedTerms(db, learnings.newTerms);
    await saveLearnedModules(db, learnings.newModules);
    console.log(`[v2] Learned ${learnings.newTerms.length} terms and ${learnings.newModules.length} modules.`);
  }

  // 5. Clarification
  if (config.silentMode) {
    console.log('[v2] Silent mode enabled. Skipping Slack posting.');
  } else {
    await pollClarifications(db, config, context);
    await triggerClarifications(db, config, shipItems, context);
  }

  closeDb();
  console.log('[v2] Daily pipeline complete.');
}

// --- 2. WEEKLY TRIAGE (Draft First, Ask Second) ---
export async function runWeeklyV2(config: Config): Promise<void> {
  const db = getDb(config.tursoDbUrl, config.tursoAuthToken);
  await initializeSchema(db);

  const windowDays = config.weeklyWindowDays || 7;
  const hasExplicitRange = Boolean(config.weeklyStartDate || config.weeklyEndDate);
  if ((config.weeklyStartDate && !config.weeklyEndDate) || (!config.weeklyStartDate && config.weeklyEndDate)) {
    throw new Error('Both WEEKLY_START_DATE and WEEKLY_END_DATE must be provided together.');
  }
  const windowStart = config.weeklyStartDate ? new Date(config.weeklyStartDate) : subDays(new Date(), windowDays);
  const windowEnd = config.weeklyEndDate ? new Date(config.weeklyEndDate) : new Date();
  if (hasExplicitRange && (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEnd.getTime()))) {
    throw new Error('Invalid WEEKLY_START_DATE or WEEKLY_END_DATE. Use YYYY-MM-DD format.');
  }
  if (hasExplicitRange && windowStart >= windowEnd) {
    throw new Error('WEEKLY_START_DATE must be earlier than WEEKLY_END_DATE.');
  }

  // 1. Gather Items (NEW + NEEDS_PM + READY)
  // In the "Draft First" flow, we want *everything* from the week to let the selector decide.
  // We use `statuses` array just to be explicit, but effectively we want everything active.
  let allItems = await getShipItemsForWindow(db, windowStart, windowEnd);
  const backfilled = await backfillMissingMergedAt(db, config, allItems);
  if (backfilled > 0) {
    // Re-fetch so the window reflects the newly backfilled mergedAt timestamps.
    allItems = await getShipItemsForWindow(db, windowStart, windowEnd);
  }
  
  // Filter out any that are explicitly 'PUBLISHED' or 'APPROVED' from previous runs if needed,
  // but generally 'NEW' | 'NEEDS_PM' | 'READY' are the candidates.
  const candidates = allItems.filter(i => ['NEW', 'NEEDS_PM', 'READY'].includes(i.status));

  if (candidates.length === 0) {
    console.log('[v2] No items found for weekly window.');
    closeDb();
    return;
  }

  const context = await getFullContext(db);

  // 2. Select Candidates (Agent 3)
  const selection = await selectWeeklyCandidates(config.anthropicApiKey, candidates);
  const filledSelection = fillWeeklySelection(selection, candidates);
  const selectedIds = new Set([
    ...filledSelection.highlights,
    ...filledSelection.improvements,
    ...filledSelection.fixes
  ]);
  const selectedItems = candidates.filter((i) => selectedIds.has(i.id));

  console.log(`[v2] Selected ${selectedItems.length} items for draft (Highlights: ${filledSelection.highlights.length}, Improvements: ${filledSelection.improvements.length}, Fixes: ${filledSelection.fixes.length}).`);
  if (config.dryRun) {
    logCoverageSummary(candidates, selectedIds);
  }

  // 3. Cluster & Map Modules (Agent 4)
  const clusteredResult = await clusterShipItems(config.anthropicApiKey, selectedItems, context);
  // Apply clustering updates to the in-memory items for drafting
  for (const mapping of clusteredResult.mappedItems) {
    const item = selectedItems.find((i) => i.id === mapping.originalId);
    if (item) {
      item.module = mapping.newModule;
      if (mapping.newTitle) item.titleCustomer = mapping.newTitle;
      // We persist this mapping so the draft reflects the clustered reality
      await updateShipItem(db, item.id, {
        module: mapping.newModule,
        titleCustomer: mapping.newTitle || item.titleCustomer
      });
    }
  }

  // 4. Compile Draft (Agent 5)
  const draftBundle = await compileWeeklyDraft(config.anthropicApiKey, selectedItems, context);
  const weeklyId = uuidv4();

  // 5. Ask PM Questions (Agent 6) - Only for Highlights
  const highlightItems = selectedItems.filter((i) => filledSelection.highlights.includes(i.id));
  const questions = await generatePMQuestions(config.anthropicApiKey, draftBundle, highlightItems);

  // 6. Save Draft
  await saveWeeklyRelease(db, {
    id: weeklyId,
    weekStart: windowStart,
    weekEnd: windowEnd,
    internalDraft: draftBundle.internal,
    customerDraft: draftBundle.customer,
    approvalState: 'DRAFTED',
  });

  // Save clusters for transparency
  const clustersByModule = new Map<string, string[]>();
  for (const m of clusteredResult.mappedItems) {
    const existing = clustersByModule.get(m.newModule) || [];
    existing.push(m.originalId);
    clustersByModule.set(m.newModule, existing);
  }
  const dbClusters = Array.from(clustersByModule.entries()).map(([title, ids]) => ({
    id: uuidv4(),
    title,
    shipItemIds: ids
  }));

  await saveIntentClusters(db, {
    weekStart: windowStart,
    weekEnd: windowEnd,
    clusters: dbClusters
  });

  // 7. Post Triage Message (Draft + Questions)
  if (config.dryRun) {
    formatDryRunPreview(draftBundle, windowStart, windowEnd, questions, selection, candidates, selectedIds);
  } else {
    // Post to Slack
    if (config.slackBotToken && config.shipApprovalsChannelId) {
      const weekLabel = `${windowStart.toDateString()} – ${windowEnd.toDateString()}`;
      
      // Use Block Kit if available
      const blocks = formatWeeklyDraftBlocks(draftBundle, weekLabel);
      const draftText = formatWeeklyDraftPreview(draftBundle, weekLabel); // Fallback text
      
      // Post the Draft
      const draftMsg = await postMessage({
        token: config.slackBotToken,
        channel: config.shipApprovalsChannelId,
        text: draftText,
        blocks: blocks
      });

      // Thread the Questions
      if (draftMsg.ok && draftMsg.ts) {
        if (questions.length > 0) {
          const questionText = questions.map((q) => `- ${q.question}`).join('\n');
          await postMessage({
            token: config.slackBotToken,
            channel: config.shipApprovalsChannelId,
            text: `⚠️ **Action Required**\nTo finalize this draft, please clarify:\n${questionText}`,
            threadTs: draftMsg.ts
          });
        } else {
           await postMessage({
            token: config.slackBotToken,
            channel: config.shipApprovalsChannelId,
            text: `✅ **Draft Ready**\nNo critical missing info detected. Please review and edit if needed.`,
            threadTs: draftMsg.ts
          });
        }

        // Poll for missing items (Immediate check, in production this would be a separate recurring job)
        // For now, we just log that we would listen here.
        // To truly wire this up, we'd need a separate listener process or to check on the next run.
        await pollWeeklyThreadForMissingItems(config, draftMsg.ts, context, db);
      }
    } else {
        console.warn('[v2] Slack bot config missing; draft saved but not posted.');
    }
  }

  // Update status for selected items so we know they were picked
  if (!config.dryRun) {
    for (const item of selectedItems) {
      await updateShipItemStatus(db, item.id, 'INCLUDED_IN_WEEKLY');
    }
  }

  closeDb();
  console.log(`[v2] Weekly triage draft created (id: ${weeklyId})`);
}

// --- 3. PUBLISH (Final) ---
export async function runPublishV2(config: Config): Promise<void> {
  if (!config.weeklyReleaseId) {
    console.warn('[v2] Missing WEEKLY_RELEASE_ID for publish.');
    return;
  }

  const db = getDb(config.tursoDbUrl, config.tursoAuthToken);
  await initializeSchema(db);

  const weeklyRelease = await getWeeklyReleaseById(db, config.weeklyReleaseId);
  if (!weeklyRelease || !weeklyRelease.internalDraft) {
    console.warn('[v2] Weekly release not found or missing internal draft.');
    closeDb();
    return;
  }

  if (config.dryRun) {
    console.log('[v2] Dry run - internal brief preview:');
    console.log(formatInternalBrief(weeklyRelease.internalDraft));
    closeDb();
    return;
  }

  const slackResponse = await postInternalBriefToSlack(weeklyRelease.internalDraft, config.slackWebhookUrl);
  if (!slackResponse.ok) {
    console.warn('[v2] Failed to post internal brief:', slackResponse.error);
  } else {
    await saveWeeklyRelease(db, {
      id: weeklyRelease.id,
      weekStart: weeklyRelease.weekStart,
      weekEnd: weeklyRelease.weekEnd,
      internalDraft: weeklyRelease.internalDraft,
      customerDraft: weeklyRelease.customerDraft,
      approvalState: 'PUBLISHED',
      publishedAt: new Date(),
    });
  }

  closeDb();
}

// --- Helpers ---

function formatDryRunPreview(
  draft: any,
  start: Date,
  end: Date,
  questions: any[],
  selection: any,
  candidates: ShipItem[],
  selectedIds: Set<string>
) {
  console.log(`\n=== [v2] Weekly Draft Preview (${start.toLocaleDateString()} - ${end.toLocaleDateString()}) ===\n`);
  
  console.log(`Summary:`);
  console.log(`  Highlights: ${selection.highlights.length}`);
  console.log(`  Improvements: ${selection.improvements.length}`);
  console.log(`  Fixes: ${selection.fixes.length}`);
  console.log(`----------------------------------------`);

  console.log(`\n--- Internal Brief ---\n`);
  console.log(formatInternalBrief(draft.internal));

  const unselected = candidates.filter((item) => !selectedIds.has(item.id));
  if (unselected.length > 0) {
    console.log(`\n--- Also Shipped (Not in Top Picks) ---\n`);
    const byCategory = new Map<ShipItemCategory, ShipItem[]>();
    for (const item of unselected) {
      const list = byCategory.get(item.category) || [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    for (const [category, items] of byCategory) {
      console.log(`*${category}*`);
      items.slice(0, 10).forEach((item) => {
        console.log(`- ${item.titleCustomer}`);
      });
      if (items.length > 10) {
        console.log(`- ...and ${items.length - 10} more`);
      }
      console.log('');
    }
  }

  if (questions.length > 0) {
    console.log(`\n--- PM Questions (Thread) ---\n`);
    questions.forEach((q: any) => {
      console.log(`[Item: ${q.shipItemId}] ${q.question}`);
    });
  } else {
    console.log(`\n--- PM Questions ---\nNone needed!`);
  }
}

function logCoverageSummary(items: ShipItem[], selectedIds: Set<string>): void {
  const total = items.length;
  const selected = items.filter((item) => selectedIds.has(item.id));
  const unselected = items.filter((item) => !selectedIds.has(item.id));

  const countByCategory = (list: ShipItem[]) =>
    list.reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + 1;
      return acc;
    }, {});

  const countByStatus = (list: ShipItem[]) =>
    list.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {});

  console.log(`\n=== [v2] Coverage Summary ===`);
  console.log(`Total items in window: ${total}`);
  console.log(`Selected: ${selected.length} | Unselected: ${unselected.length}`);
  console.log(`By category (total):`, countByCategory(items));
  console.log(`By category (selected):`, countByCategory(selected));
  console.log(`By status (unselected):`, countByStatus(unselected));
  console.log(`================================`);
}

async function backfillMissingMergedAt(
  db: ReturnType<typeof getDb>,
  config: Config,
  items: ShipItem[]
): Promise<number> {
  const missing = items.filter(
    (item) =>
      !item.mergedAt &&
      item.source?.repo &&
      item.source.repo !== 'unknown' &&
      item.source.repo !== 'pm_manual' &&
      Array.isArray(item.source?.prNumbers) &&
      item.source.prNumbers.length > 0
  );
  if (missing.length === 0) return 0;

  const octokit = getOctokit(config.githubToken);
  const cache = new Map<string, Date | null>();
  let updated = 0;

  for (const item of missing) {
    const repo = item.source?.repo;
    if (!repo) continue;
    const mergedDates: Date[] = [];
    for (const prNumber of item.source?.prNumbers || []) {
      const key = `${repo}#${prNumber}`;
      if (!cache.has(key)) {
        const mergedAt = await fetchPullRequestMergedAt(octokit, config.githubOrg, repo, prNumber);
        cache.set(key, mergedAt ?? null);
      }
      const mergedAt = cache.get(key);
      if (mergedAt) mergedDates.push(mergedAt);
    }
    if (mergedDates.length === 0) continue;
    const latest = new Date(Math.max(...mergedDates.map((date) => date.getTime())));
    await updateShipItem(db, item.id, { mergedAt: latest });
    item.mergedAt = latest;
    updated += 1;
  }

  if (updated > 0) {
    console.log(`[v2] Backfilled mergedAt for ${updated} items.`);
  }

  return updated;
}

async function pollWeeklyThreadForMissingItems(
  config: Config,
  threadTs: string,
  context: any,
  db: any
) {
  // This is a placeholder for where you'd check for "Missing: item" comments.
  // In a real run, this would likely be a separate scheduled task or webhook.
  if (!config.slackBotToken || !config.shipApprovalsChannelId) return;

  const replies = await fetchThreadReplies({
    token: config.slackBotToken,
    channel: config.shipApprovalsChannelId,
    threadTs: threadTs
  });

  if (!replies.ok || !replies.messages) return;

  for (const msg of replies.messages) {
    // Skip bot messages
    if (msg.bot_id) continue;
    
    const missingItems = extractMissingItems(msg.text || '');
    if (missingItems.length > 0) {
      console.log(`[v2] Found missing items in thread: ${missingItems.join(', ')}`);
      const newItems = missingItems.map((title) => buildManualShipItem(title, context));
      await saveShipItems(db, newItems);
    }
  }
}

async function fetchAndEnrichReleases(config: Config, since: Date, until?: Date): Promise<ReleaseItem[]> {
  let repos = config.repos;
  if (repos.length === 1 && repos[0] === '*') {
    repos = await listOrgRepos(config.githubToken, config.githubOrg);
  }

  const octokit = getOctokit(config.githubToken);
  const allPRs: (MergedPR & { repo: string })[] = [];
  for (const repo of repos) {
    const prs = await fetchMergedPRs(octokit, config.githubOrg, repo, since);
    if (prs.length > 0) {
      allPRs.push(...prs.map((pr) => ({ ...pr, repo })));
    }
  }

  const filteredPRs = until
    ? allPRs.filter((pr) => pr.mergedAt < until)
    : allPRs;

  if (filteredPRs.length === 0) return [];

  const releases = groupPRsAsReleases(filteredPRs, config.githubOrg);
  const linearApiKey = process.env.LINEAR_API_KEY;
  if (linearApiKey) {
    for (const release of releases) {
      const prText = release.pullRequests?.map((pr) => `${pr.title} ${pr.body}`).join(' ') || '';
      const issueKeys = extractIssueKeys(prText);
      release.linearIssues = issueKeys.length > 0 ? await fetchLinearIssues(linearApiKey, issueKeys) : [];
    }
  }
  return releases;
}

async function getFullContext(db: ReturnType<typeof getDb>) {
  const contextPath = new URL('../config/product.json', import.meta.url).pathname;
  const staticContext = loadProductContext(contextPath);
  const dynamicContext = await loadDynamicContext(db);
  return mergeContexts(staticContext, dynamicContext);
}

function buildShipItem(
  draft: ShipItemDraft,
  releases: ReleaseItem[],
  context: ReturnType<typeof mergeContexts>
): ShipItem {
  const id = uuidv4();
  const createdAt = new Date();
  const mergedAt = getMergedAtFromReleases(releases);
  const evidenceLinks = draft.evidenceLinks && draft.evidenceLinks.length > 0
    ? draft.evidenceLinks
    : buildFallbackEvidenceLinks(releases);

  const missingFields = new Set(draft.missingFields || []);
  for (const field of REQUIRED_FIELDS) {
    const value = draft[field] as unknown;
    if (!value || (typeof value === 'string' && value.trim().length === 0)) {
      missingFields.add(field);
    }
  }
  missingFields.delete('availability');

  const status: ShipItemStatus = missingFields.size > 0 ? 'NEEDS_PM' : 'READY';

  return {
    id,
    createdAt,
    mergedAt,
    module: draft.module || inferModuleFromReleases(releases, context),
    category: draft.category || 'Improvement',
    titleCustomer: draft.titleCustomer || 'Untitled change',
    whatChanged: draft.whatChanged || '',
    whyItMatters: draft.whyItMatters || '',
    whoFor: draft.whoFor || '',
    talkTrack: draft.talkTrack || '',
    availability: draft.availability,
    evidenceLinks,
    confidence: draft.confidence || 0.5,
    missingFields: Array.from(missingFields),
    status,
    source: {
      repo: releases[0]?.repo || 'unknown',
      prNumbers: releases.flatMap((r) => r.pullRequests?.map((pr) => pr.number) || []),
      linearKeys: releases.flatMap((r) => r.linearIssues?.map((issue) => issue.identifier) || []),
    },
  };
}

function inferModuleFromReleases(
  releases: ReleaseItem[],
  context: ReturnType<typeof mergeContexts>
): string {
  const fallback = context.modules[0]?.name || 'General';
  const detected = releases.flatMap((r) => r.detectedModules || []);
  return detected[0] || fallback;
}

function buildFallbackEvidenceLinks(releases: ReleaseItem[]): ShipItem['evidenceLinks'] {
  const links: ShipItem['evidenceLinks'] = [];
  for (const release of releases) {
    for (const pr of release.pullRequests || []) {
      links.push({ type: 'pr', label: `PR #${pr.number}`, url: pr.htmlUrl });
    }
    for (const issue of release.linearIssues || []) {
      links.push({ type: 'linear', label: issue.identifier, url: issue.url });
    }
  }
  return links.slice(0, 5);
}

function getMergedAtFromReleases(releases: ReleaseItem[]): Date | undefined {
  const mergedTimes = releases
    .flatMap((release) => release.pullRequests || [])
    .map((pr) => pr.mergedAt)
    .filter((date): date is Date => Boolean(date));
  if (mergedTimes.length === 0) return undefined;
  const latest = Math.max(...mergedTimes.map((date) => date.getTime()));
  return new Date(latest);
}

function groupPRsAsReleases(
  prs: (MergedPR & { repo: string })[],
  org: string
): ReleaseItem[] {
  const prsByRepo = new Map<string, (MergedPR & { repo: string })[]>();
  for (const pr of prs) {
    const existing = prsByRepo.get(pr.repo) || [];
    existing.push(pr);
    prsByRepo.set(pr.repo, existing);
  }

  const releases: ReleaseItem[] = [];
  for (const [repo, repoPrs] of prsByRepo) {
    const latestPR = repoPrs[0];
    releases.push({
      id: Date.now(),
      repo,
      tagName: `${repoPrs.length} PRs merged`,
      name: `${repo} - ${repoPrs.length} PRs`,
      body: repoPrs.map((pr) => `- ${pr.title}`).join('\n'),
      publishedAt: latestPR.mergedAt,
      htmlUrl: `https://github.com/${org}/${repo}/pulls?q=is%3Apr+is%3Amerged`,
      author: repoPrs.map((pr) => pr.author).filter((v, i, a) => a.indexOf(v) === i).join(', '),
      pullRequests: repoPrs.map((pr) => ({
        number: pr.number,
        title: pr.title,
        body: pr.body,
        author: pr.author,
        labels: pr.labels,
        mergedAt: pr.mergedAt,
        htmlUrl: pr.htmlUrl,
      })),
    });
  }

  return releases;
}

function isCustomerFacingPr(pr: { title: string; body: string }): boolean {
  const text = `${pr.title} ${pr.body}`.toLowerCase();
  const blocked = [
    'refactor',
    'chore',
    'lint',
    'format',
    'formatting',
    'ci',
    'ci/cd',
    'build',
    'pipeline',
    'deploy',
    'deployment',
    'release',
    'tests',
    'test:',
    'unit test',
    'integration test',
    'e2e',
    'observability',
    'monitoring',
    'rum',
    'apm',
    'dependabot',
    'bump',
    'sentry',
    'datadog',
    'rollbar',
    'metrics',
    'telemetry',
    'tracing',
    'logging',
    'log',
    'source map',
    'sourcemap',
    'infra',
    'terraform',
    'cloudfront',
    'lambda',
    'auth0',
    'migration',
  ];
  return !blocked.some((pattern) => text.includes(pattern));
}

// Keep these functions for legacy/compatibility if needed, but they are not used in Silent Mode
async function triggerClarifications(
  db: ReturnType<typeof getDb>,
  config: Config,
  shipItems: ShipItem[],
  context: ReturnType<typeof mergeContexts>
): Promise<void> {
  const needsPmItems = shipItems.filter((item) => item.status === 'NEEDS_PM');
  if (needsPmItems.length === 0) {
    console.log('[v2] No NEEDS_PM Ship Items to clarify.');
    return;
  }

  const rankedItems = selectClarificationItems(needsPmItems, config);
  if (rankedItems.length < needsPmItems.length) {
    console.log(`[v2] Limiting clarifications to top ${rankedItems.length} items.`);
  }

  if (!config.slackBotToken || !config.shipApprovalsChannelId) {
    console.warn('[v2] Slack bot config missing; printing clarification templates.');
    for (const item of rankedItems) {
      console.log('[v2] Clarification template:');
      console.log(formatClarificationMessage(item));
    }
    return;
  }

  console.log(`[v2] Posting ${rankedItems.length} clarification threads to Slack.`);
  for (const item of rankedItems) {
    const existingThread = await getClarificationThreadByShipItem(db, item.id);
    if (existingThread) continue;

    const ownerPm = resolvePmOwner(item, context);
    if (ownerPm) {
      await updateShipItem(db, item.id, { ownerPm });
      item.ownerPm = ownerPm;
    }

    if (config.dryRun) {
      console.log('[v2] DRY_RUN clarification message:');
      console.log(formatClarificationMessage(item));
      continue;
    }

    const response = await postMessage({
      token: config.slackBotToken,
      channel: config.shipApprovalsChannelId,
      text: formatClarificationMessage(item),
    });

    if (!response.ok || !response.ts) {
      console.warn('[v2] Failed to post clarification:', response.error);
      continue;
    }

    console.log(`[v2] Posted clarification for "${item.titleCustomer}".`);
    await saveClarificationThread(db, item.id, config.shipApprovalsChannelId, response.ts);

    if (ownerPm) {
      const dm = await openDm({ token: config.slackBotToken, userId: ownerPm });
      if (dm.ok && dm.channelId) {
        const permalink = await getPermalink({
          token: config.slackBotToken,
          channel: config.shipApprovalsChannelId,
          messageTs: response.ts,
        });
        const linkText = permalink.ok && permalink.permalink
          ? `Thread: ${permalink.permalink}`
          : `Thread: ${config.shipApprovalsChannelId} (${response.ts})`;
        await postMessage({
          token: config.slackBotToken,
          channel: dm.channelId,
          text: `Please add context for this Ship Item:\n${item.titleCustomer}\n${linkText}`,
        });
      }
    }
  }
}

async function pollClarifications(
  db: ReturnType<typeof getDb>,
  config: Config,
  context: ReturnType<typeof mergeContexts>
): Promise<void> {
  if (!config.slackBotToken || !config.shipApprovalsChannelId) return;

  const pending = await getShipItemsByStatus(db, 'NEEDS_PM');
  for (const item of pending) {
    const thread = await getClarificationThreadByShipItem(db, item.id);
    if (!thread) continue;

    const replies = await fetchThreadReplies({
      token: config.slackBotToken,
      channel: thread.channelId,
      threadTs: thread.threadTs,
    });

    if (!replies.ok || !replies.messages) continue;

    const latestReply = replies.messages
      .filter((m) => m.user && !m.bot_id && m.ts !== thread.threadTs)
      .pop();

    if (!latestReply) continue;

    const updates = parseClarificationResponse(latestReply.text || '');
    if (!updates) {
      await updateClarificationThread(db, item.id, { lastPolledAt: new Date() });
      continue;
    }

    const nextMissing = new Set(item.missingFields);
    if (updates.whatChanged) nextMissing.delete('whatChanged');
    if (updates.whoFor) nextMissing.delete('whoFor');
    if (updates.whyItMatters) nextMissing.delete('whyItMatters');
    if (updates.talkTrack) nextMissing.delete('talkTrack');
    const missingFields = Array.from(nextMissing);
    const status: ShipItemStatus = missingFields.length === 0 ? 'READY' : 'NEEDS_PM';

    const { missingItems, ...shipUpdates } = updates;
    await updateShipItem(db, item.id, {
      ...shipUpdates,
      missingFields,
      status,
    });

    await updateClarificationThread(db, item.id, {
      state: status === 'READY' ? 'CLOSED' : 'ANSWERED',
      lastPolledAt: new Date(),
    });

    if (missingItems && missingItems.length > 0) {
      const newItems = missingItems.map((title) => buildManualShipItem(title, context));
      await saveShipItems(db, newItems);
      console.log(`[v2] Added ${newItems.length} PM-suggested Ship Items.`);
    }

    if (status === 'READY' && updates.talkTrack) {
      await upsertContextEntry(db, {
        entryType: 'talk_track',
        entryKey: item.titleCustomer,
        entryValue: updates.talkTrack,
        source: 'pm_clarification',
        approvedBy: item.ownerPm,
      });
    }
  }
}

function parseClarificationResponse(text: string): Partial<ShipItem> & { missingItems?: string[] } | null {
  if (!text) return null;

  const extract = (index: number): string | undefined => {
    const regex = new RegExp(`(?:^|\\n)\\s*${index}[\\)\\.:\\-]\\s*(.+)`, 'i');
    const match = text.match(regex);
    return match ? match[1].trim() : undefined;
  };

  const whatChanged = extract(1);
  const whoFor = extract(2);
  const whyItMatters = extract(3);
  const talkTrack = extract(4);
  const missingItems = extractMissingItems(text);

  if (!whatChanged && !whoFor && !whyItMatters && !talkTrack && (!missingItems || missingItems.length === 0)) {
    return null;
  }

  return {
    whatChanged: whatChanged || undefined,
    whoFor: whoFor || undefined,
    whyItMatters: whyItMatters || undefined,
    talkTrack: talkTrack || undefined,
    missingItems,
  };
}

function extractMissingItems(text: string): string[] {
  const lines = text.split('\n');
  const items: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const headerMatch = line.match(/^\s*missing\s*(items)?\s*:\s*(.*)$/i);
    if (headerMatch) {
      const inline = headerMatch[2]?.trim();
      if (inline) {
        items.push(...inline.split(/[,;]+/).map((v) => v.trim()).filter(Boolean));
      } else {
        for (let j = i + 1; j < lines.length; j += 1) {
          const next = lines[j];
          if (!next.trim()) break;
          const bulletMatch = next.match(/^\s*[-*•]\s+(.*)$/);
          if (bulletMatch) {
            items.push(bulletMatch[1].trim());
          } else {
            break;
          }
        }
      }
      break;
    }
  }
  return items;
}

function selectClarificationItems(items: ShipItem[], config: Config): ShipItem[] {
  const maxItems = config.clarificationMaxItems && config.clarificationMaxItems > 0
    ? config.clarificationMaxItems
    : 5;
  const scored = items.map((item) => ({ item, score: scoreShipItem(item) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems).map((entry) => entry.item);
}

function scoreShipItem(item: ShipItem): number {
  const categoryScore = item.category === 'Feature' ? 3 : item.category === 'Improvement' ? 2 : 1;
  const confidenceScore = item.confidence || 0;
  const linearBoost = item.evidenceLinks?.some((link) => link.type === 'linear') ? 0.5 : 0;
  const moduleBoost = item.module && item.module.toLowerCase() !== 'general' ? 0.25 : 0;
  return categoryScore + confidenceScore + linearBoost + moduleBoost;
}

function fillWeeklySelection(selection: { highlights: string[]; improvements: string[]; fixes: string[] }, items: ShipItem[]) {
  const selected = new Set([...selection.highlights, ...selection.improvements, ...selection.fixes]);
  const scored = items
    .map((item) => ({ item, score: scoreShipItem(item) }))
    .sort((a, b) => b.score - a.score);

  const fill = (category: ShipItemCategory, existing: string[], limit: number) => {
    if (existing.length >= limit) return existing;
    const next = [...existing];
    for (const entry of scored) {
      if (next.length >= limit) break;
      if (entry.item.category !== category) continue;
      if (selected.has(entry.item.id)) continue;
      selected.add(entry.item.id);
      next.push(entry.item.id);
    }
    return next;
  };

  return {
    highlights: selection.highlights.slice(0, 3),
    improvements: fill('Improvement', selection.improvements.slice(0, 5), 5),
    fixes: fill('Fix', selection.fixes.slice(0, 5), 5),
  };
}

function buildManualShipItem(title: string, context: ReturnType<typeof mergeContexts>): ShipItem {
  const id = uuidv4();
  const createdAt = new Date();
  const detectedModules = detectModules(title, context.modules);
  const module = detectedModules[0] || context.modules[0]?.name || 'General';
  const missingFields = [...REQUIRED_FIELDS];

  return {
    id,
    createdAt,
    module,
    category: 'Improvement',
    titleCustomer: title,
    whatChanged: '',
    whyItMatters: '',
    whoFor: '',
    talkTrack: '',
    availability: undefined,
    evidenceLinks: [],
    confidence: 0.4,
    missingFields,
    status: 'NEEDS_PM',
    source: {
      repo: 'pm_manual',
      prNumbers: [],
      linearKeys: [],
    },
  };
}

function resolvePmOwner(item: ShipItem, context: ReturnType<typeof mergeContexts>): string | undefined {
  if (!context.pmOwners) return undefined;
  return context.pmOwners[item.module];
}
