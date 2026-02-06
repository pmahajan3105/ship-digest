import { constants as fsConstants } from 'fs';
import { access, readFile } from 'fs/promises';
import type { Client } from '@libsql/client';
import type { ProductContext, LearnedModule, ContextEntry, ToneRules } from '../types/index.js';
import { getLearnedGlossary, getLearnedModules, getContextEntries } from './db.js';

const DEFAULT_CONTEXT: ProductContext = {
  elevatorPitch: 'Our product helps teams work more effectively.',
  icp: 'B2B SaaS companies',
  modules: [],
  glossary: {},
  tone: {
    do: ['Use clear language', 'Focus on benefits'],
    dont: ['Use jargon', 'Be vague'],
  },
  internalTone: {
    do: ['Be confident and enablement-forward', 'Use talk tracks where helpful'],
    dont: ['Overhype or speculate', 'Invent availability claims'],
  },
  customerTone: {
    do: ['Use plain language', 'Lead with user outcomes'],
    dont: ['Use internal jargon', 'Mention internal systems or flags'],
  },
  neverSay: [],
  approvedTalkTracks: [],
};

export async function loadProductContext(configPath: string): Promise<ProductContext> {
  try {
    await access(configPath, fsConstants.F_OK);
  } catch {
    console.warn(`Product context file not found at ${configPath}, using defaults`);
    return DEFAULT_CONTEXT;
  }

  try {
    const content = await readFile(configPath, 'utf-8');
    const parsed = JSON.parse(content) as Partial<ProductContext>;

    // Merge with defaults to ensure all fields are present
    return {
      ...DEFAULT_CONTEXT,
      ...parsed,
      tone: {
        ...DEFAULT_CONTEXT.tone,
        ...parsed.tone,
      },
      internalTone: {
        do: parsed.internalTone?.do ?? (DEFAULT_CONTEXT.internalTone ?? DEFAULT_CONTEXT.tone).do,
        dont: parsed.internalTone?.dont ?? (DEFAULT_CONTEXT.internalTone ?? DEFAULT_CONTEXT.tone).dont,
      },
      customerTone: {
        do: parsed.customerTone?.do ?? (DEFAULT_CONTEXT.customerTone ?? DEFAULT_CONTEXT.tone).do,
        dont: parsed.customerTone?.dont ?? (DEFAULT_CONTEXT.customerTone ?? DEFAULT_CONTEXT.tone).dont,
      },
      neverSay: parsed.neverSay || DEFAULT_CONTEXT.neverSay,
      approvedTalkTracks: parsed.approvedTalkTracks || DEFAULT_CONTEXT.approvedTalkTracks,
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
  contextEntries: ContextEntry[];
}

export async function loadDynamicContext(db: Client): Promise<DynamicContext> {
  const [glossary, modules, contextEntries] = await Promise.all([
    getLearnedGlossary(db),
    getLearnedModules(db),
    getContextEntries(db),
  ]);

  return { glossary, modules, contextEntries };
}

export function mergeContexts(
  staticContext: ProductContext,
  dynamicContext: DynamicContext
): ProductContext {
  // Merge glossaries (static -> learned -> context entries)
  const mergedGlossary = {
    ...staticContext.glossary,
    ...dynamicContext.glossary,
  };

  // Apply context entries (highest priority)
  for (const entry of dynamicContext.contextEntries) {
    if (entry.entryType === 'glossary' || entry.entryType === 'synonym') {
      mergedGlossary[entry.entryKey] = entry.entryValue;
    }
  }

  // Merge modules (add dynamic modules that aren't already in static)
  const staticModuleNames = new Set(staticContext.modules.map((m) => m.name));
  const newModules = dynamicContext.modules
    .filter((m) => !staticModuleNames.has(m.name))
    .map((m) => ({ name: m.name, keywords: m.keywords, paths: [] }));

  const mergedModules = [...staticContext.modules, ...newModules];

  // Apply context entry modules (replace or add)
  for (const entry of dynamicContext.contextEntries) {
    if (entry.entryType !== 'module') continue;
    try {
      const payload = JSON.parse(entry.entryValue) as { keywords?: string[]; paths?: string[] };
      const existingIdx = mergedModules.findIndex((m) => m.name === entry.entryKey);
      const moduleValue = {
        name: entry.entryKey,
        keywords: payload.keywords || [],
        paths: payload.paths || [],
      };
      if (existingIdx >= 0) {
        mergedModules[existingIdx] = {
          ...mergedModules[existingIdx],
          ...moduleValue,
        };
      } else {
        mergedModules.push(moduleValue);
      }
    } catch {
      // Ignore malformed context entry
    }
  }

  const neverSay = new Set(staticContext.neverSay || []);
  const approvedTalkTracks = new Set(staticContext.approvedTalkTracks || []);
  const internalTone: ToneRules = {
    do: [...(staticContext.internalTone?.do || [])],
    dont: [...(staticContext.internalTone?.dont || [])],
  };
  const customerTone: ToneRules = {
    do: [...(staticContext.customerTone?.do || [])],
    dont: [...(staticContext.customerTone?.dont || [])],
  };

  for (const entry of dynamicContext.contextEntries) {
    if (entry.entryType === 'never_say') {
      neverSay.add(entry.entryValue);
    }
    if (entry.entryType === 'talk_track') {
      approvedTalkTracks.add(entry.entryValue);
    }
    if (entry.entryType === 'tone_internal') {
      internalTone.do.push(entry.entryValue);
    }
    if (entry.entryType === 'tone_customer') {
      customerTone.do.push(entry.entryValue);
    }
  }

  return {
    ...staticContext,
    glossary: mergedGlossary,
    modules: mergedModules,
    neverSay: Array.from(neverSay),
    approvedTalkTracks: Array.from(approvedTalkTracks),
    internalTone,
    customerTone,
  };
}
