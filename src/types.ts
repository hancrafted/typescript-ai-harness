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

export type Exec = (command: string, args: string[], opts: { cwd: string }) => Promise<void>;

export interface PackageJsonPatch {
  scripts?: Record<string, string>;
}

export type Action =
  | { kind: 'writeFile'; path: string; contents: string; overwrite: boolean }
  | { kind: 'mergePackageJson'; patch: PackageJsonPatch }
  | { kind: 'appendLines'; path: string; lines: string[] }
  | { kind: 'mergeJson'; path: string; patch: JsonObject }
  | { kind: 'managedBlock'; path: string; body: string; comment: 'html' | 'hash'; name?: string }
  | { kind: 'installDeps'; dev: string[] }
  | { kind: 'runCommand'; command: string; args: string[] }
  | { kind: 'normalizeLineEndings'; dir: string }
  | { kind: 'copyAsset'; from: string; to: string }
  | { kind: 'symlink'; path: string; target: string }
  | { kind: 'retireAdrs'; policy: RetirePolicy }
  | { kind: 'ensureLabels'; labels: Label[] }
  | { kind: 'notice'; message: string };

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

export interface Ctx {
  cwd: string;
  facts: Facts;
  selected: IntegrationId[];
  answers: Answers;
  packs: string[];
  yes: boolean;
}

export interface ArchgateChoice {
  packs?: string[];
}

export type CleanCodeRuleId = 'complexity' | 'max-lines-per-function' | 'max-params' | 'max-depth' | 'max-lines';
export interface OxlintChoice {
  rules: CleanCodeRuleId[];
}

export type OxfmtChoice = Record<string, never>;

export type VitestChoice = Record<string, never>;

export type VerifyChoice = Record<string, never>;

export type HuskyHook = 'pre-commit' | 'pre-push';
export interface HuskyChoice {
  hooks: HuskyHook[];
}

export type KnipChoice = Record<string, never>;

export type FallowChoice = Record<string, never>;

export type MutationChoice = Record<string, never>;

export type MarkdownHarnessChoice = Record<string, never>;

export type AgentDocsChoice = Record<string, never>;

export type ClaudeSettingsChoice = Record<string, never>;

export type SkillsChoice = Record<string, never>;

export type GithubCiChoice = Record<string, never>;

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

export interface Integration {
  id: IntegrationId;
  label: string;
  devDependencies: string[];
  promptSubOptions?(): Promise<SubChoice>;
  recommended?(): SubChoice;
  plan(ctx: Ctx, choice: SubChoice): Action[];
}
