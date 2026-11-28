import { readdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { defaultExtensions } from '../runtime/environment';

export interface WalkOptions {
  /** Extensions to include. Defaults to the runtime's defaults. */
  extensions?: readonly string[];
  /** Entry names to skip. Dotfiles and `node_modules` are always skipped. */
  ignore?: readonly string[];
}

function isDeclarationFile(name: string): boolean {
  return /\.d\.[cm]?ts$/.test(name);
}

/** Recursively collect importable module files from a directory. */
export async function collectFiles(
  directory: string,
  options: WalkOptions = {},
): Promise<string[]> {
  const root = resolve(directory);
  const extensions = new Set(options.extensions ?? defaultExtensions);
  const ignored = new Set(options.ignore ?? []);
  const files: string[] = [];

  async function walk(current: string): Promise<void> {
    const entries = await readdir(current, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      if (ignored.has(entry.name)) continue;

      const fullPath = resolve(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      if (isDeclarationFile(entry.name)) continue;
      if (extensions.has(extname(entry.name))) files.push(fullPath);
    }
  }

  await walk(root);
  return files.sort();
}
