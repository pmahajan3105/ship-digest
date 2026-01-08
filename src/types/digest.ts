export interface Digest {
  id: string;
  date: string;
  customerFacingChanges: string[];
  behaviorChanges: string[];
  talkingPoints: string[];
  modules?: string[];
  releases: {
    repo: string;
    tag: string;
    url: string;
  }[];
  generatedAt: Date;
}
