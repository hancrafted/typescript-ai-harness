/**
 * The pinned archgate version (ADR-0005), on a `~` range (HDEP-002): npm keeps
 * a range given on the command line, so this is what the Target's package.json
 * gets. It must stay on the minor that generated the committed `rules.d.ts`,
 * because `archgate check` regenerates that file and the CI freshness guard
 * diffs it.
 */
export const ARCHGATE_VERSION = '~0.62.0';

/** `npm install --save-dev` spec for the pinned archgate Dependency. */
export const ARCHGATE_DEP = `archgate@${ARCHGATE_VERSION}`;
