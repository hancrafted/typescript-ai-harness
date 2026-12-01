---
type: adr
id: HDEP-001
title: 'Dependency Admission Bar'
domain: harness-dep
rules: false
files: ['package.json']
paths: ['package.json']
description: 'The four signals a new dependency is screened against before a human approves it, and where a missed signal is recorded.'
---

# Dependency Admission Bar

## Context

Every dependency is code shipped or run on trust. An abandoned or one-person package becomes the project's maintenance burden. Agents add packages readily, so the bar is written down. The signals live on remote services that a hermetic check cannot read, so the bar is a review duty, not a rule.

## Decision

### 1. Four signals

1. Before a human approves a new dependency, it MUST be screened against four signals: GitHub stars ≥ 1,000; ≥ 3 contributors or a named maintaining organisation; npm weekly downloads ≥ 100,000; a release or maintainer reply within the last 12 months.

### 2. A soft screen

1. A candidate that misses a signal MAY be admitted, with the missed signal and the reason in the commit body that adds it.
2. A human decides; the screen never refuses on its own.

## Do's and Don'ts

### Do's

1. **DO** read the four signals before you add a dependency. (Decision 1)
2. **DO** name a missed signal and the reason in the commit body. (Decision 2)
3. **DO** prefer a platform builtin or a few lines of code to a small package. (Decision 1)

### Don'ts

1. **DON'T** add a dependency without the screen because the install was easy. (Decision 1)
2. **DON'T** refuse a candidate for one missed signal alone; a human decides. (Decision 2)

## Consequences

**Positive:**

1. **Fewer weak dependencies:** each one is screened before it lands.
2. **Legible exceptions:** a soft admission is in git history with its reason.

**Negative:**

1. **No automated teeth:** nothing blocks a dependency that skipped the screen.
2. **Recency is a weak proxy:** a trivial release passes it.

**Risks:**

1. **The screen becomes a rubber stamp.** **Mitigation:** the reason sits in the commit body, where review and history see it.

## Compliance and Enforcement

1. **Review:** every new entry in `package.json` has a screen, and a missed signal is in the commit body.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDEP-002 Version Ranges](./HDEP-002-version-ranges.md)
- [npm download counts](https://github.com/npm/registry/blob/master/docs/download-counts.md)
