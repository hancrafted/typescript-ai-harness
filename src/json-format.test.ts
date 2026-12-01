import { describe, expect, it } from 'vitest';

import { formatJson } from './json-format';

describe('formatJson - success cases', () => {
  it('keeps arrays on one line, with a trailing flat object inline', () => {
    expect(formatJson({ files: ['a', 'b'], rule: ['error', { max: 7 }] })).toBe(
      '{\n  "files": ["a", "b"],\n  "rule": ["error", { "max": 7 }]\n}\n',
    );
  });

  it('expands objects, and arrays of several objects', () => {
    expect(formatJson({ list: [{ files: ['x'] }, { files: ['y'] }] })).toBe(
      '{\n  "list": [\n    {\n      "files": ["x"]\n    },\n    {\n      "files": ["y"]\n    }\n  ]\n}\n',
    );
  });
});

describe('formatJson - edge cases', () => {
  it('expands a flat array that no longer fits the print width', () => {
    const long = Array.from({ length: 12 }, (_, i) => `a-rather-long-entry-${i}`);
    const out = formatJson({ long });
    expect(out.split('\n').length).toBeGreaterThan(5);
    expect(JSON.parse(out)).toEqual({ long });
  });

  it('prints empty containers compactly', () => {
    expect(formatJson({ a: [], b: {} })).toBe('{\n  "a": [],\n  "b": {}\n}\n');
  });
});
