import type { Message, MessagePrepareInput, ReplyOptions } from '@fluxerjs/core';
import type { Client } from '../client';
import {
  COMMAND_BRAND,
  type CommandContext,
  type CommandOptions,
  type CooldownOptions,
  type ReplyInput,
} from './types';
import type { Middleware } from './middleware';

function normalizeCooldown(
  cooldown: CommandOptions['cooldown'],
): CooldownOptions | null {
  if (cooldown === undefined) return null;

  const value =
    typeof cooldown === 'number'
      ? { limit: 1, window: cooldown, scope: 'user' as const }
      : { ...cooldown };

  if (!Number.isFinite(value.limit) || value.limit <= 0) {
    throw new TypeError('cooldown.limit must be a positive number');
  }
  if (!Number.isFinite(value.window) || value.window <= 0) {
    throw new TypeError('cooldown.window must be a positive number');
  }

  return Object.freeze({
    limit: Math.floor(value.limit),
    window: Math.floor(value.window),
    scope: value.scope ?? 'user',
  });
}

/**
 * An immutable command definition.
 *
 * @example
 * export default new Command({
 *   name: 'ping',
 *   description: 'Check the latency',
 *   run: (ctx) => ctx.reply('Pong!'),
 * });
 */
export class Command {
  readonly [COMMAND_BRAND] = true as const;
  readonly name: string;
  readonly description: string;
  readonly aliases: readonly string[];
  readonly category: string | null;
  readonly guildOnly: boolean;
  readonly ownerOnly: boolean;
  readonly cooldown: CooldownOptions | null;
  readonly middlewares: readonly Middleware[];
  readonly run: (ctx: CommandContext) => unknown | Promise<unknown>;

  constructor(options: CommandOptions) {
    const name = options.name.trim();
    if (!name) throw new TypeError('Command name is required');
    if (/\s/.test(name)) throw new TypeError('Command names cannot contain whitespace');

    this.name = name;
    this.description = options.description ?? '';
    this.aliases = Object.freeze([...new Set(options.aliases ?? [])]);
    this.category = options.category ?? null;
    this.guildOnly = options.guildOnly ?? false;
    this.ownerOnly = options.ownerOnly ?? false;
    this.cooldown = normalizeCooldown(options.cooldown);
    this.middlewares = Object.freeze([...(options.middlewares ?? [])]);
    this.run = options.run;
    Object.freeze(this);
  }
}

/** Type guard used by the directory loader. */
export function isCommand(value: unknown): value is Command {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<PropertyKey, unknown>)[COMMAND_BRAND] === true
  );
}

/** Build the object passed to a command's `run`. */
export function createCommandContext(
  client: Client,
  message: Message,
  command: Command,
  args: readonly string[],
  input: string,
): CommandContext {
  const frozenArgs = Object.freeze([...args]);

  return {
    client,
    message,
    command,
    author: message.author,
    args: frozenArgs,
    input,
    get rest() {
      return frozenArgs.join(' ');
    },
    get channel() {
      return message.channel;
    },
    get guild() {
      return message.guild;
    },
    get member() {
      return message.member;
    },
    reply(options: ReplyInput, replyOptions?: ReplyOptions) {
      return message.reply(options, replyOptions);
    },
    send(options: MessagePrepareInput) {
      const channel = message.channel;
      if (!channel) {
        return Promise.reject(new Error('The message has no text-based channel'));
      }
      return channel.send(options);
    },
  };
}

/** Create a command definition. */
export function createCommand(options: CommandOptions): Command {
  return new Command(options);
}
