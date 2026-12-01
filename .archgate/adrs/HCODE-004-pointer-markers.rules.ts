/// <reference path="../rules.d.ts" />

// decision: HCODE-004 §1
// decision: HCODE-004 §2
const ADR_ID = 'HCODE-004';
const ADR_GLOB = '.archgate/adrs/*.md';
const POINTER_LINE_RE = /^\s*(?:\/\/|\/\*)\s*(decision|spec|evidence):\s*(.*?)\s*(?:\*\/)?\s*$/;
const URL_RE = /^[a-z][a-z0-9+.-]*:\/\//i;
const ADR_SECTION_RE = /^([A-Z][A-Z0-9]*-\d{3}) §(\d+)(?:\.(\d+))?$/;
const DECISION_RECORD_RE = /^docs\/decision-records\/[^\s#]+\.md$/;
const SPEC_RE = /^([^\s#]+\.md)#([a-z0-9_-]+)$/;
const REPO_PATH_RE = /^[^\s#]+$/;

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

async function exists(ctx: RuleContext, path: string): Promise<boolean> {
  if (path.startsWith('/') || path.split('/').includes('..')) return false;
  try {
    await ctx.readFile(path);
    return true;
  } catch {
    return false;
  }
}

function githubSlugs(markdown: string): Set<string> {
  const slugs = new Set<string>();
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const base = heading[1]
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : `${base}-${count}`);
  }
  return slugs;
}

function decisionHas(markdown: string, section: number, item: number | null): boolean {
  const decision = /^## Decision\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(markdown)?.[1] ?? '';
  const anchor = new RegExp(`^### ${section}\\.\\s[^\\n]*$([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, 'm').exec(decision);
  if (!anchor) return false;
  return item === null || new RegExp(`^${item}\\.\\s`, 'm').test(anchor[1]);
}

async function decisionProblem(ctx: RuleContext, target: string): Promise<string | null> {
  if (DECISION_RECORD_RE.test(target)) return (await exists(ctx, target)) ? null : `${target} does not exist`;
  const section = ADR_SECTION_RE.exec(target);
  if (!section) return 'decision: takes `<ADR-ID> §<n>[.<m>]` or a `docs/decision-records/<file>.md` path';
  const [, id, n, m] = section;
  const adr = (await ctx.glob(ADR_GLOB)).find((file) => file.startsWith(`.archgate/adrs/${id}-`));
  if (!adr) return `no ADR ${id} under .archgate/adrs/`;
  const found = decisionHas(await ctx.readFile(adr), Number(n), m ? Number(m) : null);
  return found ? null : `${id} has no Decision §${m ? `${n}.${m}` : n}`;
}

async function specProblem(ctx: RuleContext, target: string): Promise<string | null> {
  const spec = SPEC_RE.exec(target);
  if (!spec) return 'spec: takes `<repo path>.md#<heading-slug>`';
  if (!(await exists(ctx, spec[1]))) return `${spec[1]} does not exist`;
  return githubSlugs(await ctx.readFile(spec[1])).has(spec[2]) ? null : `${spec[1]} has no heading #${spec[2]}`;
}

async function evidenceProblem(ctx: RuleContext, target: string): Promise<string | null> {
  if (!REPO_PATH_RE.test(target)) return 'evidence: takes one repo-relative path';
  return (await exists(ctx, target)) ? null : `${target} does not exist`;
}

const TARGET_CHECKS: Record<string, (ctx: RuleContext, target: string) => Promise<string | null>> = {
  decision: decisionProblem,
  spec: specProblem,
  evidence: evidenceProblem,
};

async function pointerProblem(ctx: RuleContext, label: string, target: string, next: string): Promise<string | null> {
  if (URL_RE.test(target))
    return `${target} is an external URL; record the source in a repo doc and point at it with evidence:`;
  const problem = await TARGET_CHECKS[label](ctx, target);
  if (problem) return problem;
  return next.trim() === '' ? 'a pointer sits directly above the code it explains, with no blank line under it' : null;
}

export default {
  rules: {
    'pointer-targets': {
      description:
        'Every pointer marker (decision:, spec:, evidence:) in a governed file names one target of its kind, and the target resolves offline: an ADR Decision anchor or decision record, a markdown heading, or a repo file. External URLs fail.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          const lines = (await ctx.readFile(file)).split('\n');
          for (const [index, text] of lines.entries()) {
            const pointer = POINTER_LINE_RE.exec(text);
            if (!pointer) continue;
            const problem = await pointerProblem(ctx, pointer[1], pointer[2], lines[index + 1] ?? '');
            if (!problem) continue;
            ctx.report.violation({
              message: `Pointer marker: ${problem}; repoint it or remove it (HCODE-004 [pointer-targets]).`,
              file,
              line: index + 1,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
