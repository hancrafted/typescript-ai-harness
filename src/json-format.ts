import type { JsonObject, JsonValue } from './types';

const PRINT_WIDTH = 120;

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isContainer = (value: JsonValue): boolean => typeof value === 'object' && value !== null;

function inline(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`;
  if (isObject(value)) {
    const entries = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${inline(item)}`);
    return entries.length ? `{ ${entries.join(', ')} }` : '{}';
  }
  return JSON.stringify(value);
}

const mustBreak = (items: JsonValue[]): boolean => items.length > 1 && items.every(isContainer);

const CLOSER = { '[': ']', '{': '}' } as const;

function expand(open: keyof typeof CLOSER, lines: string[], indent: string): string {
  const inner = `${indent}  `;
  return [open, lines.map((line) => `${inner}${line}`).join(',\n'), `${indent}${CLOSER[open]}`].join('\n');
}

interface Position {
  indent: string;
  headWidth: number;
  commaWidth: number;
}

const commaAfter = (index: number, count: number): number => (index < count - 1 ? 1 : 0);

function formatArray(items: JsonValue[], { indent, headWidth, commaWidth }: Position): string {
  const flat = inline(items);
  if (!mustBreak(items) && indent.length + headWidth + flat.length + commaWidth <= PRINT_WIDTH) return flat;
  const inner = `${indent}  `;
  const lines = items.map((item, index) =>
    format(item, { indent: inner, headWidth: 0, commaWidth: commaAfter(index, items.length) }),
  );
  return expand('[', lines, indent);
}

function formatObject(object: JsonObject, indent: string): string {
  const entries = Object.entries(object);
  const lines = entries.map(([key, item], index) => {
    const head = `${JSON.stringify(key)}: `;
    const position = { indent: `${indent}  `, headWidth: head.length, commaWidth: commaAfter(index, entries.length) };
    return `${head}${format(item, position)}`;
  });
  return expand('{', lines, indent);
}

function format(value: JsonValue, position: Position): string {
  if (Array.isArray(value)) return formatArray(value, position);
  if (isObject(value) && Object.keys(value).length) return formatObject(value, position.indent);
  return inline(value);
}

export function formatJson(value: JsonValue): string {
  return `${format(value, { indent: '', headWidth: 0, commaWidth: 0 })}\n`;
}
