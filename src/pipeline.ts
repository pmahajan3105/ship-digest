import { subHours } from 'date-fns';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import type { Config, ReleaseItem } from './types/index.js';
import { listOrgRepos, getOctokit, fetchMergedPRs } from './github/index.js';
import { loadProductContext, loadDynamicContext, mergeContexts, detectModules } from './storage/context.js';
import { getDb, initializeSchema, saveDigest, saveLearnedTerms, saveLearnedModules, closeDb } from './storage/db.js';
import { generateDigest } from './llm/summarizer.js';
import { extractLearnings } from './llm/learner.js';
import { postToSlack } from './slack/webhook.js';
import { extractIssueKeys, fetchLinearIssues } from './linear/client.js';
import type { MergedPR } from './github/pulls.js';
import { runDailyV2, runWeeklyV2, runPublishV2 } from './pipeline_v2.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function runPipeline(config: Config): Promise<void> {
  if (config.runMode === 'daily_v2') {
    await runDailyV2(config);
    return;
  }
  if (config.runMode === 'weekly_v2') {
    await runWeeklyV2(config);
    return;
  }
  if (config.runMode === 'publish_v2') {
    await runPublishV2(config);
    return;
  }

  const since = subHours(new Date(), config.digestWindowHours);
  console.log(`Fetching PRs merged since ${since.toISOString()}`);

  // Initialize Turso database connection
  console.log('Connecting to Turso database...');
  const db = getDb(config.tursoDbUrl, config.tursoAuthToken);
  await initializeSchema(db);
  console.log('Database connected and schema initialized');

  // Resolve repos - if '*', fetch all org repos
  let repos = config.repos;
  if (repos.length === 1 && repos[0] === '*') {
    console.log(`Fetching all repos for org: ${config.githubOrg}`);
    repos = await listOrgRepos(config.githubToken, config.githubOrg);
    console.log(`Found ${repos.length} repos`);
  }

  // 1. Fetch merged PRs from all repos
  console.log(`Checking ${repos.length} repos for merged PRs...`);
  const octokit = getOctokit(config.githubToken);

  const allPRs: (MergedPR & { repo: string })[] = [];
  for (const repo of repos) {
    const prs = await fetchMergedPRs(octokit, config.githubOrg, repo, since);
    if (prs.length > 0) {
      console.log(`  - ${repo}: ${prs.length} PRs merged`);
      allPRs.push(...prs.map(pr => ({ ...pr, repo })));
    }
  }

  if (allPRs.length === 0) {
    console.log('No PRs merged in the specified time window. Exiting.');
    closeDb();
    return;
  }

  console.log(`Found ${allPRs.length} merged PR(s) total`);

  // Group PRs by repo to create "release-like" items for the digest
  const prsByRepo = new Map<string, (MergedPR & { repo: string })[]>();
  for (const pr of allPRs) {
    const existing = prsByRepo.get(pr.repo) || [];
    existing.push(pr);
    prsByRepo.set(pr.repo, existing);
  }

  // Convert to ReleaseItem format for compatibility with existing digest generation
  const releases: ReleaseItem[] = [];
  for (const [repo, prs] of prsByRepo) {
    const latestPR = prs[0]; // Already sorted by mergedAt desc
    releases.push({
      id: Date.now(), // Unique ID
      repo,
      tagName: `${prs.length} PRs merged`,
      name: `${repo} - ${prs.length} PRs`,
      body: prs.map(pr => `- ${pr.title}`).join('\n'),
      publishedAt: latestPR.mergedAt,
      htmlUrl: `https://github.com/${config.githubOrg}/${repo}/pulls?q=is%3Apr+is%3Amerged`,
      author: prs.map(pr => pr.author).filter((v, i, a) => a.indexOf(v) === i).join(', '),
      pullRequests: prs.map(pr => ({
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

  // 1b. Fetch Linear issues if configured (scan PR titles/bodies)
  const linearApiKey = process.env.LINEAR_API_KEY;
  if (linearApiKey) {
    console.log('Fetching Linear issues linked in PRs...');
    for (const release of releases) {
      const prText = release.pullRequests?.map(pr => `${pr.title} ${pr.body}`).join(' ') || '';
      const issueKeys = extractIssueKeys(prText);
      if (issueKeys.length > 0) {
        console.log(`  - ${release.repo}: Found keys ${issueKeys.join(', ')}`);
        release.linearIssues = await fetchLinearIssues(linearApiKey, issueKeys);
      } else {
        release.linearIssues = [];
      }
    }
  } else {
    console.log('LINEAR_API_KEY not found, skipping Linear integration');
  }

  // 2. Load product context (static + dynamic from DB)
  const configPath = join(__dirname, '..', 'config', 'product.json');
  const staticContext = loadProductContext(configPath);
  const dynamicContext = await loadDynamicContext(db);
  const context = mergeContexts(staticContext, dynamicContext);
  console.log(`Loaded product context (${Object.keys(context.glossary).length} glossary terms, ${context.modules.length} modules)`);

  // 2b. Detect modules for each repo's PRs (optional - only if modules configured)
  if (context.modules.length > 0) {
    console.log('Detecting modules in PRs...');
    for (const release of releases) {
      const prText = release.pullRequests?.map(pr => `${pr.title} ${pr.body}`).join(' ') || '';
      const detected = detectModules(prText, context.modules);
      if (detected.length > 0) {
        release.detectedModules = detected;
        console.log(`  - ${release.repo}: ${detected.join(', ')}`);
      }
    }
  }

  // 3. Generate digest via Claude
  console.log('Generating GTM digest via Claude...');
  const digest = await generateDigest(config.anthropicApiKey, releases, context);

  // Check if the digest has any significant content
  const hasContent =
    digest.customerFacingChanges.length > 0 ||
    digest.behaviorChanges.length > 0 ||
    digest.talkingPoints.length > 0;

  if (!hasContent) {
    console.log('Digest generated but contained no significant updates. Skipping Slack post.');
    console.log('Status: Nothing significant shipped today.');
    closeDb();
    return;
  }

  console.log('Digest generated successfully');
  console.log(`  - ${digest.customerFacingChanges.length} customer-facing changes`);
  console.log(`  - ${digest.behaviorChanges.length} behavior changes`);
  console.log(`  - ${digest.talkingPoints.length} talking points`);

  // 4. Post to Slack (unless dry run)
  let slackTs: string | undefined;
  if (config.dryRun) {
    console.log('\n[DRY RUN] Skipping Slack post. Digest content:');
    console.log(JSON.stringify(digest, null, 2));
  } else {
    console.log('Posting to Slack...');
    const slackResponse = await postToSlack(digest, config.slackWebhookUrl);

    if (slackResponse.ok) {
      console.log('Successfully posted to Slack');
      slackTs = slackResponse.ts;
    } else {
      console.error('Failed to post to Slack:', slackResponse.error);
    }
  }

  // 5. Extract learnings from PRs
  console.log('Extracting learnings from PRs...');
  const existingModuleNames = context.modules.map((m) => m.name);
  const learnings = await extractLearnings(
    config.anthropicApiKey,
    releases,
    context.glossary,
    existingModuleNames
  );

  if (learnings.newTerms.length > 0 || learnings.newModules.length > 0) {
    console.log(`Learned: ${learnings.newTerms.length} new terms, ${learnings.newModules.length} new modules`);
    await saveLearnedTerms(db, learnings.newTerms);
    await saveLearnedModules(db, learnings.newModules);
    console.log('Learnings saved to database');
  } else {
    console.log('No new learnings to save');
  }

  // 6. Persist digest to Turso database (skip in dry run)
  if (!config.dryRun) {
    await saveDigest(db, digest, releases, slackTs);
    console.log('Digest saved to Turso database');
  }

  // Cleanup
  closeDb();
  console.log('Pipeline complete');
}
