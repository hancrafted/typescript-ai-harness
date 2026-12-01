/// <reference path="../rules.d.ts" />

// decision: HCODE-002 §1
const ADR_ID = 'HCODE-002';
const DIRECTIVE_RE =
  /(?:\/\/|\/\*|<!--)[ \t*]*((?:eslint|oxlint)-(?:disable|enable)(?:-next-line|-line)?|fallow-(?:ignore-next-line|ignore-file|ignore-start|ignore-end|override-threshold-next-line))\b/;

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
    'no-suppression-directives': {
      description:
        'No governed file carries an inline suppression directive of eslint, oxlint or fallow, in any comment form. A rule that is wrong for a class of files is turned off in the tool config behind a glob, with its reason.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          const lines = (await ctx.readFile(file)).split('\n');
          lines.forEach((text, index) => {
            const match = DIRECTIVE_RE.exec(text);
            if (!match) return;
            ctx.report.violation({
              message: `Inline suppression '${match[1]}' — delete it and fix the code, or turn the rule off in the tool config behind a glob with its reason (HCODE-002 [no-suppression-directives]).`,
              file,
              line: index + 1,
            });
          });
        }
      },
    },
  },
} satisfies RuleSet;
