import { readFileSync, existsSync } from 'fs';
import type { Client } from '@libsql/client';
import type { ProductContext, LearnedModule } from '../types/index.js';
import { getLearnedGlossary, getLearnedModules } from './db.js';

const DEFAULT_CONTEXT: ProductContext = {
  elevatorPitch: 'Our product helps teams work more effectively.',
  icp: 'B2B SaaS companies',
  modules: [],
  glossary: {},
  tone: {
    do: ['Use clear language', 'Focus on benefits'],
    dont: ['Use jargon', 'Be vague'],
  },
};

export function loadProductContext(configPath: string): ProductContext {
  if (!existsSync(configPath)) {
    console.warn(`Product context file not found at ${configPath}, using defaults`);
    return DEFAULT_CONTEXT;
  }

  try {
    const content = readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(content) as Partial<ProductContext>;

    // Merge with defaults to ensure all fields are present
    return {
      ...DEFAULT_CONTEXT,
      ...parsed,
      tone: {
        ...DEFAULT_CONTEXT.tone,
        ...parsed.tone,
      },
    };
  } catch (error) {
    console.error(`Failed to load product context from ${configPath}:`, error);
    return DEFAULT_CONTEXT;
  }
}

export function formatGlossary(glossary: Record<string, string>): string {
  return Object.entries(glossary)
    .map(([eng, gtm]) => `- "${eng}" → "${gtm}"`)
    .join('\n');
}

export function detectModules(
  releaseBody: string,
  modules: ProductContext['modules']
): string[] {
  const detectedModules: string[] = [];
  const bodyLower = releaseBody.toLowerCase();

  for (const module of modules) {
    const keywords = Array.isArray(module.keywords) ? module.keywords : [];
    const paths = Array.isArray(module.paths) ? module.paths : [];

    const hasKeyword = keywords.some((kw) =>
      bodyLower.includes(kw.toLowerCase())
    );
    const hasPath = paths.some((path) =>
      bodyLower.includes(path.toLowerCase())
    );

    if (hasKeyword || hasPath) {
      detectedModules.push(module.name);
    }
  }

  return detectedModules;
}

export interface DynamicContext {
  glossary: Record<string, string>;
  modules: LearnedModule[];
}

export async function loadDynamicContext(db: Client): Promise<DynamicContext> {
  const [glossary, modules] = await Promise.all([
    getLearnedGlossary(db),
    getLearnedModules(db),
  ]);

  return { glossary, modules };
}

export function mergeContexts(
  staticContext: ProductContext,
  dynamicContext: DynamicContext
): ProductContext {
  // Merge glossaries (dynamic overwrites static for same keys)
  const mergedGlossary = {
    ...staticContext.glossary,
    ...dynamicContext.glossary,
  };

  // Merge modules (add dynamic modules that aren't already in static)
  const staticModuleNames = new Set(staticContext.modules.map((m) => m.name));
  const newModules = dynamicContext.modules
    .filter((m) => !staticModuleNames.has(m.name))
    .map((m) => ({ name: m.name, keywords: m.keywords, paths: [] }));

  const mergedModules = [...staticContext.modules, ...newModules];

  return {
    ...staticContext,
    glossary: mergedGlossary,
    modules: mergedModules,
  };
}
