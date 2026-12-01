export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';
export type Host = 'github' | 'gitlab' | 'bitbucket' | 'other' | 'none';

/** One piece of an existing harness or toolchain that makes the Target a brownfield project. */
export interface Finding {
  what: string;
  where: string;
}

/** Everything `plan()` may know about the Target; read once by `detect()` before any write. */
export interface Facts {
  defaultBranch: string;
  packageManager: PackageManager;
  host: Host;
  /** Tools that need the TypeScript compiler API (TS 6 fallback input for later tickets). */
  apiDependentTools: string[];
  /** Major version of the TypeScript already in the Target (installed, else declared); absent when none. */
  typescriptMajor?: number;
  /** Existing harness or toolchain parts; non-empty means brownfield. */
  existing: Finding[];
}

/** The port `run()` reads facts through: real filesystem and git in prod, a fixed value in special tooling. */
export type Detector = (cwd: string) => Promise<Facts>;

/** A deliberate refusal to write, raised before the first write. */
export class HarnessStop extends Error {
  constructor(
    message: string,
    readonly reason: 'unsupported' | 'brownfield',
  ) {
    super(message);
    this.name = 'HarnessStop';
  }
}

const UPDATE_SKILL = 'the harness update skill (npx skills add hancrafted/typescript-ai-harness)';

/** Throws {@link HarnessStop} unless the Target is a supported, greenfield project. */
export function assertCanApply(facts: Facts): void {
  if (facts.packageManager !== 'npm') {
    throw new HarnessStop(
      `Package manager "${facts.packageManager}" is not supported yet (npm only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.host !== 'github' && facts.host !== 'none') {
    throw new HarnessStop(
      `Git host "${facts.host}" is not supported yet (GitHub only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.existing.length) {
    const found = facts.existing.map((f) => `  - ${f.where}: ${f.what}`).join('\n');
    throw new HarnessStop(
      `Found an existing harness or toolchain. This CLI only sets up new projects.\n${found}\n` +
        `Use ${UPDATE_SKILL} to move this project over. Nothing was changed.`,
      'brownfield',
    );
  }
}
