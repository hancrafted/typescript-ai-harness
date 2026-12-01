/// <reference path="../rules.d.ts" />

// decision: HDEP-002 §1
// decision: HDEP-002 §2
const ADR_ID = 'HDEP-002';
const PACKAGE_JSON = 'package.json';
const NPMRC = '.npmrc';
const DEP_FIELDS = ['dependencies', 'devDependencies'] as const;
const SEMVER_CORE = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z-.]+)?(?:\+[0-9A-Za-z-.]+)?`;
const ALLOWED_RANGE_RE = new RegExp(`^~?${SEMVER_CORE}$`);
const SAVE_PREFIX_RE = /^\s*save-prefix\s*=\s*~\s*$/m;

async function isExempt(ctx: RuleContext, file: string): Promise<boolean> {
  try {
    const raw = (await ctx.readJSON('harness.config.json')) as { adrExemptions?: Record<string, unknown> };
    const globs = raw?.adrExemptions?.[ADR_ID];
    if (!Array.isArray(globs)) return false;
    if (globs.includes(file)) return true;
    const matched = await Promise.all(globs.map((glob) => ctx.glob(String(glob))));
    return matched.flat().includes(file);
  } catch {
    return false;
  }
}

async function readOrNull(ctx: RuleContext, path: string): Promise<string | null> {
  try {
    return await ctx.readFile(path);
  } catch {
    return null;
  }
}

function rangeViolations(pkg: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const field of DEP_FIELDS) {
    const deps = pkg[field];
    if (deps === undefined) continue;
    if (typeof deps !== 'object' || deps === null || Array.isArray(deps)) {
      found.push(`'${field}' must be an object mapping package name to range`);
      continue;
    }
    for (const [name, value] of Object.entries(deps as Record<string, unknown>)) {
      if (!ALLOWED_RANGE_RE.test(String(value))) {
        found.push(`${field}.${name} uses '${String(value)}' — only '~x.y.z' or an exact 'x.y.z' is allowed`);
      }
    }
  }
  return found;
}

export default {
  rules: {
    'dependency-range-form': {
      description:
        'Every dependencies and devDependencies entry in package.json is a ~x.y.z tilde range or an exact x.y.z pin; carets, wildcards, dist-tags, comparison ranges, URLs and file:/link: specs fail.',
      severity: 'error',
      async check(ctx) {
        const raw = await readOrNull(ctx, PACKAGE_JSON);
        if (raw === null || (await isExempt(ctx, PACKAGE_JSON))) return;
        let pkg: Record<string, unknown>;
        try {
          pkg = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          ctx.report.violation({
            message: `package.json is not valid JSON, so its ranges cannot be checked (HDEP-002 [dependency-range-form]).`,
            file: PACKAGE_JSON,
          });
          return;
        }
        for (const problem of rangeViolations(pkg)) {
          ctx.report.violation({ message: `${problem} (HDEP-002 [dependency-range-form]).`, file: PACKAGE_JSON });
        }
      },
    },
    'npmrc-save-prefix': {
      description: 'The project .npmrc sets save-prefix=~, so a plain npm install writes a tilde range.',
      severity: 'error',
      async check(ctx) {
        if (await isExempt(ctx, NPMRC)) return;
        const npmrc = await readOrNull(ctx, NPMRC);
        if (npmrc !== null && SAVE_PREFIX_RE.test(npmrc)) return;
        ctx.report.violation({
          message: `.npmrc has no 'save-prefix=~' line — add it, so npm install writes a tilde range (HDEP-002 [npmrc-save-prefix]).`,
          file: NPMRC,
        });
      },
    },
  },
} satisfies RuleSet;
