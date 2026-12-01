import { version } from '../package.json';

/**
 * The harness's own release version, read from its `package.json` and baked
 * into the bundle at build (tsup inlines JSON). `package.json` is the single
 * source of truth for it.
 *
 * Currently no production consumer; whatever stamps a Target next will need
 * exactly this value. The ADR bundle membership lives in the bundle manifest
 * (`src/manifest.ts`), and `harness.config.json` at the repo root is this repo's
 * own project-values file, the same shape the CLI seeds into a Target.
 */
export const HARNESS_VERSION: string = version;
