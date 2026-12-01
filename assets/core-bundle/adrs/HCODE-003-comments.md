---
type: adr
id: HCODE-003
title: 'Comments'
domain: harness-code
rules: true
files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}', 'harness.config.json']
paths: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}']
description: 'Governed code carries no prose comment: a reason moves down a ladder into a name, a type, a test, a pointer marker or the commit body. Only registered markers survive, and JSDoc on exports is allowed only in the files harness.config.json lists.'
---

# Comments

## Context

An agent reads a comment as current truth, but nothing checks it against the code beside it. It goes stale and misleads the next session, and agents copy the pattern from neighbouring files. Every comment restates or explains something a checked place can hold: a name, a type, a test, an ADR, the commit body. A library still needs API docs on its public exports, so that one exception is configured per project.

## Decision

### 1. No prose comments (📜 Rule: `no-comments`)

1. Governed code MUST carry no prose comment: `//`, `/* */`, JSDoc `/** */`, JSX `{/* */}` or CSS `/* */`. Only a registered marker, bare, survives (§4).
2. Governed files are the `sourceGlobs` of `harness.config.json`, less the `adrExemptions` globs for this ADR. Files under `fixtures/` and `*.generated.*` files are out of scope.
3. JSDoc directly above an exported declaration is allowed in the files that `jsdocGlobs` in `harness.config.json` lists, for a library's public API.

### 2. The ladder

1. A comment's information moves to the first rung that keeps all of it: delete it → rename or tighten a type → extract a named constant or function → a test named for it → a pointer marker (HCODE-004) → the commit body.
2. A longer name is a full fix; names have no length cap (HCODE-005).

### 3. Homes for a reason

1. An invariant goes to a test named for it.
2. A decision goes to its ADR or decision record, and a pointer marker names it at the line.
3. A rejected alternative goes to the ADR's options, or to the commit body.

### 4. Marker registry

1. A marker is admitted only when a tool reads it, and nothing may follow it on its line.
2. The registry, mirrored by the rule; the two MUST NOT differ:

   | Marker                                            | Read by   |
   | ------------------------------------------------- | --------- |
   | `// ARRANGE`, `// ACT`, `// ASSERT`               | HTEST-002 |
   | `// @ts-expect-error`, `{/* @ts-expect-error */}` | tsc       |
   | `/// <reference … />`                             | tsc       |
   | `// <label>: <target>`, `/* <label>: <target> */` | HCODE-004 |

## Do's and Don'ts

### Do's

1. **DO** rename before anything else: `retryDelayMilliseconds`, not `retryDelay` plus a comment. (Decision 2)
2. **DO** turn an invariant into a test named for it. (Decision 3)
3. **DO** point at a decision when the reader must see it at the line: `// decision: HCODE-003 §2`. (Decision 3)
4. **DO** keep markers bare: `// ARRANGE`, `// @ts-expect-error`. (Decision 4)
5. **DO** list a library's entry points in `jsdocGlobs` when its exports need API docs. (Decision 1, 📜 Rule: `no-comments`)

### Don'ts

1. **DON'T** write JSDoc on an export outside `jsdocGlobs`; move the contract into its type and a test. (Decision 1)
2. **DON'T** put text after a marker: `// ARRANGE the inputs`. (Decision 4)
3. **DON'T** leave a comment in an empty `catch`; remove the `try` or handle the error. (Decision 1)

## Consequences

**Positive:**

1. **Nothing unchecked goes stale:** every surviving comment is read by a tool.
2. **Reasons in checked homes:** a test fails, a pointer breaks, a name is the code.
3. **No pattern to copy:** agents meet no comments to imitate.

**Negative:**

1. **Long reasons go dark at read time:** what fits no name lives in the commit body.
2. **IDE hover is gone** outside `jsdocGlobs`.

**Risks:**

1. **A reason is deleted as a restatement.** **Mitigation:** the commit body lists every moved reason, and review checks it against the diff.
2. **`jsdocGlobs` grows to cover everything.** **Mitigation:** review reads every change to `harness.config.json`.

## Compliance and Enforcement

1. **Rule** `no-comments` (archgate, error): every governed file. It finds comments with its own lexer and checks the registry table against its own list.
2. **Review:** names, and reasons moved down the ladder.

**Exceptions:** an `adrExemptions` glob in `harness.config.json`, reviewed like code; otherwise raise a separate ADR.

## References

- [HCODE-004 Pointer Markers](./HCODE-004-pointer-markers.md)
- [HCODE-005 Naming](./HCODE-005-naming.md)
- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [CodeCrash: LLM fragility to misleading natural language in code](https://arxiv.org/abs/2504.14119)
