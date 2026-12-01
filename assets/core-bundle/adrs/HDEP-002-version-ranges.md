---
type: adr
id: HDEP-002
title: 'Version Ranges'
domain: harness-dep
rules: true
files: ['package.json', '.npmrc', 'harness.config.json']
paths: ['package.json', '.npmrc']
description: 'Every dependency is a ~ range or an exact pin, and .npmrc sets save-prefix=~ before the first install.'
---

# Version Ranges

## Context

A caret range lets a minor release change the build without anyone deciding to. A tilde range takes only patches, so a minor upgrade is always a reviewed change. npm writes a caret by default, so the project `.npmrc` sets the prefix before the first install; then `npm install <package>` complies without thought.

## Decision

### 1. Two range forms (📜 Rule: `dependency-range-form`)

1. Every `dependencies` and `devDependencies` entry MUST be `~x.y.z` or an exact `x.y.z`. Carets, wildcards, dist-tags, comparison ranges, URLs and `file:` or `link:` specs fail.

### 2. Tilde by default (📜 Rule: `npmrc-save-prefix`)

1. The project `.npmrc` MUST carry `save-prefix=~`, and it MUST be in place before the first install.

## Do's and Don'ts

### Do's

1. **DO** write every entry as `~x.y.z` or `x.y.z`. (Decision 1, 📜 Rule: `dependency-range-form`)
2. **DO** keep `save-prefix=~` in `.npmrc`. (Decision 2, 📜 Rule: `npmrc-save-prefix`)
3. **DO** pin exactly when two packages must share one version. (Decision 1)

### Don'ts

1. **DON'T** write `^1.2.3`, `*`, `latest`, `>=1`, a git URL or a `file:` link. (Decision 1)
2. **DON'T** pass a caret range on the command line; npm keeps it as written. (Decision 1)

## Consequences

**Positive:**

1. **Reproducible installs** from the first run.
2. **Deliberate upgrades:** a minor bump is a reviewed change.

**Negative:**

1. **More upgrade work:** minor releases need an explicit bump.

**Risks:**

1. **Security patches in a new minor are missed.** **Mitigation:** the security scan and a scheduled dependency review report them.

## Compliance and Enforcement

1. **Rules** (archgate, error): `dependency-range-form` on `package.json`, `npmrc-save-prefix` on `.npmrc`. An `adrExemptions` glob in `harness.config.json` can exempt either file.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDEP-001 Dependency Admission Bar](./HDEP-001-dependency-admission-bar.md)
- [npm package.json dependencies](https://docs.npmjs.com/cli/configuring-npm/package-json#dependencies)
- [npm config save-prefix](https://docs.npmjs.com/cli/using-npm/config#save-prefix)
