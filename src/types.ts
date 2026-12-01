/**
 * Shared vocabulary for the harness scaffolder.
 *
 * The nouns here mirror GLOSSARY.md: an {@link Integration} installs one harness
 * capability; a {@link Ctx} carries the whole selection so an Integration can
 * make cross-Integration decisions (ADR-0008); an {@link Action} is the
 * declarative unit the central `apply()` executes (ADR-0004).
 */

import type { Facts } from './facts';
import type { Label } from './labels';
import type { RetirePolicy } from './manifest';

export type IntegrationId =
  | 'archgate'
  | 'oxlint'
  | 'oxfmt'
  | 'vitest'
  | 'verify'
  | 'husky'
  | 'knip'
  | 'fallow'
  | 'mutation'
  | 'markdown-harness'
  | 'agent-docs'
  | 'claude-settings'
  | 'skills'
  | 'github-ci'
  | 'trivy';

/** Injectable command runner — real spawn in prod, a spy in tests (Testing Decisions). */
export type Exec = (command: string, args: string[], opts: { cwd: string }) => Promise<void>;

/** The only key the tool sets/replaces inside a co-owned `package.json` (ADR-0002). */
export interface PackageJsonPatch {
  scripts?: Record<string, string>;
}

/**
 * Declarative change unit. `plan()` returns these; `apply()` executes them,
 * so overwrite / dry-run / merge logic lives in exactly one place (ADR-0004).
 */
export type Action =
  | { kind: 'writeFile'; path: string; contents: string; overwrite: boolean }
  | { kind: 'mergePackageJson'; patch: PackageJsonPatch }
  | { kind: 'appendLines'; path: string; lines: string[] }
  // Deep-merge `patch` into the JSON file at `path` (created when absent): objects
  // merge key by key, arrays union (existing entries first), scalars take the patch.
  // Keys the patch does not name are never lost. For files the Target co-owns.
  | { kind: 'mergeJson'; path: string; patch: JsonObject }
  // Own only the text between the `harness:begin` / `harness:end` markers of
  // `path`; everything outside them is untouched. Appends the block when the
  // markers are absent. `comment` picks the marker syntax (`<!-- -->` or `#`).
  | { kind: 'managedBlock'; path: string; body: string; comment: 'html' | 'hash'; name?: string }
  | { kind: 'installDeps'; dev: string[] }
  | { kind: 'runCommand'; command: string; args: string[] }
  // Rewrite CRLF to LF in every text file below Target-relative `dir`. Runs in order with the
  // commands: a Windows checkout of a downloaded skill can carry CRLF, which breaks the skill's
  // own frontmatter parsing and shell scripts. Binary files (with a NUL byte) are left alone.
  | { kind: 'normalizeLineEndings'; dir: string }
  // Copy a bundled-asset (sub)tree into the Target (ADR-0010 §5). `from` is an
  // absolute path into the CLI's captured bundle (the plan resolves it, #47/#48);
  // `to` is Target-relative. Tool-owned: overwritten on every run (ADR-0010 §4).
  | { kind: 'copyAsset'; from: string; to: string }
  // Create a REAL relative symlink at Target-relative `path`, pointing at
  // `target` — a relative path written verbatim into the link (e.g.
  // `../../.archgate/adrs/GEN-001-adr.md`). Real-symlink-only, never a copied
  // body: a copy would let archgate open the file and invert its
  // `adr-claude-rules-symlink` check, turning every ADR into a false violation
  // (ADR-0010 §5). Creation failure is loud — never a copy fallback.
  | { kind: 'symlink'; path: string; target: string }
  // Delete the harness ADRs the bundle manifest no longer ships (and their
  // `.claude/rules/` links) from `.archgate/adrs/`. apply lists the folder and
  // asks `retiredAdrFiles`; user ADRs never match the policy, so they stay.
  | { kind: 'retireAdrs'; policy: RetirePolicy }
  // Create the tracker labels the Target's issue tracker lacks, through the
  // LabelTracker port. When the tracker cannot be reached, apply reports the
  // `gh label create` commands instead, so the developer runs them later.
  | { kind: 'ensureLabels'; labels: Label[] }
  // A message for the developer (for example why TypeScript 6 was chosen). Changes nothing.
  | { kind: 'notice'; message: string };

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

