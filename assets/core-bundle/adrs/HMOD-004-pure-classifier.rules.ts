/// <reference path="../rules.d.ts" />

// decision: HMOD-004 §2
const ADR_ID = 'HMOD-004';
const PURE_FILE_RE = /\.pure\.[cm]?[jt]sx?$/;
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*)/;
const AMBIENT_READS: { pattern: RegExp; what: string }[] = [
  { pattern: /\bMath\.random\b/, what: 'ambient randomness' },
  { pattern: /\bDate\.now\b|\bperformance\.now\b|\bnew Date\s*\(\s*\)/, what: 'a clock read' },
  { pattern: /\bnew Date\s*\(\s*\.\.\./, what: 'a Date constructor with a hidden arity' },
  {
    pattern:
      /\.(?:getFullYear|getMonth|getDate|getDay|getHours|getMinutes|getSeconds|getMilliseconds|getTimezoneOffset|toLocale\w*)\s*\(/,
    what: 'a host time zone or locale read',
  },
  { pattern: /\bIntl\.|\bglobalThis\b|\bprocess\.|\bwindow\.|\bReflect\.construct\b/, what: 'a host read' },
  { pattern: /\b(?:Math|Date)\s*\[|=\s*(?:Math|Date)\s*;/, what: 'an evasion of the Math or Date bans' },
];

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
    'pure-no-ambient-reads': {
      description:
        'A .pure file reads nothing its arguments do not supply: no Math.random, clock read, local-time or locale accessor, host global, or an alias or computed member that evades those bans.',
      severity: 'error',
      async check(ctx) {
        for (const file of (await governedFiles(ctx)).filter((path) => PURE_FILE_RE.test(path))) {
          (await ctx.readFile(file)).split('\n').forEach((text, index) => {
            if (COMMENT_LINE_RE.test(text)) return;
            for (const { pattern, what } of AMBIENT_READS) {
              const match = pattern.exec(text);
              if (!match) continue;
              ctx.report.violation({
                message: `'${match[0].trim()}' is ${what} — take the value as an argument (HMOD-004 [pure-no-ambient-reads]).`,
                file,
                line: index + 1,
              });
            }
          });
        }
      },
    },
  },
} satisfies RuleSet;
