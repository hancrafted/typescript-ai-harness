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

/** Prettier breaks an array of several arrays or objects even when it would fit. */
const mustBreak = (items: JsonValue[]): boolean => items.length > 1 && items.every(isContainer);

const CLOSER = { '[': ']', '{': '}' } as const;

function expand(open: keyof typeof CLOSER, lines: string[], indent: string): string {
  const inner = `${indent}  `;
  return [open, lines.map((line) => `${inner}${line}`).join(',\n'), `${indent}${CLOSER[open]}`].join('\n');
}

function formatArray(items: JsonValue[], indent: string, headWidth: number): string {
  const flat = inline(items);
  if (!mustBreak(items) && indent.length + headWidth + flat.length <= PRINT_WIDTH) return flat;
  const lines = items.map((item) => format(item, `${indent}  `, 0));
  return expand('[', lines, indent);
}

function formatObject(object: JsonObject, indent: string): string {
  const lines = Object.entries(object).map(([key, item]) => {
    const head = `${JSON.stringify(key)}: `;
    return `${head}${format(item, `${indent}  `, head.length)}`;
  });
  return expand('{', lines, indent);
}

function format(value: JsonValue, indent: string, headWidth: number): string {
  if (Array.isArray(value)) return formatArray(value, indent, headWidth);
  if (isObject(value) && Object.keys(value).length) return formatObject(value, indent);
  return inline(value);
}

/**
 * Pretty-print JSON the way oxfmt and prettier lay it out: objects are
 * expanded, arrays stay on one line while they fit the print width (and do not
 * hold several containers), with 2-space indents. A generated config then
 * passes the Target's own `oxfmt --check` before its first format run.
 */
export function formatJson(value: JsonValue): string {
  return `${format(value, '', 0)}\n`;
}
