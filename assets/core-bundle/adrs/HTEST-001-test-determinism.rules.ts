/// <reference path="../rules.d.ts" />

// decision: HTEST-001 §1
// decision: HTEST-001 §2
const ADR_ID = 'HTEST-001';
const TEST_FILE_RE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*)/;
const BANNED: { pattern: RegExp; what: string }[] = [
  {
    pattern: /\bvi\.(?:mock|doMock|unmock|spyOn|mocked|stubGlobal|stubEnv|useFakeTimers)\b/,
    what: 'a mock, spy or stub',
  },
  { pattern: /\bjest\.\w+/, what: 'a jest mock helper' },
  { pattern: /\.\w*Snapshot\s*\(/, what: 'a snapshot matcher' },
  { pattern: /\b(?:it|test|describe|suite)(?:\.\w+)*\.(?:skip|only|todo)\b/, what: 'a skipped, focused or todo test' },
  { pattern: /\b(?:xit|xdescribe|fit|fdescribe)\s*\(/, what: 'a skipped or focused test' },
  { pattern: /\bDate\.now\s*\(|\bnew Date\s*\(\s*\)/, what: 'an ambient clock read' },
  { pattern: /\bperformance\.now\s*\(/, what: 'an ambient clock read' },
  { pattern: /\bMath\.random\s*\(/, what: 'ambient randomness' },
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
    'test-determinism': {
      description:
        'A governed test file uses no mock, spy, stub, snapshot, skipped or focused test, ambient clock or ambient randomness: every input is passed in, and every assertion checks real code against a written expected value.',
      severity: 'error',
      async check(ctx) {
        for (const file of (await governedFiles(ctx)).filter((path) => TEST_FILE_RE.test(path))) {
          const lines = (await ctx.readFile(file)).split('\n');
          lines.forEach((text, index) => {
            if (COMMENT_LINE_RE.test(text)) return;
            for (const { pattern, what } of BANNED) {
              const match = pattern.exec(text);
              if (!match) continue;
              ctx.report.violation({
                message: `'${match[0].trim()}' is ${what} — pass the value in, or write a hand-made stand-in in the test file (HTEST-001 [test-determinism]).`,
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
