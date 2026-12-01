/// <reference path="../rules.d.ts" />

// decision: HCODE-003 §1
// decision: HCODE-003 §3
// decision: HCODE-003 §4
const ADR_ID = 'HCODE-003';
const PROVENANCE = '(HCODE-003 [no-comments])';
const LADDER = 'Ladder: HCODE-003 §2; names: HCODE-005.';
const ADR_FILE = '.archgate/adrs/HCODE-003-comments.md';
const REGISTRY_HEADER = /^\|\s*Marker\s*\|\s*Read by\s*\|/;

const MARKER_REGISTRY = [
  '// ARRANGE',
  '// ACT',
  '// ASSERT',
  '// @ts-expect-error',
  '{/* @ts-expect-error */}',
  '/// <reference … />',
  '// <label>: <target>',
  '/* <label>: <target> */',
];

const AAA_MARKERS = ['ARRANGE', 'ACT', 'ASSERT'];
const TS_EXPECT_ERROR = '@ts-expect-error';
const REFERENCE_BARE = /^\/ <reference (?:path|types|lib|no-default-lib)="[^"]*" \/>$/;
const REFERENCE_OPEN = /^\/ <reference\b/;
const SUPPRESSION_DIRECTIVE = /^\s*(?:(?:eslint|oxlint)-(?:disable|enable)|fallow-(?:ignore|override-threshold))\b/;
const POINTER_OPEN = /^\s*(?:decision|spec|evidence):/;

const GENERIC_ARROW_PARAMETERS = /^[A-Za-z_$][\w$]*>\s*\((?:[^()]|\([^()]*\))*\)\s*(?::[^=]*)?=>/;

const SCRIPT_EXTENSION = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const JSX_EXTENSION = /\.[jt]sx$/;
const CSS_EXTENSION = /\.css$/;
const REGEX_AFTER_WORDS = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
]);

const HELP = {
  exportDoc: [
    'Exported declaration JSDoc',
    'Move the contract into the type and a test named for it, then delete the comment. A library entry point that needs API docs is listed in harness.config.json "jsdocGlobs".',
  ],
  localDoc: [
    'Non-exported declaration JSDoc',
    'Delete it if it restates the code; otherwise rename so the name says it, or add a pointer marker (HCODE-004).',
  ],
  body: [
    'In-body comment',
    'Extract a named constant or function that says it, or add a pointer marker on the line above (HCODE-004). The narrative of a change goes to the commit body.',
  ],
  header: [
    'File header comment',
    'Delete it, or turn each cited reason into a pointer marker above the first statement (HCODE-004); a module says what it is through its name.',
  ],
  trailing: [
    'Marker with trailing text',
    'Strip the text after the marker and move it down the ladder; in a test the text goes into the it name.',
  ],
  css: ['CSS comment', 'Turn the value into a named token, or add a `/* decision: … */` pointer marker above it.'],
  jsx: ['JSX comment', 'Delete it, or extract a component named for it.'],
  catch: ['Comment in an empty catch', 'Remove the try if nothing throws, or handle the error explicitly, test first.'],
} as const;

type Position = keyof typeof HELP;

interface Comment {
  block: boolean;
  start: number;
  end: number;
  body: string;
}

interface Frame {
  mode: 'code' | 'template' | 'tag' | 'children';
  depth: number;
  nested: boolean;
  closing: boolean;
}

interface Scan {
  src: string;
  i: number;
  jsx: boolean;
  valueBefore: boolean;
  comments: Comment[];
  stack: Frame[];
}

interface Finding {
  line: number;
  text: string;
}

const frame = (mode: Frame['mode'], nested = true, closing = false): Frame => ({
  mode,
  depth: 0,
  nested,
  closing,
});
const top = (s: Scan) => s.stack[s.stack.length - 1];

function shebangEnd(src: string): number {
  if (!src.startsWith('#!')) return 0;
  const end = src.indexOf('\n');
  return end < 0 ? src.length : end;
}

function readLineComment(s: Scan): void {
  const found = s.src.indexOf('\n', s.i);
  const end = found < 0 ? s.src.length : found;
  s.comments.push({
    block: false,
    start: s.i,
    end,
    body: s.src.slice(s.i + 2, end),
  });
  s.i = end;
}

