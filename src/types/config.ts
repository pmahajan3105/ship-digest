export interface Config {
  githubToken: string;
  anthropicApiKey: string;
  slackWebhookUrl: string;
  githubOrg: string;
  repos: string[];
  digestWindowHours: number;
  dryRun: boolean;
  tursoDbUrl: string;
  tursoAuthToken: string;
  slackBotToken?: string;
  shipApprovalsChannelId?: string;
  linearApiKey?: string;
  runMode?: 'daily' | 'daily_v2' | 'weekly_v2' | 'publish_v2';
  weeklyWindowDays?: number;
  weeklyReleaseId?: string;
  weeklyIncludeNeedsPm?: boolean;
  clarificationMaxItems?: number;
  silentMode?: boolean;
  weeklyStartDate?: string;
  weeklyEndDate?: string;
  dailyStartDate?: string;
  dailyEndDate?: string;
}

export interface ToneRules {
  do: string[];
  dont: string[];
}

export interface ProductContext {
  elevatorPitch: string;
  icp: string;
  modules: {
    name: string;
    keywords: string[];
    paths: string[];
  }[];
  glossary: Record<string, string>;
  tone: ToneRules;
  internalTone?: ToneRules;
  customerTone?: ToneRules;
  neverSay?: string[];
  approvedTalkTracks?: string[];
  pmOwners?: Record<string, string>;
}
