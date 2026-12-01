import { describe, expect, it } from 'vitest';

import { decideTypescript } from './typescript-policy';

describe('decideTypescript - success cases', () => {
  it('installs TypeScript 7 when nothing needs the compiler API', () => {
    expect(decideTypescript({ apiDependentTools: [] })).toEqual({ install: 'typescript@7', notice: undefined });
  });

  it('installs TypeScript 6 with a notice naming the tool when one needs the compiler API', () => {
    const decision = decideTypescript({ apiDependentTools: ['ts-jest'] });
    expect(decision.install).toBe('typescript@6');
    expect(decision.notice).toMatch(/ts-jest/);
  });
});

describe('decideTypescript - failure cases', () => {
  it('never downgrades an installed TypeScript 7 for an API-dependent tool', () => {
    expect(decideTypescript({ apiDependentTools: ['next'], typescriptMajor: 7 })).toEqual({
      install: undefined,
      notice: undefined,
    });
  });
});

describe('decideTypescript - edge cases', () => {
  it('keeps an installed TypeScript 6 and still tells the user why', () => {
    const decision = decideTypescript({ apiDependentTools: ['typedoc'], typescriptMajor: 6 });
    expect(decision.install).toBeUndefined();
    expect(decision.notice).toMatch(/typedoc/);
  });

  it('moves an installed TypeScript 6 up to 7 when nothing needs the compiler API', () => {
    expect(decideTypescript({ apiDependentTools: [], typescriptMajor: 6 }).install).toBe('typescript@7');
  });

  it('keeps an installed TypeScript 7 when nothing needs the compiler API', () => {
    expect(decideTypescript({ apiDependentTools: [], typescriptMajor: 7 }).install).toBeUndefined();
  });

  it('moves an older TypeScript up to 6 for an API-dependent tool', () => {
    expect(decideTypescript({ apiDependentTools: ['vue-tsc'], typescriptMajor: 5 }).install).toBe('typescript@6');
  });
});
