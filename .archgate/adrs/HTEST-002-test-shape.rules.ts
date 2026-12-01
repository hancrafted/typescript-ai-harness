/// <reference path="../rules.d.ts" />

// decision: HTEST-002 §1
// decision: HTEST-002 §2
const ADR_ID = 'HTEST-002';
const TEST_FILE_RE = /\.test\.[cm]?[jt]sx?$/;
const BLOCKS = ['success cases', 'failure cases', 'edge cases'];
const MARKERS = ['ARRANGE', 'ACT', 'ASSERT'];
const COLUMN_ZERO_DESCRIBE_RE = /^describe(?:\.\w+)*\(\s*(['"`])(.*?)\1/;
const TEST_START_RE = /^\s*(?:it|test)(?:\.\w+)*(?:\([\s\S]*?\))?\s*\(/;
const BLOCK_START_RE = /^\s*describe(?:\.\w+)*\(/;
const ANY_CASE_MARKER_RE = /^\s*\/\/\s*(arrange|act|assert)\b(.*)$/i;
const SECOND_MARKER_RE = /\b(arrange|act|assert)\b/i;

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

function laneSibling(file: string): string {
  const lane = /\.(slow|build)\.test\.([cm]?[jt]sx?)$/.exec(file);
  return lane ? file.replace(lane[0], `.test.${lane[2]}`) : file.replace(/\.test\.([cm]?[jt]sx?)$/, '.slow.test.$1');
}

interface Body {
  line: number;
  markers: string[];
  malformed: string[];
}

function testBodies(lines: string[]): Body[] {
  const bodies: Body[] = [];
  let current: Body | null = null;
  lines.forEach((text, index) => {
    if (TEST_START_RE.test(text)) {
      current = { line: index + 1, markers: [], malformed: [] };
      bodies.push(current);
      return;
    }
    if (BLOCK_START_RE.test(text)) {
      current = null;
      return;
    }
    const marker = ANY_CASE_MARKER_RE.exec(text);
    if (current === null || marker === null) return;
    const word = marker[1];
    if (word !== word.toUpperCase() || SECOND_MARKER_RE.test(marker[2])) current.malformed.push(text.trim());
    else current.markers.push(word);
  });
  return bodies;
}

async function testFiles(ctx: RuleContext): Promise<string[]> {
  return (await governedFiles(ctx)).filter((file) => TEST_FILE_RE.test(file));
}

export default {
  rules: {
    'suite-three-blocks': {
      description:
        'Every governed test file splits at top level into the describe blocks success cases, failure cases and edge cases, once each, with no fourth name; a lane file (*.slow.test.ts, *.build.test.ts) and its fast sibling hold the three between them.',
      severity: 'error',
      async check(ctx) {
        const files = await testFiles(ctx);
        const blocksOf = new Map<string, string[]>();
        for (const file of files) {
          const seen: string[] = [];
          blocksOf.set(file, seen);
          (await ctx.readFile(file)).split('\n').forEach((text, index) => {
            const name = COLUMN_ZERO_DESCRIBE_RE.exec(text)?.[2];
            if (name === undefined) return;
            if (!BLOCKS.includes(name) || seen.includes(name)) {
              ctx.report.violation({
                message: `Top-level describe '${name}' is ${seen.includes(name) ? 'a repeat' : 'not one of success cases, failure cases, edge cases'} — fold it into the block it belongs to (HTEST-002 [suite-three-blocks]).`,
                file,
                line: index + 1,
              });
            }
            seen.push(name);
          });
        }
        for (const file of files) {
          const held = [...(blocksOf.get(file) ?? []), ...(blocksOf.get(laneSibling(file)) ?? [])];
          const missing = BLOCKS.filter((name) => !held.includes(name));
          if (missing.length === 0) continue;
          ctx.report.violation({
            message: `Test file has no top-level describe '${missing.join("', '")}' — every suite splits into success cases, failure cases and edge cases (HTEST-002 [suite-three-blocks]).`,
            file,
          });
        }
      },
    },
    'test-body-aaa': {
      description:
        'Every it/test body in a governed test file carries // ARRANGE, // ACT and // ASSERT, uppercase, exactly once each, in that order, one marker per comment.',
      severity: 'error',
      async check(ctx) {
        for (const file of await testFiles(ctx)) {
          for (const body of testBodies((await ctx.readFile(file)).split('\n'))) {
            for (const comment of body.malformed) {
              ctx.report.violation({
                message: `Marker comment '${comment}' must be exactly one uppercase marker on its own (HTEST-002 [test-body-aaa]).`,
                file,
                line: body.line,
              });
            }
            if (body.malformed.length > 0 || body.markers.join() === MARKERS.join()) continue;
            ctx.report.violation({
              message: `Test body carries [${body.markers.join(', ')}] — it needs // ARRANGE, // ACT, // ASSERT exactly once each, in that order (HTEST-002 [test-body-aaa]).`,
              file,
              line: body.line,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
