---
type: adr
id: HMOD-005
title: 'The impure Classifier'
domain: harness-module
rules: false
files: ['src/**/*.impure.*']
paths: ['src/**/*.impure.*']
description: 'The impure classifier is the last resort for files with dependencies or effects: effects sit at the edges of a call, and deterministic logic moves to a .pure file that takes its data as arguments.'
---

# The impure Classifier

## Context

Some code must read files, call services or keep state. Left alone, that code mixes reads, decisions and writes, and every test of a decision needs a stand-in for the effects. The impure–pure–impure sandwich (functional core, imperative shell) keeps decisions in pure functions and effects at the edges.

## Decision

### 1. What lands here

1. A file carries `.impure` only when no stricter classifier admits it: it takes a dependency, changes state or performs a side effect.
2. Composing pure functions is not a reason; a deterministic composition is `.pure`.

### 2. Call shape

1. A call MUST gather its inputs first, compute in one deterministic call, and apply effects last.
2. An effect MUST NOT sit between computations when the read can be hoisted or the write deferred.

### 3. Extract the logic

1. Deterministic logic MUST move to a `.pure` file that receives its data as arguments and does not import the file it came from.
2. A conditional MUST NOT encode a business rule; the rule is a pure function and its answer a variable.

## Do's and Don'ts

### Do's

1. **DO** reach for `.impure` last. (Decision 1)
2. **DO** gather every input at the top of the call and write at the bottom. (Decision 2)
3. **DO** move each decision into a `.pure` function with its data as arguments. (Decision 3)

### Don'ts

1. **DON'T** use `.impure` to escape a stricter classifier. (Decision 1)
2. **DON'T** interleave an effect with a computation. (Decision 2)
3. **DON'T** put a business rule inside a conditional of an `.impure` file. (Decision 3)

## Consequences

**Positive:**

1. **Testable decisions:** the logic is tested without stand-ins.
2. **Thin shells:** an impure file reads as a list of steps.

**Negative:**

1. **More files:** each impure file has a pure partner.

**Risks:**

1. **Everything becomes `.impure`.** **Mitigation:** review asks of each `.impure` file which effect it holds.

## Compliance and Enforcement

1. **Graph tool:** a `.pure` file never imports an `.impure` file (HMOD-004 §3).
2. **Review:** the whole of this ADR; no number is set for branching, the clean-code lint rules (HCODE-001) cap complexity.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HMOD-004 The pure Classifier](./HMOD-004-pure-classifier.md)
- [Functional Core, Imperative Shell](https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell)
