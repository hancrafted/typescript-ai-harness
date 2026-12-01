import { describe, expect, it } from 'vitest';

import { registry } from './integrations/registry';
import { deselect, fullPreset } from './preset';

const everyId = registry.map((integration) => integration.id);

describe('success cases', () => {
  describe('fullPreset', () => {
    it('selects every Integration of the registry', () => {
      // ARRANGE
      const expected = everyId;
      // ACT
      const actual = fullPreset().integrations;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('carries the recommended sub-options of the Integrations that have them', () => {
      // ARRANGE
      const expected = {
        archgate: { packs: [] },
        oxlint: { rules: ['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines'] },
        husky: { hooks: ['pre-commit', 'pre-push'] },
      };
      // ACT
      const answers = fullPreset();
      // ASSERT
      expect(answers).toMatchObject(expected);
    });

    it('keeps the HMOD pack out, because it presumes a module layout the project must choose', () => {
      // ARRANGE
      const preset = fullPreset();
      // ACT
      const packs = preset.archgate?.packs;
      // ASSERT
      expect(packs).not.toContain('hmod');
    });
  });

  describe('deselect', () => {
    it('drops the named Integrations and their sub-options and keeps the rest', () => {
      // ARRANGE
      const preset = fullPreset();
      // ACT
      const answers = deselect(preset, ['oxlint', 'husky']);
      // ASSERT
      expect(answers.integrations).toEqual(everyId.filter((id) => id !== 'oxlint' && id !== 'husky'));
      expect(answers.oxlint).toBeUndefined();
      expect(answers.husky).toBeUndefined();
      expect(answers.archgate).toEqual({ packs: [] });
    });
  });
});

describe('failure cases', () => {
  describe('deselect', () => {
    it('does not change the preset it was given', () => {
      // ARRANGE
      const preset = fullPreset();
      const before = structuredClone(preset);
      // ACT
      deselect(preset, ['archgate']);
      // ASSERT
      expect(preset).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('deselect', () => {
    it('returns the whole preset when nothing is deselected', () => {
      // ARRANGE
      const preset = fullPreset();
      // ACT
      const answers = deselect(preset, []);
      // ASSERT
      expect(answers).toEqual(preset);
    });

    it('returns no Integration when every one is deselected', () => {
      // ARRANGE
      const preset = fullPreset();
      // ACT
      const answers = deselect(preset, everyId);
      // ASSERT
      expect(answers).toEqual({ integrations: [] });
    });
  });
});
