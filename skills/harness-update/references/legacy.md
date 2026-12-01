# Retire the 0.1.x toolchain

The harness dropped ESLint and Prettier for oxlint and oxfmt, and replaced the 0.1.x ADRs with the `H*` packs. Remove what the 0.1.x CLI installed, or what the project added in the same role. Uninstall each package in one `npm uninstall` call.

## ESLint

1. Packages: `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, every `eslint-plugin-*` and `@typescript-eslint/*`.
2. Files: `eslint.config.*`, `.eslintrc*`, `.eslintignore`.
3. Scripts: every script that calls `eslint`.
4. Rules the project added on purpose: when `oxlint --rules` lists the rule, add it to `.oxlintrc.json` as a delta; else drop it and list it for the commit body.
5. Code: delete every `eslint-disable*` and `eslint-enable` comment (HCODE-002). Then fix what oxlint flags at that site, or turn the rule off behind a glob in `.oxlintrc.json` with its reason.

## Prettier

1. Packages: `prettier`, every `prettier-plugin-*`, `@ianvs/prettier-plugin-sort-imports`.
2. Files: `.prettierrc*`, `prettier.config.*`, `.prettierignore`. Move a project ignore entry to `ignorePatterns` of `.oxfmtrc.json` as a delta; drop `node_modules`, `coverage`, `dist` and `.archgate/rules.d.ts` (the harness ignores them).
3. Scripts: `format` and `format:check` (the render sets new ones), and every other script that calls `prettier`.
4. `.lintstagedrc.json` is `tool`: the render replaces it.

## The 0.1.x harness

| 0.1.x part                                                                          | In the current harness                                                                                                 |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GEN-001-adr` (ADR shape)                                                           | Retired. `HADR-001` to `HADR-004`.                                                                                     |
| `GEN-002-adr-symlink-claude-rules`                                                  | Retired. `HADR-005`.                                                                                                   |
| `.archgate/config.json` with empty `domains`                                        | `merged`: the render adds the `H*` domains and `baseBranch`.                                                           |
| `.claude/settings.local.json` with three `Skill(archgate:*)` allows                 | Now in `.claude/settings.json`. Delete these three entries from the local file; delete the file when it is then empty. |
| `.typescript-ai-harness.json`                                                       | Gone. Delete it.                                                                                                       |
| `.husky/commit-msg` (header check in shell)                                         | Owned by the `commit` skill: its `setup-husky` command in `commands` rewrites it.                                      |
| `.husky/pre-commit` (`npm run verify:commit`), `.husky/pre-push` (`npm run verify`) | `tool`: replaced by the rendered hooks.                                                                                |
| Scripts `verify`, `verify:commit` (a `&&` chain)                                    | Calls of the `verify` subcommand. The render sets them.                                                                |
| `harness.config.json` with build config (`ADR_CORE`, versions)                      | `seeded` project values: move the file aside, take the rendered seed, keep no build keys.                              |

## ADRs copied from other harness repos

Some projects copied the ADRs the `H*` packs were built from: content-library's `GEN-001`, `GEN-002`, `GEN-005`, `GEN-006`, `GEN-007`, `ARCH-001`, `ARCH-003`, and markdown-harness's `GEN-003`, `ARCH-004` to `ARCH-008`. They are user ADRs. For each one, find the `H*` ADR with the same topic and show the user the pair. Delete a user ADR only when the user agrees; then repoint its references to the `H*` ID. Without agreement, keep it.

**Done when:** no ESLint or Prettier package, file, script or directive is left, and every 0.1.x part in the table is in its current form.
