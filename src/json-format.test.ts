import { describe, expect, it } from 'vitest';

import { formatJson } from './json-format';
import type { JsonValue } from './types';

describe('success cases', () => {
  describe('formatJson', () => {
    it('keeps arrays on one line, with a trailing flat object inline', () => {
      // ARRANGE
      // ACT
      const actual = formatJson({ files: ['a', 'b'], rule: ['error', { max: 7 }] });
      // ASSERT
      expect(actual).toBe('{\n  "files": ["a", "b"],\n  "rule": ["error", { "max": 7 }]\n}\n');
    });

    it('expands objects, and arrays of several objects', () => {
      // ARRANGE
      // ACT
      const actual = formatJson({ list: [{ files: ['x'] }, { files: ['y'] }] });
      // ASSERT
      expect(actual).toBe(
        '{\n  "list": [\n    {\n      "files": ["x"]\n    },\n    {\n      "files": ["y"]\n    }\n  ]\n}\n',
      );
    });
  });
});

describe('failure cases', () => {
  describe('formatJson', () => {
    it('does not put an array of several objects on one line, even when it would fit', () => {
      // ARRANGE
      const value: JsonValue = { list: [{ a: 1 }, { b: 2 }] };
      // ACT
      const actual = formatJson(value);
      // ASSERT
      expect(actual).not.toContain('[{ "a": 1 }, { "b": 2 }]');
      expect(JSON.parse(actual)).toEqual(value);
    });
  });
});

describe('edge cases', () => {
  describe('formatJson', () => {
    it('expands a flat array that no longer fits the print width', () => {
      // ARRANGE
      const long = Array.from({ length: 12 }, (_, i) => `a-rather-long-entry-${i}`);
      // ACT
      const out = formatJson({ long });
      // ASSERT
      expect(out.split('\n').length).toBeGreaterThan(5);
      expect(JSON.parse(out)).toEqual({ long });
    });

    it('counts the comma after a property when it decides to expand an array', () => {
      // ARRANGE
      const exactFit = 'x'.repeat(109);
      // ACT
      const actual = formatJson({ k: [exactFit], z: [exactFit] });
      // ASSERT
      expect(actual).toBe(`{\n  "k": [\n    "${exactFit}"\n  ],\n  "z": ["${exactFit}"]\n}\n`);
    });

    it('prints empty containers compactly', () => {
      // ARRANGE
      // ACT
      const actual = formatJson({ a: [], b: {} });
      // ASSERT
      expect(actual).toBe('{\n  "a": [],\n  "b": {}\n}\n');
    });
  });
});
