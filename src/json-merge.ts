import type { JsonObject, JsonValue } from './types';

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function mergeValue(existing: JsonValue | undefined, patch: JsonValue): JsonValue {
  if (isObject(existing) && isObject(patch)) return mergeObjects(existing, patch);
  if (Array.isArray(existing) && Array.isArray(patch)) {
    const known = new Set(existing.map((v) => JSON.stringify(v)));
    return [...existing, ...patch.filter((v) => !known.has(JSON.stringify(v)))];
  }
  return patch;
}

/** Objects merge key by key, arrays union (existing first), anything else takes the patch. Existing-only keys survive. */
export function mergeObjects(existing: JsonObject, patch: JsonObject): JsonObject {
  const merged: JsonObject = { ...existing };
  for (const [key, value] of Object.entries(patch)) merged[key] = mergeValue(existing[key], value);
  return merged;
}

/** Merge `patch` into the JSON text `existing` (empty or absent text counts as `{}`); throws on invalid JSON. */
export function mergeJsonText(existing: string | undefined, patch: JsonObject, label: string): string {
  let base: JsonValue = {};
  if (existing?.trim()) {
    try {
      base = JSON.parse(existing) as JsonValue;
    } catch (cause) {
      throw new Error(`${label}: existing file is not valid JSON, refusing to merge into it`, { cause });
    }
  }
  if (!isObject(base)) throw new Error(`${label}: existing JSON is not an object, refusing to merge into it`);
  return `${JSON.stringify(mergeObjects(base, patch), null, 2)}\n`;
}
