/** Health of the checkout, read once before a Plan runs. Reading is behind `readCheckoutFacts`. */
export interface CheckoutFacts {
  nodeModules: 'directory' | 'symlink' | 'missing';
  /** The Target uses husky (a `.husky` folder or the dependency) but git does not run its hooks here. */
  huskyMissing: boolean;
  coreBare: boolean;
  coreSymlinksDisabled: boolean;
  /** Entries of `.claude/rules` that are not real links (git wrote a text file where a link belongs). */
  claudeRulesNotLinks: string[];
}

export const HEALTHY_CHECKOUT: CheckoutFacts = {
  nodeModules: 'directory',
  huskyMissing: false,
  coreBare: false,
  coreSymlinksDisabled: false,
  claudeRulesNotLinks: [],
};

export interface Violation {
  id: string;
  problem: string;
  fix: string;
}

type Check = (facts: CheckoutFacts) => Violation | null;

const CHECKS: Check[] = [
  (facts) =>
    facts.nodeModules === 'symlink'
      ? {
          id: 'node-modules-symlink',
          problem: 'node_modules is a symlink; bundlers, mh check and the build refuse it.',
          fix: 'Remove the symlink and run `npm ci` in this checkout.',
        }
      : null,
  (facts) =>
    facts.nodeModules === 'missing'
      ? {
          id: 'node-modules-missing',
          problem: 'node_modules is missing; no check can run.',
          fix: 'Run `npm ci` in this checkout.',
        }
      : null,
  (facts) =>
    facts.huskyMissing
      ? {
          id: 'husky-missing',
          problem: 'husky hooks are not installed in this checkout, so commits and pushes run unguarded.',
          fix: 'Run `npx husky` in this checkout (`npm ci` runs it through the `prepare` script).',
        }
      : null,
  (facts) =>
    facts.coreBare
      ? {
          id: 'core-bare',
          problem:
            'core.bare=true is set on a checkout that has a working tree; git status, commit and worktrees misbehave.',
          fix: 'Run `git config core.bare false` in the main checkout.',
        }
      : null,
  (facts) =>
    facts.coreSymlinksDisabled
      ? {
          id: 'core-symlinks-disabled',
          problem: 'core.symlinks=false is set, so git cannot create the symlinks the harness relies on.',
          fix: 'Enable symlinks (on Windows: Developer Mode), run `git config core.symlinks true`, then check out the links again.',
        }
      : null,
  (facts) =>
    facts.claudeRulesNotLinks.length > 0
      ? {
          id: 'claude-rules-not-links',
          problem: `.claude/rules entries are not real links: ${facts.claudeRulesNotLinks.join(', ')}.`,
          fix: 'Enable symlinks, then run `git rm --cached` and `git checkout` on those entries, or re-run the harness update.',
        }
      : null,
];

export function findViolations(facts: CheckoutFacts): Violation[] {
  return CHECKS.map((check) => check(facts)).filter((violation): violation is Violation => violation !== null);
}

export function violationLines(violations: readonly Violation[]): string[] {
  return violations.map((violation) => `✖ preflight [${violation.id}] ${violation.problem}\n  fix: ${violation.fix}`);
}
