export * from './release.js';
export * from './digest.js';
export * from './config.js';

export interface LearnedTerm {
  engTerm: string;
  gtmTerm: string;
}

export interface LearnedModule {
  name: string;
  keywords: string[];
}

export interface Learnings {
  newTerms: LearnedTerm[];
  newModules: LearnedModule[];
}
