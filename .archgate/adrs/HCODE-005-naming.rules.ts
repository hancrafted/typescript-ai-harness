/// <reference path="../rules.d.ts" />

// decision: HCODE-005 §2
const ADR_ID = 'HCODE-005';
const ABBREVIATIONS = ['Ms', 'Sec', 'Secs', 'Min', 'Mins', 'Px', 'Pct', 'Deg', 'Hz', 'Fps'];
const FULL_WORDS: Record<string, string> = {
  ms: 'Milliseconds',
  sec: 'Seconds',
  secs: 'Seconds',
  min: 'Minutes or Minimum',
  mins: 'Minutes',
  px: 'Pixels',
  pct: 'Percent',
  deg: 'Degrees',
  hz: 'Hertz',
  fps: 'FramesPerSecond',
};
const DECLARATION_RE =
  /\b(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)|\b([A-Za-z_$][\w$]*)\s*[?]?\s*:\s*(?:number|bigint)\b/g;
const CAMEL_SUFFIX_RE = new RegExp(`[a-z0-9](${ABBREVIATIONS.join('|')})$`);
const SNAKE_SUFFIX_RE = new RegExp(`_(${ABBREVIATIONS.join('|')})$`, 'i');
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*)/;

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

function abbreviatedUnit(name: string): string | null {
  const match = CAMEL_SUFFIX_RE.exec(name) ?? SNAKE_SUFFIX_RE.exec(name);
  return match ? match[1] : null;
}

export default {
  rules: {
    'unit-suffix-in-full': {
      description:
        'A declared identifier never ends in an abbreviated unit (Ms, Sec, Min, Px, Pct, Deg, Hz, Fps) in any casing: the unit is a suffix spelled in full.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          const lines = (await ctx.readFile(file)).split('\n');
          lines.forEach((text, index) => {
            if (COMMENT_LINE_RE.test(text)) return;
            for (const match of text.matchAll(DECLARATION_RE)) {
              const name = match[1] ?? match[2];
              const unit = abbreviatedUnit(name);
              if (!unit) continue;
              ctx.report.violation({
                message: `'${name}' abbreviates its unit '${unit}' — spell it in full (${FULL_WORDS[unit.toLowerCase()]}) (HCODE-005 [unit-suffix-in-full]).`,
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
