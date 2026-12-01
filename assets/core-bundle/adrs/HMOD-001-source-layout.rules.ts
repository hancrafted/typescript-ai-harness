/// <reference path="../rules.d.ts" />

// decision: HMOD-001 §1
const ADR_ID = 'HMOD-001';
const PACKAGE_FILE_RE = /^src\/packages\/[a-z0-9]+(?:-[a-z0-9]+)*\/.+/;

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

export default {
  rules: {
    'hmod-source-layout': {
      description:
        'Every governed file under src/ sits inside a kebab-case Package folder directly under src/packages/; src/packages/ itself holds no source file.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          if (!file.startsWith('src/') || PACKAGE_FILE_RE.test(file)) continue;
          ctx.report.violation({
            message: `'${file}' sits outside a Package — move it into src/packages/<package-name>/ (HMOD-001 [hmod-source-layout]).`,
            file,
          });
        }
      },
    },
  },
} satisfies RuleSet;
