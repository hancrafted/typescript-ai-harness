/// <reference path="../rules.d.ts" />

// decision: HMOD-003 §1
// decision: HMOD-003 §2
const ADR_ID = 'HMOD-003';
const PACKAGES = 'src/packages/';
const TYPES_FILE_RE = /\.types\.[cm]?tsx?$/;
const TEST_FILE_RE = /\.test\.[cm]?[jt]sx?$/;
const EXPORTED_TYPE_RE =
  /^export\s+(?:default\s+interface\b|(?:declare\s+)?(?:interface|enum|const\s+enum)\b|(?:declare\s+)?type\s+[A-Za-z_$])/;
const RUNTIME_EXPORT_RE =
  /^export\s+(?:default\s+(?!interface\b|type\b)|(?:declare\s+)?(?:async\s+)?(?:const|let|var|function|class)\b)/;
const RUNTIME_IMPORT_RE = /^import\s+(?!type\b)/;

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

function problems(file: string, lines: string[]): { line: number; text: string }[] {
  const types = TYPES_FILE_RE.test(file);
  return lines.flatMap((text, index) => {
    const line = index + 1;
    if (!types && EXPORTED_TYPE_RE.test(text))
      return [{ line, text: 'An exported type declaration lives in a .types file — move it there and re-export it' }];
    if (types && RUNTIME_EXPORT_RE.test(text))
      return [{ line, text: 'A .types file exports no runtime value — move the value to a .pure or .impure file' }];
    if (types && RUNTIME_IMPORT_RE.test(text))
      return [{ line, text: 'A .types file takes only type-only imports — write import type' }];
    return [];
  });
}

export default {
  rules: {
    'hmod-types-placement': {
      description:
        'Inside a Package, every exported interface, type alias or enum lives in a .types file, and a .types file holds only declarations: no runtime export and no runtime import.',
      severity: 'error',
      async check(ctx) {
        for (const file of await governedFiles(ctx)) {
          if (!file.startsWith(PACKAGES) || TEST_FILE_RE.test(file)) continue;
          for (const found of problems(file, (await ctx.readFile(file)).split('\n'))) {
            ctx.report.violation({
              message: `${found.text} (HMOD-003 [hmod-types-placement]).`,
              file,
              line: found.line,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
