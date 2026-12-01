/// <reference path="../rules.d.ts" />

// decision: HADR-002 §1
// decision: HADR-002 §2
// decision: HADR-002 §3
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const RULES_GLOB = '.archgate/adrs/*.rules.ts';
const ADRS_DIR = '.archgate/adrs/';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;
const RULES_BASENAME_RE = /^[A-Z][A-Z0-9]*-\d{3}-.+\.rules\.ts$/;
const RULES_TEST_BASENAME_RE = /^[A-Z][A-Z0-9]*-\d{3}-.+\.rules\.test\.ts$/;
const BUILTIN_DOMAINS = ['architecture', 'backend', 'data', 'frontend', 'general'];
const REQUIRED_KEYS = ['type', 'id', 'title', 'domain', 'rules', 'files', 'description'];
const GLOB_KEYS = ['files', 'paths'];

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
    'adr-governed-files': {
      description:
        '.archgate/adrs/ is flat and fully ADR-shaped: every non-hidden file is a top-level <PREFIX>-<NNN>-<slug> .md / .rules.ts / .rules.test.ts, and every rules/test file has its backing ADR markdown — archgate discovers ADRs by frontmatter, so a misnamed or nested file may still act while this contract cannot see it.',
      severity: 'error',
      async check(ctx) {
        const entries = await ctx.glob(`${ADRS_DIR}**`);
        const present = new Set(entries);
        for (const entry of entries) {
          const base = basename(entry);
          if (base.startsWith('.')) continue; // editor/OS droppings — not governance surface
          if (entry.slice(ADRS_DIR.length).includes('/')) {
            ctx.report.violation({
              message: `'${entry}' sits in a subdirectory — .archgate/adrs/ is flat; the contract's rules do not reach nested files (HADR-002 [adr-governed-files]).`,
              file: entry,
            });
            continue;
          }
          if (RULES_BASENAME_RE.test(base) || RULES_TEST_BASENAME_RE.test(base)) {
            const backing = `${ADRS_DIR}${base.replace(/\.rules(\.test)?\.ts$/, '.md')}`;
            if (!present.has(backing)) {
              ctx.report.violation({
                message: `'${base}' has no backing ADR '${basename(backing)}' — remove it or restore the ADR; an ADR-less rules file is silently inert (HADR-002 [adr-governed-files]).`,
                file: entry,
              });
            }
            continue;
          }
          if (!ADR_BASENAME_RE.test(base)) {
            ctx.report.violation({
              message: `'${base}' does not match the ADR bundle shape <PREFIX>-<NNN>-<slug>.{md,rules.ts,rules.test.ts} — archgate may still discover it while this contract cannot govern it (HADR-002 [adr-governed-files]).`,
              file: entry,
            });
          }
        }
      },
    },

    'adr-frontmatter': {
      description:
        'ADR frontmatter: type/id/title/domain/rules/files/description present non-empty, type: adr leads, id matches filename prefix, domain registered, rules:true ⇔ sibling .rules.ts.',
      severity: 'error',
      async check(ctx) {
        let registered = BUILTIN_DOMAINS;
        try {
          const cfg = (await ctx.readJSON('.archgate/config.json')) as { domains?: Record<string, string> };
          registered = [...BUILTIN_DOMAINS, ...Object.keys(cfg?.domains ?? {})];
        } catch {
          // config.json optional — built-ins only
        }
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        const allRules = await ctx.glob(RULES_GLOB);
        for (const file of files) {
          const content = await ctx.readFile(file);
          const fm = extractFrontmatter(content);
          if (fm === null) {
            ctx.report.violation({ message: `ADR has no YAML frontmatter block (HADR-002 [adr-frontmatter]).`, file });
            continue;
          }
          for (const key of REQUIRED_KEYS) {
            const val = getFrontmatterValue(fm, key);
            if (val === null || val === '') {
              ctx.report.violation({
                message: `ADR frontmatter is missing or has an empty required key '${key}' (HADR-002 [adr-frontmatter]).`,
                file,
              });
            }
          }
          const firstKey = fm
            .split(/\r?\n/)
            .map((l) => l.match(/^([a-z]+)[ \t]*:/)?.[1])
            .find((k): k is string => k !== undefined);
          if (firstKey !== 'type') {
            ctx.report.violation({
              message: `ADR frontmatter must lead with 'type', found '${firstKey ?? 'none'}' (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
          const type = getFrontmatterValue(fm, 'type');
          if (type !== null && type !== 'adr') {
            ctx.report.violation({
              message: `ADR frontmatter 'type' must be 'adr', found '${type}' (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
          const id = getFrontmatterValue(fm, 'id');
          if (id && !basename(file).startsWith(`${id}-`)) {
            ctx.report.violation({
              message: `ADR id '${id}' does not match the filename prefix of '${basename(file)}' (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
          const domain = getFrontmatterValue(fm, 'domain');
          if (domain && !registered.includes(domain)) {
            ctx.report.violation({
              message: `ADR domain '${domain}' is not a registered domain (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
          const rulesVal = getFrontmatterValue(fm, 'rules');
          const sibling = file.replace(/\.md$/, '.rules.ts');
          const hasSibling = allRules.includes(sibling);
          if (rulesVal === 'true' && !hasSibling) {
            ctx.report.violation({
              message: `ADR declares rules: true but sibling '${basename(sibling)}' does not exist (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
          if (rulesVal !== 'true' && hasSibling) {
            ctx.report.violation({
              message: `Sibling '${basename(sibling)}' exists but the ADR does not declare rules: true (HADR-002 [adr-frontmatter]).`,
              file,
            });
          }
        }
      },
    },

    'adr-glob-inline': {
      description:
        'files: and paths:, when present, are inline YAML flow lists (e.g. files: ["glob"]) — a bare, block-style, or null value parses as empty here and silently drops that channel\'s scope (§2). Anchored to the §2 anchor, not an item number, so renumbering cannot stale this reference.',
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const fm = extractFrontmatter(await ctx.readFile(file));
          if (fm === null) continue; // adr-frontmatter owns the missing-frontmatter finding
          for (const key of GLOB_KEYS) {
            const m = fm.match(new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm'));
            if (m && !/^\[.*\]$/.test(m[1].trim())) {
              ctx.report.violation({
                message: `ADR '${key}:' must be an inline flow list like ${key}: ["glob"] — a bare, block-style, or null value parses as empty and silently drops the scope (HADR-002 [adr-glob-inline]).`,
                file,
              });
            }
          }
        }
      },
    },
  },
} satisfies RuleSet;