function readBlockComment(s: Scan): void {
  const close = s.src.indexOf('*/', s.i + 2);
  const bodyEnd = close < 0 ? s.src.length : close;
  const end = close < 0 ? s.src.length : close + 2;
  s.comments.push({
    block: true,
    start: s.i,
    end,
    body: s.src.slice(s.i + 2, bodyEnd),
  });
  s.i = end;
}

function readCommentAt(s: Scan): boolean {
  const pair = s.src.slice(s.i, s.i + 2);
  if (pair === '//') readLineComment(s);
  else if (pair === '/*') readBlockComment(s);
  else return false;
  return true;
}

function skipQuoted(s: Scan, quote: string, escapes: boolean): void {
  s.i++;
  while (s.i < s.src.length) {
    const ch = s.src[s.i];
    if (escapes && ch === '\\') s.i += 2;
    else if (ch === quote || (escapes && ch === '\n')) return void (s.i += ch === quote ? 1 : 0);
    else s.i++;
  }
}

function skipRegex(s: Scan): void {
  let inClass = false;
  s.i++;
  while (s.i < s.src.length && s.src[s.i] !== '\n') {
    const ch = s.src[s.i];
    if (ch === '\\') s.i++;
    else if (ch === '[' || ch === ']') inClass = ch === '[';
    else if (ch === '/' && !inClass) break;
    s.i++;
  }
  s.i++;
  while (/[a-z]/.test(s.src[s.i] ?? '')) s.i++;
}

function startsJsx(s: Scan): boolean {
  const rest = s.src.slice(s.i + 1, s.i + 120);
  if (rest.startsWith('>')) return true;
  if (/^[A-Za-z_$][\w$.:-]*(?:\s+extends\b|\s*,)/.test(rest)) return false;
  if (GENERIC_ARROW_PARAMETERS.test(rest)) return false;
  return /^[A-Za-z_$]/.test(rest);
}

function closeBrace(s: Scan): void {
  const current = top(s);
  s.i++;
  if (current.depth === 0 && current.nested) s.stack.pop();
  else current.depth--;
  s.valueBefore = true;
}

function readWord(s: Scan): void {
  const word = /^[\w$]+/.exec(s.src.slice(s.i))?.[0] ?? s.src[s.i];
  s.i += word.length;
  s.valueBefore = !REGEX_AFTER_WORDS.has(word);
}

function stepPunctuation(s: Scan, ch: string): void {
  if ((ch === '+' || ch === '-') && s.src[s.i + 1] === ch) {
    s.i += 2;
    return;
  }
  if (ch === '/') {
    if (s.valueBefore) s.i++;
    else skipRegex(s);
    s.valueBefore = !s.valueBefore;
    return;
  }
  if (ch === '<' && s.jsx && !s.valueBefore && startsJsx(s)) {
    s.stack.push(frame('tag'));
    s.i++;
    return;
  }
  s.valueBefore = ch === ')' || ch === ']';
  s.i++;
}

function stepCode(s: Scan): void {
  const ch = s.src[s.i];
  if (/\s/.test(ch)) s.i++;
  else if (readCommentAt(s)) return;
  else if (ch === "'" || ch === '"') {
    skipQuoted(s, ch, true);
    s.valueBefore = true;
  } else if (ch === '`') {
    s.stack.push(frame('template'));
    s.i++;
  } else if (ch === '{') {
    top(s).depth++;
    s.i++;
    s.valueBefore = false;
  } else if (ch === '}') closeBrace(s);
  else if (/[\w$]/.test(ch)) readWord(s);
  else stepPunctuation(s, ch);
}

function stepTemplate(s: Scan): void {
  const ch = s.src[s.i];
  if (ch === '\\') s.i += 2;
  else if (ch === '`') {
    s.stack.pop();
    s.i++;
    s.valueBefore = true;
  } else if (ch === '$' && s.src[s.i + 1] === '{') {
    s.stack.push(frame('code'));
    s.i += 2;
    s.valueBefore = false;
  } else s.i++;
}

