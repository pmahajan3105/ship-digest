import type { Config } from './types/index.js';
import { runDailyV2, runWeeklyV2, runPublishV2 } from './pipeline_v2.js';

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

  // Fallback for missing/invalid runMode
  console.error('Invalid RUN_MODE. Please specify daily_v2, weekly_v2, or publish_v2.');
  console.error('Example: RUN_MODE=daily_v2 npm run dev');
  process.exit(1);
}
