---
type: design-adr
title: "File mutation model"
description: "Overwrite tool-owned config files, surgically merge package.json, and offer a dry-run to preview all changes before writing."
---

# File mutation model: overwrite tool-owned configs, surgical-merge package.json, dry-run to preview

Running the tool applies changes in one pass (write configs → edit `package.json` → install → wire hooks). This repo is the single source of truth, so re-running acts as an **update**: tool-owned config files are **replaced wholesale** with this repo's canonical version, discarding any local edits. `package.json` is the one co-owned file and is never overwritten — it is **surgically merged** (our scripts, `devDependencies`, and `lint-staged` block are set/replaced; everything else is left untouched). A `--dry-run` flag prints every intended write, overwrite, merge, and install without performing them.

## Scope of "tool-owned"

Files the tool writes and fully overwrites on update: `eslint.config.mjs`, the prettier config, `vitest.config.ts`, `.husky/*` hooks.

Special-cased shared files:
- **`package.json`** — surgical merge (replace-our-keys only), never overwritten.
- **`.gitignore`** — append missing entries; never overwritten.
- **Seeded config files** (`tsconfig.json`, `.archgate/config.json`, `.claude/settings.local.json`) — written only if absent; never overwritten, because the Target project grows them after scaffolding. `tsconfig.json` because TypeScript is not a selectable Integration yet `verify` runs `tsc --noEmit`; the archgate config and Claude settings because the governance workspace grows there (domains, `baseBranch`, agent/permission customisations) — see ADR-0005 and the *Seeded config file* term in GLOSSARY.md. archgate no longer overwrites `.archgate/*` wholesale: its Seeded config files are direct-written seed-once, while the Core bundle (ADR-0010) is Tool-owned. `.archgate/rules.d.ts` moved from ignored-and-unwritten to a **Tool-owned** bundle file — seeded from the committed copy and overwritten each run (ADR-0005 v5) — which `archgate check` then regenerates byte-for-byte under the pinned version.

## Considered Options

- **Overwrite tool-owned, merge `package.json` (chosen):** simple, predictable, makes re-run = update; costs any local customization of config files on re-run.
- **Three-way / deep merge of every file:** preserves local edits, but complex, ambiguous, and hard to reason about for a scaffolding tool.

## Consequences

- Hand-edits to tool-owned config files are silently lost on re-run — accepted trade-off of source-of-truth-is-this-repo; `--dry-run` is the safety valve, and a backup mode can be added later.
- `package.json` merge logic must be surgical and idempotent so repeated runs converge.
