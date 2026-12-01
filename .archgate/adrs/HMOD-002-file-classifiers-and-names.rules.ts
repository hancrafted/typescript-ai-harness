/// <reference path="../rules.d.ts" />

// decision: HMOD-002 §1
// decision: HMOD-002 §2
const ADR_ID = 'HMOD-002';
const PACKAGES = 'src/packages/';
const KEBAB = '[a-z0-9]+(?:-[a-z0-9]+)*';
const EXTENSION = '(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)';
const KEBAB_RE = new RegExp(`^${KEBAB}$`);
const ENTRY_POINT_RE = new RegExp(`^${KEBAB}\\.${EXTENSION}$`);
const INTERNAL_RE = new RegExp(`^${KEBAB}\\.(?:pure|impure|types|test|slow\\.test|build\\.test)\\.${EXTENSION}$`);
const MECHANISM_NAMES = new Set(['utils', 'util', 'common', 'helpers', 'helper', 'misc']);

const CONFIG_FILE = 'harness.config.json';
const DEFAULT_SOURCE_GLOBS = ['src/**/*.ts'];

interface ProjectValues {
  sourceGlobs: string[];
  exempt: string[];
  jsdocGlobs: string[];
}

function stringList(value: unknown, fallback: string[]): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : fallback;
}

async function readConfigOrEmpty(ctx: RuleContext): Promise<Record<string, unknown>> {
  try {
    const raw = await ctx.readJSON(CONFIG_FILE);
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function projectValues(ctx: RuleContext): Promise<ProjectValues> {
  const raw = await readConfigOrEmpty(ctx);
  const exemptions = (raw.adrExemptions ?? {}) as Record<string, unknown>;
  return {
    sourceGlobs: stringList(raw.sourceGlobs, DEFAULT_SOURCE_GLOBS),
    exempt: stringList(exemptions[ADR_ID], []),
    jsdocGlobs: stringList(raw.jsdocGlobs, []),
  };
}

async function globAll(ctx: RuleContext, globs: string[]): Promise<Set<string>> {
  return new Set((await Promise.all(globs.map((glob) => ctx.glob(glob)))).flat());
}

async function governedFiles(ctx: RuleContext): Promise<string[]> {
  const values = await projectValues(ctx);
  const exempt = await globAll(ctx, values.exempt);
  return [...(await globAll(ctx, values.sourceGlobs))].filter((file) => !exempt.has(file)).sort();
}

function nameProblem(file: string): string | null {
  const parts = file.slice(PACKAGES.length).split('/');
  const name = parts[parts.length - 1];
  const folders = parts.slice(0, -1);
  const badFolder = folders.find((folder) => !KEBAB_RE.test(folder) || MECHANISM_NAMES.has(folder));
  if (badFolder) return `folder '${badFolder}' must be a kebab-case subject name, never a mechanism like utils`;
  if (MECHANISM_NAMES.has(name.split('.')[0])) return `'${name}' names a mechanism — name the file after its subject`;
  if (folders.length === 1 && !ENTRY_POINT_RE.test(name)) {
    return `Package root file '${name}' is an entry point: kebab-case with no classifier`;
  }
  if (folders.length > 1 && !INTERNAL_RE.test(name)) {
    return `'${name}' needs exactly one classifier: .pure, .impure, .types or .test (lanes: .slow.test, .build.test)`;
  }
  return null;
}

export default {
  rules: {
    'hmod-file-names': {
      description:
        'Under src/packages/<package>/, a root file is a kebab-case entry point with no classifier; every deeper file carries exactly one classifier (.pure, .impure, .types, .test, with the .slow/.build test lanes); every name is kebab-case and names a subject, never utils, common, helpers or misc.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          if (!file.startsWith(PACKAGES)) continue;
          const problem = nameProblem(file);
          if (!problem) continue;
          ctx.report.violation({ message: `${problem} (HMOD-002 [hmod-file-names]).`, file });
        }
      },
    },
  },
} satisfies RuleSet;
