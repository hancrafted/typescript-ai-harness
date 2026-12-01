/// <reference path="../rules.d.ts" />

// decision: HADR-004 §1
// decision: HADR-004 §2
// decision: HADR-004 §3
const RULES_GLOB = '.archgate/adrs/*.rules.ts';

function basename(p: string): string {
  return p.split('/').pop() ?? p;
}

// Rule keys declared in a companion .rules.ts source — the `'<id>': {` entries.
function ruleKeysOf(rulesSource: string): string[] {
  const keys: string[] = [];
  const re = /["']([a-z0-9-]+)["'][ \t]*:[ \t]*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rulesSource)) !== null) keys.push(m[1]);
  return keys;
}

export default {
  rules: {
    'adr-rules-test-sibling': {
      description: 'Every .archgate/adrs/*.rules.ts has a sibling *.rules.test.ts.',
      severity: 'error',
      async check(ctx) {
        const rulesFiles = await ctx.glob(RULES_GLOB);
        const testFiles = await ctx.glob('.archgate/adrs/*.rules.test.ts');
        for (const rf of rulesFiles) {
          const sibling = rf.replace(/\.rules\.ts$/, '.rules.test.ts');
          if (!testFiles.includes(sibling)) {
            ctx.report.violation({
              message: `Rules file has no sibling test '${basename(sibling)}' (HADR-004 [adr-rules-test-sibling]).`,
              file: rf,
            });
          }
        }
      },
    },

    'adr-message-provenance': {
      description:
        'Every rule self-identifies in its output: for each rule key R in an <ID>-<slug>.rules.ts the source embeds the literal provenance tag (<ID> [R]).',
      severity: 'error',
      async check(ctx) {
        const rulesFiles = await ctx.glob(RULES_GLOB);
        for (const rf of rulesFiles) {
          const idMatch = basename(rf).match(/^([A-Z][A-Z0-9]*-\d{3})-/);
          if (!idMatch) continue;
          const source = await ctx.readFile(rf);
          for (const ruleId of ruleKeysOf(source)) {
            if (!source.includes(`(${idMatch[1]} [${ruleId}])`)) {
              ctx.report.violation({
                message: `Rule '${ruleId}' messages must embed the provenance literal '(${idMatch[1]} [${ruleId}])' (HADR-004 [adr-message-provenance]).`,
                file: rf,
              });
            }
          }
        }
      },
    },

    'adr-error-tier': {
      description:
        'Every companion rule runs at the error tier (HADR-004 §3): a rules file must not declare a warning- or info-tier severity.',
      severity: 'error',
      async check(ctx) {
        const rulesFiles = await ctx.glob(RULES_GLOB);
        for (const rf of rulesFiles) {
          const source = await ctx.readFile(rf);
          for (const m of source.matchAll(/severity[ \t]*:[ \t]*["'](warning|info)["']/g)) {
            ctx.report.violation({
              message: `Rules file declares a '${m[1]}' severity but HADR-004 §3 runs every rule at 'error' — change or drop it (HADR-004 [adr-error-tier]).`,
              file: rf,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
