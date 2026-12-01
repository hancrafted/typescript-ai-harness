import type { Facts } from './facts';

export const TS_NATIVE = 'typescript@7';
export const TS_COMPILER_API = 'typescript@6';

export interface TypescriptDecision {
  install: string | undefined;
  notice: string | undefined;
}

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
