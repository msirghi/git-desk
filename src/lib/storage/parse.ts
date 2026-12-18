// Parsers for stored values: each takes what was stored and gives a value, or undefined when it
// isn't one (the reader then gets its fallback).
import type { Parse } from './storage'

/** true / false; also the '1' / '0' and 'true' / 'false' written before values were JSON. */
export const asBool: Parse<boolean> = (v) =>
  v === true || v === 1 || v === '1' || v === 'true'
    ? true
    : v === false || v === 0 || v === '0' || v === 'false'
      ? false
      : undefined

export const asNumber: Parse<number> = (v) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) ? n : undefined
}

export const asString: Parse<string> = (v) =>
  typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : undefined

/** A list of strings; anything else in it is dropped. */
export const asStrings: Parse<string[]> = (v) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined

/** One of a known set of values. */
export const oneOf =
  <T extends string>(values: readonly T[]): Parse<T> =>
  (v) =>
    values.includes(v as T) ? (v as T) : undefined

/** An object (not a list); its fields are the caller's to check. */
export const asObject = <T extends object>(v: unknown): T | undefined =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as T) : undefined

/** A list whose items the caller trusts to have the stored shape. */
export const asList = <T>(v: unknown): T[] | undefined => (Array.isArray(v) ? (v as T[]) : undefined)
