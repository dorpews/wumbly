import type { Command } from './command';

function assertFree(
  key: string,
  command: Command,
  names: Map<string, Command>,
  aliases: Map<string, Command>,
): void {
  const existing = names.get(key) ?? aliases.get(key);
  if (existing && existing !== command) {
    throw new Error(`Command key "${key}" is already used by "${existing.name}"`);
  }
}

/** Registry for commands and their aliases. Lookups are case-insensitive. */
export class CommandStore {
  private byName = new Map<string, Command>();
  private byAlias = new Map<string, Command>();

  /** Register one command. Throws if its name or an alias is already taken. */
  add(command: Command): void {
    this.addMany([command]);
  }

  /** Register several commands, validating every key before committing. */
  addMany(commands: Iterable<Command>): void {
    const names = new Map(this.byName);
    const aliases = new Map(this.byAlias);

    for (const command of commands) {
      const nameKey = command.name.toLowerCase();
      assertFree(nameKey, command, names, aliases);
      names.set(nameKey, command);

      const localAliases = new Set<string>();
      for (const alias of command.aliases) {
        const aliasKey = alias.toLowerCase();
        if (!aliasKey || aliasKey === nameKey || localAliases.has(aliasKey)) continue;
        assertFree(aliasKey, command, names, aliases);
        localAliases.add(aliasKey);
        aliases.set(aliasKey, command);
      }
    }

    this.byName = names;
    this.byAlias = aliases;
  }

  /** Find a command by name or alias. */
  get(name: string): Command | null {
    const key = name.toLowerCase();
    return this.byName.get(key) ?? this.byAlias.get(key) ?? null;
  }

  has(name: string): boolean {
    return this.get(name) !== null;
  }

  /** All registered commands, in insertion order. */
  list(): Command[] {
    return [...this.byName.values()];
  }

  get size(): number {
    return this.byName.size;
  }

  clear(): void {
    this.byName.clear();
    this.byAlias.clear();
  }
}
