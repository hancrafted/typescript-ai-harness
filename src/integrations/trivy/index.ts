import type { Integration } from '../../types';
import { securityWorkflow } from './template';

export const trivy: Integration = {
  id: 'trivy',
  label: 'trivy — dependency & config vulnerability scan (CI)',
  devDependencies: [],

  plan() {
    return [
      { kind: 'writeFile', path: '.github/workflows/security.yml', contents: securityWorkflow(), overwrite: true },
    ];
  },
};
