import type { BundleAdr } from '../../bundle';
import type { Label } from '../../labels';

/** Claude Code reads CLAUDE.md, not AGENTS.md; a seeded import makes both agents read the same rules. */
export const CLAUDE_MD = '@AGENTS.md\n';

/** The labels `to-tickets`, `triage` and `wayfinder` apply; created when the tracker lacks them. */
export const TRACKER_LABELS: Label[] = [
  { name: 'needs-triage', color: 'fbca04', description: 'Maintainer needs to evaluate this issue' },
  { name: 'needs-info', color: 'd876e3', description: 'Waiting on reporter for more information' },
  { name: 'ready-for-agent', color: '0e8a16', description: 'Fully specified, ready for an AFK agent' },
  { name: 'ready-for-human', color: '1d76db', description: 'Requires human implementation' },
  { name: 'wontfix', color: 'ffffff', description: 'Will not be actioned' },
  { name: 'wayfinder:map', color: '5319e7', description: 'Wayfinder: the shared map issue' },
  { name: 'wayfinder:research', color: '0e8a16', description: 'Wayfinder ticket: research (AFK)' },
  { name: 'wayfinder:prototype', color: '1d76db', description: 'Wayfinder ticket: prototype (HITL)' },
  { name: 'wayfinder:grilling', color: 'fbca04', description: 'Wayfinder ticket: grilling or decision (HITL)' },
  { name: 'wayfinder:task', color: 'd93f0b', description: 'Wayfinder ticket: task (HITL or AFK)' },
];

/**
 * The managed block of AGENTS.md: the working rules and the decision-records
 * and glossary override. `standards` adds the CODING_STANDARDS.md pointer, which
 * exists only when archgate installs the harness ADRs.
 */
export function agentsBlock(standards: boolean): string {
  const rules = [
    '- Commit with `/commit`. Build features and fix bugs with `/tdd`, test first.',
    '- Run `npm run verify` before you finish: it runs the checks CI runs.',
    '- Worktrees, branch names and handoffs (any work with more than one agent): the `/drive` skill. Its project state is `docs/drive/`.',
    ...(standards
      ? [
          '- Coding standards: `CODING_STANDARDS.md` lists the harness ADRs in `.archgate/adrs/`. They are binding, and `archgate check` enforces their rules.',
        ]
      : []),
    '- Grilling rounds (`/grilling`, `/grill-with-docs`, `/wayfinder`): read `docs/agents/grilling-format.md` first; it overrides the round format of the skill. In a voice session, read `docs/agents/grilling-voice.md`.',
  ];
  return `## Harness rules

${rules.join('\n')}

## Decision records and glossary

When \`/domain-modeling\` or another engineering skill says "ADR" or \`docs/adr/\`, it means a decision record. Write it to \`docs/decision-records/\` with the frontmatter \`type: decision-record\` and \`title\`. Keep \`type: glossary\` in the frontmatter of \`GLOSSARY.md\`. Engineering skills never write into \`.archgate/adrs/\`. See \`docs/agents/domain.md\`.

## Agent skills

- **Issue tracker**: GitHub Issues through the \`gh\` CLI. See \`docs/agents/issue-tracker.md\`.
- **Triage labels**: the default vocabulary (\`needs-triage\`, \`needs-info\`, \`ready-for-agent\`, \`ready-for-human\`, \`wontfix\`). See \`docs/agents/triage-labels.md\`.
- **Domain docs**: single-context, one \`GLOSSARY.md\` and \`docs/decision-records/\` at the repo root. See \`docs/agents/domain.md\`.`;
}

/** The managed block of CODING_STANDARDS.md (read by `/code-review`): one link per installed harness ADR. */
export function codingStandardsBlock(adrs: BundleAdr[]): string {
  const links = adrs.map((adr) => `- [${adr.id}: ${adr.title}](.archgate/adrs/${adr.doc})`);
  return `# Coding standards

The harness ADRs in \`.archgate/adrs/\` are the coding standards of this project. Each one is binding. \`archgate check\` enforces the ADRs that have rules; review checks the rest. Read the ADR that governs the code you change.

${links.join('\n')}`;
}
