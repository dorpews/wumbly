import type {
  Guild,
  GuildMember,
  Message,
  MessagePrepareInput,
  MessageSendOptions,
  ReplyOptions,
  TextBasedChannel,
  User,
} from '@fluxerjs/core';
import type { Client } from '../client';
import type { Awaitable } from '../types';
import type { Command } from './command';

/** Runtime brand used by the loader to recognise commands. */
export const COMMAND_BRAND: unique symbol = Symbol.for('wumbly.command');

/** Where a cooldown bucket is stored. Default: `user`. */
export type CooldownScope = 'user' | 'guild' | 'channel' | 'global';

/** Sliding-window cooldown. */
export interface CooldownOptions {
  /** How many uses are allowed inside the window. */
  limit: number;
  /** Window size in milliseconds. */
  window: number;
  /** Bucket scope. Default: `user`. */
  scope?: CooldownScope;
}

/** Return `false` to stop silently, or a string to stop and reply with it. */
export type GuardResult = boolean | string | void;

/** A check that runs before a command. */
export type Guard = (ctx: CommandContext) => Awaitable<GuardResult>;

/** Options accepted by {@link CommandContext.reply}. */
export type ReplyInput = string | (MessageSendOptions & ReplyOptions);

/** Everything a command receives when it runs. */
export interface CommandContext {
  readonly client: Client;
  readonly message: Message;
  readonly command: Command;
  readonly author: User;
  readonly args: readonly string[];
  /** Raw text after the prefix, including the command name. */
  readonly input: string;
  /** `args` joined back together. */
  readonly rest: string;
  readonly channel: TextBasedChannel | null;
  readonly guild: Guild | null;
  readonly member: GuildMember | null;
  /** Reply to the triggering message. */
  reply(options: ReplyInput, replyOptions?: ReplyOptions): Promise<Message>;
  /** Send in the same channel without a reply reference. */
  send(options: MessagePrepareInput): Promise<Message>;
}

/** Options accepted by {@link Command}. */
export interface CommandOptions {
  name: string;
  description?: string;
  aliases?: readonly string[];
  category?: string;
  guildOnly?: boolean;
  ownerOnly?: boolean;
  /** Number means "one use every N milliseconds". */
  cooldown?: CooldownOptions | number;
  guards?: readonly Guard[];
  run: (ctx: CommandContext) => Awaitable<unknown>;
}
