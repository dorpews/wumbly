/** Runtime bits that Wumbly needs to know about, without pulling in Bun-only types. */

export type RuntimeName = 'bun' | 'node';

const runtime = globalThis as typeof globalThis & { Bun?: unknown };

/** True when the current process is Bun. */
export const isBun = typeof runtime.Bun !== 'undefined';

/** Human-readable runtime name. */
export const runtimeName: RuntimeName = isBun ? 'bun' : 'node';

/**
 * File extensions the loader should try.
 *
 * Bun can import TypeScript directly, so it gets the TS extensions for free.
 * Node only gets the JavaScript ones unless the caller passes its own list.
 */
export const defaultExtensions: readonly string[] = Object.freeze(
  isBun
    ? ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs']
    : ['.js', '.mjs', '.cjs'],
);
