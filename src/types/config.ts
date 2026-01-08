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
  tone: {
    do: string[];
    dont: string[];
  };
}
