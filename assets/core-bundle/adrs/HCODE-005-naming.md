---
type: adr
id: HCODE-005
title: 'Naming'
domain: harness-code
rules: true
files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'harness.config.json']
paths: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']
description: "A name is a glossary term, the value's role and its unit; units are suffixes spelled in full, and abbreviated unit suffixes fail."
---

# Naming

## Context

A name is read on every line that uses it; a comment beside the declaration is read once, and nothing checks it. With no comments (HCODE-003), the name has to say what the value is, what it is for, and what unit it counts in. Abbreviated units drift: `Min` means minutes and minimum, `Ms` and `Millis` mean the same thing.

Options:

1. **One abbreviation per unit.** Short, but `Min` stays ambiguous and every reader learns a table.
2. **Branded unit types.** Checked by the compiler, but every arithmetic step needs a cast.
3. **Full words, abbreviations rejected.** One sentence to learn: never abbreviate a unit. Chosen.

## Decision

### 1. What a name holds

1. A name MUST be a glossary term (from `GLOSSARY.md` when the project has one), plus the value's role, plus its unit when it has one: `retryDelayMilliseconds`, `thumbnailWidthPixels`.
2. A name has no length cap; never abbreviate to fit.

### 2. Units in full (📜 Rule: `unit-suffix-in-full`)

1. A unit MUST be a suffix spelled in full: `Milliseconds`, `Seconds`, `Minutes`, `Hours`, `Pixels`, `Percent`, `Degrees`, `Bytes`, `Count`.
2. The suffixes `Ms`, `Sec`, `Secs`, `Min`, `Mins`, `Px`, `Pct`, `Deg`, `Hz` and `Fps` MUST NOT end a declared identifier, in any casing (`fadeMs`, `FADE_MS`, `fade_ms`).
3. A contract string (a JSON field, an environment variable, a third-party option) is never renamed; rename it where it enters the code.

## Do's and Don'ts

### Do's

1. **DO** spell the unit in full as the last word: `TIMEOUT_MILLISECONDS`. (Decision 2, 📜 Rule: `unit-suffix-in-full`)
2. **DO** write `Minimum` when a value is a minimum. (Decision 2)
3. **DO** rename an abbreviated third-party property where it enters: `const { offsetPx: offsetPixels } = event`. (Decision 2)
4. **DO** reach for a longer name before a comment. (Decision 1)

### Don'ts

1. **DON'T** abbreviate a unit: `delayMs`, `gapPx`, `widthPct`. (Decision 2)
2. **DON'T** shorten a glossary term to keep a name short. (Decision 1)
3. **DON'T** add a branded unit type. (Decision 2)

## Consequences

**Positive:**

1. **One convention:** a unit reads the same in every file.
2. **No ambiguity:** `Minutes` and `Minimum` never collide.

**Negative:**

1. **Longer names:** lines wrap sooner.

**Risks:**

1. **A missing unit passes.** The rule sees a wrong suffix, never an absent one. **Mitigation:** review checks every numeric name for its unit.
2. **The rule sees declarations and `name: number` members only.** **Mitigation:** review covers parameters without a type and destructured names.

## Compliance and Enforcement

1. **Rule** `unit-suffix-in-full` (archgate, error): declarations in governed files (`sourceGlobs` less this ADR's `adrExemptions`).
2. **Review:** glossary terms and present units (§1).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-003 Comments](./HCODE-003-comments.md)
- [Go blog: package names](https://go.dev/blog/package-names) — names that say what they hold.
