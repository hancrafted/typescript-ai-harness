import type { Facts } from './facts';

export const TS_NATIVE = 'typescript@7';
export const TS_COMPILER_API = 'typescript@6';

/** What the baseline does about TypeScript: a package spec to install (or none) and a notice for the user. */
export interface TypescriptDecision {
  install: string | undefined;
  notice: string | undefined;
}

/**
 * TypeScript 7 (native) unless a tool needs the compiler API, then TS 6 with a
 * notice. An installed TypeScript is never downgraded: a newer or equal major
 * is kept untouched, and only an older one is moved up.
 */
export function decideTypescript(facts: Pick<Facts, 'apiDependentTools' | 'typescriptMajor'>): TypescriptDecision {
  const { apiDependentTools: tools, typescriptMajor: installed = 0 } = facts;
  const wantsApi = tools.length > 0;
  const target = wantsApi ? 6 : 7;
  return {
    install: installed >= target ? undefined : wantsApi ? TS_COMPILER_API : TS_NATIVE,
    notice: wantsApi && installed < 7 ? apiNotice(tools) : undefined,
  };
}

const apiNotice = (tools: string[]): string =>
  `TypeScript 6 is used because ${tools.join(', ')} needs the TypeScript compiler API, which TypeScript 7 does not offer yet.`;
