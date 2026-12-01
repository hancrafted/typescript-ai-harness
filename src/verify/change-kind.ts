const escapeRegExp = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

const GLOB_PART: Record<string, string> = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*' };

/** A glob (`**`, `*`) as an anchored matcher over a slash-separated path. */
export function globMatcher(glob: string): RegExp {
  const source = glob
    .split(/(\*\*\/|\*\*|\*)/)
    .map((part) => GLOB_PART[part] ?? escapeRegExp(part))
    .join('');
  return new RegExp(`^${source}$`);
}

export interface ChangeKind {
  /** At least one path, and every path is Markdown. */
  docsOnly: boolean;
}

const DOCS_MATCHER = globMatcher('**/*.md');

export function changeKind(paths: readonly string[]): ChangeKind {
  return { docsOnly: paths.length > 0 && paths.every((path) => DOCS_MATCHER.test(path)) };
}

/** True when any changed path matches one of the globs. */
export function touches(paths: readonly string[], globs: readonly string[]): boolean {
  const matchers = globs.map(globMatcher);
  return paths.some((path) => matchers.some((matcher) => matcher.test(path)));
}