/** Context handed to every `plan()` — notably the full selection for cross-Integration effects. */
export interface Ctx {
  cwd: string;
  /** What `detect()` read from the Target before planning; `plan()` stays pure over it. */
  facts: Facts;
  selected: IntegrationId[];
  /** The whole resolved selection, for an Integration that reads another Integration's sub-choice (agent-docs reads the archgate packs). */
  answers: Answers;
  /** Optional archgate ADR packs chosen (for example `hmod`); other Integrations adapt to them. */
  packs: string[];
  /** The `--yes` flag: headless, non-interactive. Still threaded through the plan (ADR-0005 v4), though archgate no longer branches on it — both modes direct-write the same Actions; `cli` uses it only to skip the interactive confirm. */
  yes: boolean;
}

/** archgate: the optional ADR packs of the bundle manifest to install (for example `hmod`). Required packs always install. */
export interface ArchgateChoice {
  packs?: string[];
}

export type CleanCodeRuleId = 'complexity' | 'max-lines-per-function' | 'max-params' | 'max-depth' | 'max-lines';
export interface OxlintChoice {
  rules: CleanCodeRuleId[];
}

/** oxfmt has no sub-options: import sorting is always on. */
export type OxfmtChoice = Record<string, never>;

/** vitest has no sub-options in the MVP. */
export type VitestChoice = Record<string, never>;

/** verify has no sub-options: the plans come from `harness.config.json` (#102). */
export type VerifyChoice = Record<string, never>;

/** The commit skill's `setup-husky` owns `.husky/commit-msg`, so it is not a choice here. */
export type HuskyHook = 'pre-commit' | 'pre-push';
export interface HuskyChoice {
  hooks: HuskyHook[];
}

/** knip has no sub-options in the MVP. */
export type KnipChoice = Record<string, never>;

/** fallow has no sub-options: zones come from `zoneGlobs` in `harness.config.json`. */
export type FallowChoice = Record<string, never>;

/** mutation has no sub-options: the cap and the threshold are `harness.config.json` values (#104). */
export type MutationChoice = Record<string, never>;

/** markdown-harness has no sub-options: the root config is fixed (#98). */
export type MarkdownHarnessChoice = Record<string, never>;

/** agent-docs has no sub-options: the docs/agents templates and the tracker labels are fixed (#99). */
export type AgentDocsChoice = Record<string, never>;

/** claude-settings has no sub-options: the team defaults are fixed (#101). */
export type ClaudeSettingsChoice = Record<string, never>;

/** skills has no sub-options: the curated lock is fixed (#100). */
export type SkillsChoice = Record<string, never>;

/** github-ci has no sub-options: the workflows are fixed and read the detected default branch (#103). */
export type GithubCiChoice = Record<string, never>;

/** trivy has no sub-options in the MVP. */
export type TrivyChoice = Record<string, never>;

export type SubChoice =
  | ArchgateChoice
  | OxlintChoice
  | OxfmtChoice
  | VitestChoice
  | VerifyChoice
  | HuskyChoice
  | KnipChoice
  | FallowChoice
  | MutationChoice
  | MarkdownHarnessChoice
  | AgentDocsChoice
  | ClaudeSettingsChoice
  | SkillsChoice
  | GithubCiChoice
  | TrivyChoice
  | undefined;

/**
 * A resolved set of user decisions. The interactive `@clack` layer produces
 * this; tests inject it directly to bypass the untested prompt shell.
 */
export interface Answers {
  integrations: IntegrationId[];
  archgate?: ArchgateChoice;
  oxlint?: OxlintChoice;
  oxfmt?: OxfmtChoice;
  vitest?: VitestChoice;
  verify?: VerifyChoice;
  husky?: HuskyChoice;
  knip?: KnipChoice;
  fallow?: FallowChoice;
  mutation?: MutationChoice;
  'markdown-harness'?: MarkdownHarnessChoice;
  'agent-docs'?: AgentDocsChoice;
  'claude-settings'?: ClaudeSettingsChoice;
  skills?: SkillsChoice;
  'github-ci'?: GithubCiChoice;
  trivy?: TrivyChoice;
}

/** A self-contained harness capability behind a uniform contract (ADR-0004). */
export interface Integration {
  id: IntegrationId;
  label: string;
  devDependencies: string[];
  /** Imperative, possibly-nested sub-option prompts (the extension point). */
  promptSubOptions?(): Promise<SubChoice>;
  /**
   * Maps a resolved choice to declarative Actions. Mutates nothing in the Target
   * and is safe for preview/dry-run; an Integration MAY read the CLI's own
   * shipped assets read-only (archgate lists its bundled Core ADRs — ADR-0010).
   * All Target IO stays in `apply()`, the single write chokepoint (ADR-0004).
   */
  plan(ctx: Ctx, choice: SubChoice): Action[];
}
