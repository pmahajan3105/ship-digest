export * from './release.js';
export * from './digest.js';
export * from './config.js';
export * from './ship_item.js';
export * from './weekly.js';
export * from './context.js';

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