function closeElement(s: Scan, tagFrames: number): void {
  s.stack.splice(s.stack.length - tagFrames, tagFrames);
  if (top(s).mode === 'code') s.valueBefore = true;
}

function stepTag(s: Scan): void {
  const ch = s.src[s.i];
  if (readCommentAt(s)) return;
  if (ch === '"' || ch === "'") skipQuoted(s, ch, false);
  else if (ch === '{') {
    s.stack.push(frame('code'));
    s.i++;
    s.valueBefore = false;
  } else if (ch === '/' && s.src[s.i + 1] === '>') {
    s.i += 2;
    closeElement(s, 1);
  } else if (ch === '>') {
    s.i++;
    if (top(s).closing) closeElement(s, 2);
    else s.stack[s.stack.length - 1] = frame('children');
  } else s.i++;
}

function stepChildren(s: Scan): void {
  const ch = s.src[s.i];
  if (ch === '{') {
    s.stack.push(frame('code'));
    s.valueBefore = false;
    s.i++;
  } else if (ch === '<') {
    const closing = s.src[s.i + 1] === '/';
    s.stack.push(frame('tag', true, closing));
    s.i += closing ? 2 : 1;
  } else s.i++;
}

const STEP: Record<Frame['mode'], (s: Scan) => void> = {
  code: stepCode,
  template: stepTemplate,
  tag: stepTag,
  children: stepChildren,
};

function scanScript(src: string, jsx: boolean): Comment[] {
  const s: Scan = {
    src,
    i: shebangEnd(src),
    jsx,
    valueBefore: false,
    comments: [],
    stack: [frame('code', false)],
  };
  while (s.i < src.length) STEP[top(s).mode](s);
  return s.comments;
}

function scanCss(src: string): Comment[] {
  const s: Scan = {
    src,
    i: 0,
    jsx: false,
    valueBefore: false,
    comments: [],
    stack: [],
  };
  while (s.i < src.length) {
    const ch = src[s.i];
    if (src.startsWith('/*', s.i)) readBlockComment(s);
    else if (ch === '"' || ch === "'") skipQuoted(s, ch, true);
    else s.i++;
  }
  return s.comments;
}

function blankComments(src: string, comments: Comment[]): string {
  const chars = src.split('');
  const ranges: [number, number][] = [[0, shebangEnd(src)], ...comments.map((c): [number, number] => [c.start, c.end])];
  for (const [start, end] of ranges) {
    for (let i = start; i < end; i++) if (chars[i] !== '\n') chars[i] = ' ';
  }
  return chars.join('');
}

const lineOf = (src: string, offset: number) => src.slice(0, offset).split('\n').length;

async function readOrNull(ctx: RuleContext, path: string): Promise<string | null> {
  try {
    return await ctx.readFile(path);
  } catch {
    return null;
  }
}

function markerVerdict(comment: Comment, jsxSlot: boolean): 'bare' | 'trailing' | null {
  const body = comment.body.trim();
  if (!comment.block && AAA_MARKERS.some((m) => body === m)) return 'bare';
  if (!comment.block && AAA_MARKERS.some((m) => new RegExp(`^${m}\\b`).test(body))) return 'trailing';
  if (!comment.block && REFERENCE_OPEN.test(comment.body))
    return REFERENCE_BARE.test(comment.body.trim()) ? 'bare' : 'trailing';
  if (comment.block && !jsxSlot) return null;
  if (body === TS_EXPECT_ERROR) return 'bare';
  return body.startsWith(TS_EXPECT_ERROR) ? 'trailing' : null;
}

