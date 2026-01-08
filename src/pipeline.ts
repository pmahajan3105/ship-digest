import { subHours } from 'date-fns';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import type { Config } from './types/index.js';
import { fetchReleasesFromOrg, listOrgRepos, getOctokit, fetchPRsBetweenTags } from './github/index.js';
import { loadProductContext, loadDynamicContext, mergeContexts, detectModules } from './storage/context.js';
import { getDb, initializeSchema, saveDigest, saveLearnedTerms, saveLearnedModules, closeDb } from './storage/db.js';
import { generateDigest } from './llm/summarizer.js';
import { extractLearnings } from './llm/learner.js';
import { postToSlack } from './slack/webhook.js';
import { extractIssueKeys, fetchLinearIssues } from './linear/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function runPipeline(config: Config): Promise<void> {
  const since = subHours(new Date(), config.digestWindowHours);
  console.log(`Fetching releases since ${since.toISOString()}`);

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

  // 1. Fetch releases from GitHub
  console.log(`Checking ${repos.length} repos for releases...`);
  const releases = await fetchReleasesFromOrg(
    config.githubToken,
    config.githubOrg,
    repos,
    since
  );

  if (releases.length === 0) {
    console.log('No releases found in the specified time window. Exiting.');
    closeDb();
    return;
  }

  console.log(`Found ${releases.length} release(s):`);

  // 1b. Fetch PRs between releases
  console.log('Fetching PRs between releases...');
  const octokit = getOctokit(config.githubToken);

  for (const release of releases) {
    try {
      const { pullRequests, previousTag } = await fetchPRsBetweenTags(
        octokit,
        config.githubOrg,
        release.repo,
        release.tagName
      );
      release.pullRequests = pullRequests;
      release.previousTag = previousTag;

      const prInfo = previousTag
        ? `${pullRequests.length} PRs (since ${previousTag})`
        : `first release`;
      console.log(`  - ${release.repo} ${release.tagName}: ${prInfo}`);
    } catch (error) {
      console.warn(`  - ${release.repo} ${release.tagName}: Failed to fetch PRs`);
      release.pullRequests = [];
      release.previousTag = null;
    }
  }

  // 1c. Fetch Linear issues if configured (scan release body + PR titles/bodies)
  const linearApiKey = process.env.LINEAR_API_KEY;
  if (linearApiKey) {
    console.log('Fetching Linear issues linked in releases...');
    for (const release of releases) {
      // Extract keys from release body AND PR titles/bodies
      let textToScan = release.body || '';
      if (release.pullRequests && release.pullRequests.length > 0) {
        const prText = release.pullRequests.map(pr => `${pr.title} ${pr.body}`).join(' ');
        textToScan += ' ' + prText;
      }

      const issueKeys = extractIssueKeys(textToScan);
      if (issueKeys.length > 0) {
        console.log(`  - ${release.repo} ${release.tagName}: Found keys ${issueKeys.join(', ')}`);
        release.linearIssues = await fetchLinearIssues(linearApiKey, issueKeys);
      } else {
        console.log(`  - ${release.repo} ${release.tagName}: No Linear keys found`);
        release.linearIssues = [];
      }
    }
  } else {
    console.log('LINEAR_API_KEY not found, skipping Linear integration');
    for (const release of releases) {
      console.log(`  - ${release.repo} ${release.tagName} (${release.publishedAt.toISOString()})`);
    }
  }

  // 2. Load product context (static + dynamic from DB)
  const configPath = join(__dirname, '..', 'config', 'product.json');
  const staticContext = loadProductContext(configPath);
  const dynamicContext = await loadDynamicContext(db);
  const context = mergeContexts(staticContext, dynamicContext);
  console.log(`Loaded product context (${Object.keys(context.glossary).length} glossary terms, ${context.modules.length} modules)`);

  // 2b. Detect modules for each release (optional - only if modules configured)
  if (context.modules.length > 0) {
    console.log('Detecting modules in releases...');
    for (const release of releases) {
      // Combine release body with PR bodies for detection
      let searchText = release.body || '';
      if (release.pullRequests && release.pullRequests.length > 0) {
        const prText = release.pullRequests.map(pr => `${pr.title} ${pr.body}`).join(' ');
        searchText += ' ' + prText;
      }

      const detected = detectModules(searchText, context.modules);
      if (detected.length > 0) {
        release.detectedModules = detected;
        console.log(`  - ${release.repo} ${release.tagName}: ${detected.join(', ')}`);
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

  // 5. Extract learnings from releases
  console.log('Extracting learnings from releases...');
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
