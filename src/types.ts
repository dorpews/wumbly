import type { ClientEventName, Message } from './platform/types';
import type { CommandContext } from './commands/types';
import type { Middleware } from './commands/middleware';
import type { VoiceProvider } from './voice/types';
import type { PlatformClientOptions } from './platform/client';

/** A value that may or may not be a promise. */
export type Awaitable<T> = T | Promise<T>;

/**
 * Prefix for text commands.
 *
 * A function receives the message and can return a prefix, `null` to ignore it,
 * or a promise for either. Returning a string does not mean the message matched:
 * the client still checks `message.content.startsWith(prefix)`.
 */
export type PrefixOption =
  | string
  | readonly string[]
  | ((message: Message) => Awaitable<string | null | false | undefined>);

/** User-facing strings used by the framework. Override any of them. */
export interface ClientMessages {
  guildOnly: string;
  ownerOnly: string;
  cooldown: (retryAfterMs: number) => string;
  error: string;
}

/** Options accepted by {@link Client}. */
export interface ClientOptions {
  /** Options forwarded to the underlying platform client. */
  client?: PlatformClientOptions;

  /** Prefix (or prefixes) used for text commands. Default: `!`. */
  prefix?: PrefixOption;

  /** User IDs allowed to run commands marked `ownerOnly`. */
  owners?: readonly string[];

  /** Whether messages from other bots are allowed to trigger commands. Default: `false`. */
  allowBots?: boolean;

  /** Whether commands can run in DMs. Default: `true`. */
  allowDMs?: boolean;

  /** Middlewares that run before every command, in order. */
  middlewares?: readonly Middleware[];

  /** Directory containing commands. Loaded by `load()`. */
  commandsDir?: string;

  /** Directory containing events. Loaded by `load()`. */
  eventsDir?: string;
  /** @deprecated Use `eventsDir`. */
  listenersDir?: string;

  /** Extra directories to scan for both commands and events. */
  loadDirs?: readonly string[];

  /** File extensions the loader accepts. Defaults to JS on Node and JS+TS on Bun. */
  extensions?: readonly string[];

  /** File or directory names skipped by the loader. */
  ignore?: readonly string[];

  /** Add a cache-busting query to imported files. Default: `true`. */
  cacheBust?: boolean;

  /** Custom voice provider. No native voice package is bundled. */
  voice?: VoiceProvider;

  /** Overrides for built-in messages. */
  messages?: Partial<ClientMessages>;

  /** Called when a command throws. Default: log and reply with `messages.error`. */
  onCommandError?: (error: unknown, ctx: CommandContext) => Awaitable<unknown>;

  /** Called when an event throws. Default: log the event and error. */
  onEventError?: (
    error: unknown,
    event: ClientEventName,
    args: readonly unknown[],
  ) => Awaitable<unknown>;
  /** @deprecated Use `onEventError`. */
  onListenerError?: (
    error: unknown,
    event: ClientEventName,
    args: readonly unknown[],
  ) => Awaitable<unknown>;
}