function scriptPosition(code: string, src: string, comment: Comment, jsx: boolean): Position {
  const before = code.slice(0, comment.start).trimEnd();
  const after = code.slice(comment.end).trimStart();
  if (jsx && comment.block && before.endsWith('{') && after.startsWith('}')) return 'jsx';
  if (/\bcatch\s*(?:\([^()]*\))?\s*\{$/.test(before) && after.startsWith('}')) return 'catch';
  const docBlock = comment.block && comment.body.startsWith('*');
  if (docBlock && !/^[ \t]*\r?\n[ \t]*\r?\n/.test(src.slice(comment.end)))
    return after.startsWith('export') ? 'exportDoc' : 'localDoc';
  if (/^(?:(['"])use (?:client|server)\1;?\s*)*$/.test(before)) return 'header';
  return 'body';
}

const positionMessage = (position: Position) => `${HELP[position][0]}: ${HELP[position][1]} ${LADDER} ${PROVENANCE}`;

function scriptFinding(code: string, src: string, comment: Comment, jsx: boolean, jsdoc: boolean): string | null {
  const jsxSlot = jsx && code.slice(0, comment.start).trimEnd().endsWith('{');
  if (SUPPRESSION_DIRECTIVE.test(comment.body) || POINTER_OPEN.test(comment.body)) return null;
  const marker = markerVerdict(comment, jsxSlot);
  if (marker === 'bare') return null;
  if (marker === 'trailing') return positionMessage('trailing');
  const position = scriptPosition(code, src, comment, jsx);
  if (position === 'exportDoc' && jsdoc) return null;
  return positionMessage(position);
}

function cssFinding(comment: Comment): string | null {
  return POINTER_OPEN.test(comment.body) ? null : positionMessage('css');
}

async function findingsIn(ctx: RuleContext, file: string, jsdoc: boolean): Promise<Finding[]> {
  const src = await ctx.readFile(file);
  const css = CSS_EXTENSION.test(file);
  const jsx = JSX_EXTENSION.test(file);
  const comments = css ? scanCss(src) : scanScript(src, jsx);
  const code = blankComments(src, comments);
  const findings: Finding[] = [];
  for (const comment of comments) {
    const text = css ? cssFinding(comment) : scriptFinding(code, src, comment, jsx, jsdoc);
    if (text !== null) findings.push({ line: lineOf(src, comment.start), text });
  }
  return findings;
}

function governed(file: string): boolean {
  if (/(?:^|\/)fixtures\//.test(file) || /\.generated\./.test(file)) return false;
  return SCRIPT_EXTENSION.test(file) || CSS_EXTENSION.test(file);
}

function registryInAdr(markdown: string): string[] {
  const lines = markdown.split('\n').map((line) => line.trim());
  const start = lines.findIndex((line) => REGISTRY_HEADER.test(line));
  if (start < 0) return [];
  const rows = lines
    .slice(start + 2)
    .filter((_, index, rest) => rest.slice(0, index + 1).every((l) => l.startsWith('|')));
  return rows.flatMap((row) => [...(row.split('|')[1] ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]));
}

async function checkRegistryParity(ctx: RuleContext): Promise<void> {
  const documented = registryInAdr((await readOrNull(ctx, ADR_FILE)) ?? '');
  const missing = MARKER_REGISTRY.filter((m) => !documented.includes(m));
  const extra = documented.filter((m) => !MARKER_REGISTRY.includes(m));
  if (missing.length === 0 && extra.length === 0) return;
  const list = (items: string[]) => items.map((m) => `\`${m}\``).join(', ') || 'none';
  ctx.report.violation({
    message: `The marker registry table and the rule's registry differ — missing from the ADR table: ${list(missing)}; missing from the rule: ${list(extra)}. Change both together ${PROVENANCE}.`,
    file: ADR_FILE,
  });
}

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
    'no-comments': {
      description:
        'Governed code carries no prose comment, JSDoc included, in TS, JS and CSS: only a registered marker, bare, survives. Exported-declaration JSDoc is allowed in the files harness.config.json "jsdocGlobs" lists. Suppression directives (HCODE-002) and pointer targets (HCODE-004) are judged by their own ADRs.',
      severity: 'error',
      async check(ctx) {
        await checkRegistryParity(ctx);
        const jsdocFiles = await globAll(ctx, (await projectValues(ctx)).jsdocGlobs);
        for (const file of (await governedFiles(ctx)).filter(governed)) {
          for (const finding of await findingsIn(ctx, file, jsdocFiles.has(file))) {
            ctx.report.violation({ message: finding.text, file, line: finding.line });
          }
        }
      },
    },
  },
} satisfies RuleSet;
