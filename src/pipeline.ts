import { subHours } from 'date-fns';
import type { Config } from './types/index.js';
import { fetchReleasesFromOrg, listOrgRepos } from './github/index.js';
import { loadProductContext } from './storage/context.js';
import { getDb, initializeSchema, saveDigest, closeDb } from './storage/db.js';
import { generateDigest } from './llm/summarizer.js';
import { postToSlack } from './slack/webhook.js';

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
  for (const release of releases) {
    console.log(`  - ${release.repo} ${release.tagName} (${release.publishedAt.toISOString()})`);
  }

  // 2. Load product context
  const context = loadProductContext('./config/product.json');
  console.log('Loaded product context');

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
  if (config.dryRun) {
    console.log('\n[DRY RUN] Skipping Slack post. Digest content:');
    console.log(JSON.stringify(digest, null, 2));
  } else {
    console.log('Posting to Slack...');
    const slackResponse = await postToSlack(digest, config.slackWebhookUrl);

    if (slackResponse.ok) {
      console.log('Successfully posted to Slack');
    } else {
      console.error('Failed to post to Slack:', slackResponse.error);
    }

    // 5. Persist to Turso database
    await saveDigest(db, digest, releases, slackResponse.ts);
    console.log('Digest saved to Turso database');
  }

  // Cleanup
  closeDb();
  console.log('Pipeline complete');
}
