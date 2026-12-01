/// <reference path="../rules.d.ts" />

// decision: HADR-001 §3
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;
const MAX_ADR_CHARS = 12_000;

function basename(p: string): string {
  return p.split('/').pop() ?? p;
}

function adrFiles(files: string[]): string[] {
  return files.filter((f) => ADR_BASENAME_RE.test(basename(f)));
}

function extractFrontmatter(content: string): string | null {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? m[1] : null;
}

function getFrontmatterValue(fm: string, key: string): string | null {
  const re = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm');
  const m = fm.match(re);
  if (!m) return null;
  return m[1]
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

export default {
  rules: {
    'adr-size-budget': {
      description:
        'An ADR markdown file stays under the character budget — its whole body loads into agent context on every Read matching its paths:, so length is a cost paid per Read, not per commit.',
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          // Code points, not UTF-16 units: the 📜 rule markers are astral and
          // would otherwise each count twice against the budget.
          const size = [...(await ctx.readFile(file))].length;
          if (size > MAX_ADR_CHARS) {
            ctx.report.violation({
              message: `ADR is ${size} characters, over the ${MAX_ADR_CHARS}-character budget — split Disciplines by glob into a second ADR, or compress prose to one-line imperatives (HADR-001 [adr-size-budget]).`,
              file,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
