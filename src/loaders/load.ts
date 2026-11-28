import { pathToFileURL } from 'node:url';
import { isCommand } from '../commands/command';
import type { Command } from '../commands/command';
import { isListener, type Listener } from '../events/listener';
import { collectFiles, type WalkOptions } from './files';

export interface LoadOptions extends WalkOptions {
  /** Add a unique query string to each import. Default: `true`. */
  cacheBust?: boolean;
}

export interface LoadedModules {
  commands: Command[];
  listeners: Listener[];
  files: string[];
}

/** Error thrown when a module cannot be imported. */
export class ModuleLoadError extends Error {
  readonly file: string;

  constructor(file: string, cause: unknown) {
    super(`Could not load module: ${file}`, { cause });
    this.name = 'ModuleLoadError';
    this.file = file;
  }
}

let importCounter = 0;

function flatten(value: unknown, output: unknown[], seen: Set<unknown>): void {
  if (Array.isArray(value)) {
    for (const item of value) flatten(item, output, seen);
    return;
  }
  if (value === null || value === undefined || seen.has(value)) return;
  seen.add(value);
  output.push(value);
}

function extractExports(module: Record<string, unknown>): {
  commands: Command[];
  listeners: Listener[];
} {
  const values: unknown[] = [];
  const seen = new Set<unknown>();

  for (const value of Object.values(module)) {
    flatten(value, values, seen);
  }

  const commands: Command[] = [];
  const listeners: Listener[] = [];

  for (const value of values) {
    if (isCommand(value)) commands.push(value);
    else if (isListener(value)) listeners.push(value);
  }

  return { commands, listeners };
}

async function importFile(
  file: string,
  options: LoadOptions,
): Promise<{ commands: Command[]; listeners: Listener[] }> {
  const url = pathToFileURL(file);
  if (options.cacheBust !== false) {
    url.searchParams.set('wumbly', `${Date.now()}-${++importCounter}`);
  }

  let module: Record<string, unknown>;
  try {
    module = (await import(url.href)) as Record<string, unknown>;
  } catch (error) {
    throw new ModuleLoadError(file, error);
  }

  return extractExports(module);
}

/** Import a single file and pull commands/listeners out of its exports. */
export async function loadFile(
  file: string,
  options: LoadOptions = {},
): Promise<{ commands: Command[]; listeners: Listener[] }> {
  return importFile(file, options);
}

/** Scan a directory recursively and import every command/listener it exports. */
export async function loadDirectory(
  directory: string,
  options: LoadOptions = {},
): Promise<LoadedModules> {
  const files = await collectFiles(directory, options);
  const commands: Command[] = [];
  const listeners: Listener[] = [];

  for (const file of files) {
    const loaded = await importFile(file, options);
    commands.push(...loaded.commands);
    listeners.push(...loaded.listeners);
  }

  return { commands, listeners, files };
}
