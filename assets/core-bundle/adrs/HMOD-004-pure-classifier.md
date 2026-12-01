---
type: adr
id: HMOD-004
title: 'The pure Classifier'
domain: harness-module
rules: true
files: ['src/**/*.pure.*', 'harness.config.json']
paths: ['src/**/*.pure.*']
description: 'A .pure file holds members whose result is a function of their arguments alone: no ambient read, no Node builtin, no import of an .impure file, no mutation of arguments or module state.'
---

# The pure Classifier

## Context

A deterministic function is the cheapest code to test and to trust: same input, same output, no setup. The `.pure` classifier claims that property for a whole file, so the claim must hold mechanically where it can, and as a review duty where it cannot.

## Decision

### 1. The admission boundary

1. A member is admissible in a `.pure` file only if its result is a function of its arguments alone.
2. Every value the file cannot derive (an instant, a seed, a locale) MUST arrive as an argument.

### 2. No ambient reads (📜 Rule: `pure-no-ambient-reads`)

1. A `.pure` file MUST NOT read `Math.random`, `Date.now`, `performance.now` or the zero-argument `Date` constructor.
2. A supplied `Date` is read only through `getUTC*` accessors; local-time accessors and locale formatters are banned.
3. Host globals (`globalThis`, `process`, `window`, `Intl`) and evasions (an alias of `Math` or `Date`, a computed member, `Reflect.construct`, a spread into `new Date`) are banned.

### 3. No effects

1. A `.pure` file MUST NOT import a Node builtin or an `.impure` file.
2. A `.pure` file MUST NOT mutate its arguments or hold module-level state.

## Do's and Don'ts

### Do's

1. **DO** take every value the file cannot derive as an argument. (Decision 1)
2. **DO** pass an instant into a function that needs a time. (Decision 2, 📜 Rule: `pure-no-ambient-reads`)
3. **DO** return a new value rather than modify an argument. (Decision 3)

### Don'ts

1. **DON'T** call anything whose result can vary for the same arguments. (Decision 1)
2. **DON'T** alias `Math` or `Date`, compute a member name, or reach a host global. (Decision 2)
3. **DON'T** import `node:fs` or an `.impure` file from a `.pure` file. (Decision 3)

## Consequences

**Positive:**

1. **Cheap tests:** a pure function needs no stand-in.
2. **Safe reuse:** a pure file can move between Packages.

**Negative:**

1. **More arguments:** every ambient value becomes a parameter.

**Risks:**

1. **A nondeterministic call this ADR did not name passes.** **Mitigation:** review applies the boundary (§1), not only the list.

## Compliance and Enforcement

1. **Rule** `pure-no-ambient-reads` (archgate, error): governed `*.pure.*` files.
2. **Graph tool:** a rule pack bans Node builtins (bare and `node:` forms) in `*.pure.*`, and a zone rule bans `.pure` to `.impure` edges (§3.1).
3. **Review:** mutation and module state (§3.2).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HMOD-005 The impure Classifier](./HMOD-005-impure-classifier.md)
- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
