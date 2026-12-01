export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';
export type Host = 'github' | 'gitlab' | 'bitbucket' | 'other' | 'none';

export interface Finding {
  what: string;
  where: string;
}

export interface ZoneSpec {
  globs?: string[];
  allow?: string[];
  allowTypeOnly?: string[];
  gate?: boolean;
}

export type ZoneGlobs = Record<string, ZoneSpec>;

export interface Facts {
  defaultBranch: string;
  packageManager: PackageManager;
  host: Host;
  apiDependentTools: string[];
  typescriptMajor?: number;
  zoneGlobs?: ZoneGlobs;
  existing: Finding[];
}

export type Detector = (cwd: string) => Promise<Facts>;

export class HarnessStop extends Error {
  constructor(
    message: string,
    readonly reason: 'unsupported' | 'brownfield',
  ) {
    super(message);
    this.name = 'HarnessStop';
  }
}

const UPDATE_SKILL =
  'the harness-update agent skill (npx skills add hancrafted/typescript-ai-harness --skill harness-update)';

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
