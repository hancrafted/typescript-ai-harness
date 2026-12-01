---
type: adr
id: HCODE-002
title: 'No Suppression Directives'
domain: harness-code
rules: true
files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'harness.config.json']
paths: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']
description: 'No inline eslint-*, oxlint-* or fallow-* suppression directive in governed code: an exception lives in reviewed tool config, behind a glob, with its reason.'
---

# No Suppression Directives

## Context

A tool config is the single place that says what a project enforces. An inline directive forks that truth at one line and nobody sees it: `verify` stays green while the rule stops at that site. Agents reach for a directive to get a green run. oxlint honours `eslint-disable` as well as `oxlint-disable`, and fallow has its own `fallow-ignore-*` comments.

## Decision

### 1. No inline directive (📜 Rule: `no-suppression-directives`)

1. A governed file MUST NOT carry `eslint-disable`, `eslint-enable`, `oxlint-disable`, `oxlint-enable` (with their `-line` and `-next-line` forms), `fallow-ignore-next-line`, `fallow-ignore-file`, `fallow-ignore-start`, `fallow-ignore-end` or `fallow-override-threshold-next-line`, in any comment form.
2. Governed files are the `sourceGlobs` of `harness.config.json`, less the `adrExemptions` globs for this ADR.

### 2. Where an exception goes

1. A rule that is wrong for a class of files MUST be turned off in the tool config behind a glob, with its reason beside it.
2. A rule that is wrong at one site means the code is wrong.

## Do's and Don'ts

### Do's

1. **DO** fix the code the rule flags. (Decision 2)
2. **DO** turn a rule off in `.oxlintrc.json` or the fallow config behind a glob, with its reason. (Decision 2)
3. **DO** delete every suppression directive you meet. (Decision 1, 📜 Rule: `no-suppression-directives`)

### Don'ts

1. **DON'T** write `// eslint-disable-next-line`, `/* oxlint-disable */` or `// fallow-ignore-next-line`. (Decision 1)
2. **DON'T** move a suppression into a string or a template to hide it. (Decision 1)

## Consequences

**Positive:**

1. **One source of truth:** what is enforced is in config, where review sees it.
2. **No silent holes:** a green run means every rule holds at every site.

**Negative:**

1. **No local escape hatch:** a one-off false positive costs a config glob.

**Risks:**

1. **Config globs grow wide.** **Mitigation:** review reads every new override and its reason.

## Compliance and Enforcement

1. **Rule** `no-suppression-directives` (archgate, error): every governed file.
2. **Review:** override globs in tool config stay narrow and carry a reason.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-001 Lint and Format Toolchain](./HCODE-001-lint-and-format-toolchain.md)
- [HCODE-003 Comments](./HCODE-003-comments.md)
- [fallow suppression comments](https://fallow.tools/docs/configuration/suppression)
- [ESLint configuration comments](https://eslint.org/docs/latest/use/configure/rules#using-configuration-comments)
