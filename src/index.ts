import 'dotenv/config';
import type { Config } from './types/index.js';
import { runPipeline } from './pipeline.js';

function loadConfig(): Config {
  const requiredEnvVars = [
    'GITHUB_TOKEN',
    'ANTHROPIC_API_KEY',
    'SLACK_WEBHOOK_URL',
    'GITHUB_ORG',
    'GITHUB_REPOS',
    'TURSO_DATABASE_URL',
    'TURSO_AUTH_TOKEN',
  ];

  const missing = requiredEnvVars.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    console.error('Please set them in your .env file or environment');
    process.exit(1);
  }

  return {
    githubToken: process.env.GITHUB_TOKEN!,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY!,
    slackWebhookUrl: process.env.SLACK_WEBHOOK_URL!,
    githubOrg: process.env.GITHUB_ORG!,
    repos: process.env.GITHUB_REPOS!.split(',').map((r) => r.trim()).filter((r) => r.length > 0),
    digestWindowHours: parseInt(process.env.DIGEST_WINDOW_HOURS || '24', 10),
    dryRun: process.env.DRY_RUN === 'true',
    tursoDbUrl: process.env.TURSO_DATABASE_URL!,
    tursoAuthToken: process.env.TURSO_AUTH_TOKEN!,
  };
}

async function main(): Promise<void> {
  console.log('Ship Digest - Starting pipeline');
  console.log(`Time: ${new Date().toISOString()}`);

  const config = loadConfig();
  console.log(`Org: ${config.githubOrg}`);
  console.log(`Repos: ${config.repos.join(', ')}`);
  console.log(`Window: ${config.digestWindowHours} hours`);
  console.log(`Dry run: ${config.dryRun}`);
  console.log(`Database: Turso (${config.tursoDbUrl.split('@')[1]?.split('/')[0] || 'configured'})`);
  console.log('---');

  try {
    await runPipeline(config);
  } catch (error) {
    console.error('Pipeline failed:', error);
    process.exit(1);
  }
}

main();
