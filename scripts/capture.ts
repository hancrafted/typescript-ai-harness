import { join } from 'node:path';

import { captureBundle, projectRootOf } from '../src/bundle';

const repoRoot = projectRootOf(import.meta.url);

const written = captureBundle({
  canonical: join(repoRoot, '.archgate'),
  assetRoot: join(repoRoot, 'assets', 'core-bundle'),
});

console.log(`captured ${written.length} file(s) into assets/core-bundle`);
