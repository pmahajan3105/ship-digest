import { readFileSync, existsSync } from 'fs';
import type { ProductContext } from '../types/index.js';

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
    const hasKeyword = module.keywords.some((kw) =>
      bodyLower.includes(kw.toLowerCase())
    );
    const hasPath = module.paths.some((path) =>
      bodyLower.includes(path.toLowerCase())
    );

    if (hasKeyword || hasPath) {
      detectedModules.push(module.name);
    }
  }

  return detectedModules;
}
