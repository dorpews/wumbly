import {
  Client as FluxerClient,
  Events,
  serializeError,
  type ClientOptions as FluxerClientOptions,
  type Message,
} from '@fluxerjs/core';
import { createCommandContext, isCommand } from './commands/command';
import { CooldownStore } from './commands/cooldown';
import { CommandStore } from './commands/store';
import type { Command } from './commands/command';
import type { Middleware } from './commands/middleware';
import type { CommandContext } from './commands/types';
import { isListener, type Listener } from './events/listener';
import { ListenerStore } from './events/store';
import { loadDirectory } from './loaders/load';
import type { LoadedModules } from './loaders/load';
import type {
  PrefixOption,
  ClientMessages,
  ClientOptions,
} from './types';
import { formatDuration, tokenize } from './util/tokenize';
import { resolve } from 'node:path';
import { VoiceManager } from './voice/manager';

const DEFAULT_MESSAGES: ClientMessages = {
  guildOnly: 'This command can only be used in a server.',
  ownerOnly: 'This command is restricted to the bot owner.',
  cooldown: (retryAfterMs: number) =>
    `Wait ${formatDuration(retryAfterMs)} before using this command again.`,
  error: 'Something went wrong while running this command.',
};

export interface ResolvedClientOptions {
  prefix: PrefixOption;
  owners: readonly string[];
  allowBots: boolean;
  allowDMs: boolean;
  middlewares: readonly Middleware[];
  loadDirs: readonly string[];
  extensions?: readonly string[];
  ignore: readonly string[];
  cacheBust: boolean;
  messages: ClientMessages;
  onCommandError?: ClientOptions['onCommandError'];
  onListenerError?: ClientOptions['onListenerError'];
}

function resolveOptions(options: ClientOptions): ResolvedClientOptions {
  const dirs = new Set<string>();
  if (options.commandsDir) dirs.add(options.commandsDir);
  if (options.listenersDir) dirs.add(options.listenersDir);
  for (const dir of options.loadDirs ?? []) dirs.add(dir);

  return {
    prefix: options.prefix ?? '!',
    owners: Object.freeze([...(options.owners ?? [])]),
    allowBots: options.allowBots ?? false,
    allowDMs: options.allowDMs ?? true,
    middlewares: Object.freeze([...(options.middlewares ?? [])]),
    loadDirs: Object.freeze([...dirs]),
    ...(options.extensions ? { extensions: Object.freeze([...options.extensions]) } : {}),
    ignore: Object.freeze([...(options.ignore ?? [])]),
    cacheBust: options.cacheBust ?? true,
    messages: { ...DEFAULT_MESSAGES, ...options.messages },
    ...(options.onCommandError ? { onCommandError: options.onCommandError } : {}),
    ...(options.onListenerError ? { onListenerError: options.onListenerError } : {}),
  };
}

async function resolvePrefix(
  option: PrefixOption,
  message: Message,
): Promise<string | null> {
  if (typeof option === 'string') return option || null;

  if (typeof option !== 'function') {
    const matches = option.filter(
      (prefix) => prefix.length > 0 && message.content.startsWith(prefix),
    );
    return matches.sort((a, b) => b.length - a.length)[0] ?? null;
  }

  const resolved = await option(message);
  return resolved || null;
}

/**
 * Fluxer client with commands, listeners, middleware and loading on top.
 *
 * This class extends `@fluxerjs/core`'s `Client`, so the whole Fluxer API is
 * still available (`this.guilds`, `this.channels`, `this.rest`, ...).
 */
export class Client extends FluxerClient {
  readonly commands = new CommandStore();
  readonly listenerStore = new ListenerStore();
  readonly cooldowns = new CooldownStore();
  readonly config: ResolvedClientOptions;
  readonly voice: VoiceManager;

  private readonly loadedDirs = new Set<string>();
  private started = false;

  private readonly onMessage = (message: Message): void => {
    void this.handleMessage(message).catch((error) => {
      this.logger.error('Message handling failed', { error: serializeError(error) });
    });
  };

  constructor(options: ClientOptions = {}) {
    super(options.client);
    this.config = resolveOptions(options);
    this.voice = new VoiceManager(this, options.voice ?? null);
    this.on(Events.MessageCreate, this.onMessage);
  }

  /** Register commands and/or listeners. */
  register(...items: Array<Command | Listener>): this {
    const commands: Command[] = [];
    const listeners: Listener[] = [];

    for (const item of items) {
      if (isListener(item)) listeners.push(item);
      else if (isCommand(item)) commands.push(item);
      else throw new TypeError('register() expects a command or a listener');
    }

    this.registerCommand(...commands);
    this.registerListener(...listeners);
    return this;
  }

  registerCommand(...commands: Command[]): this {
    this.commands.addMany(commands);
    return this;
  }

  registerListener(...listeners: Listener[]): this {
    this.listenerStore.addMany(listeners);
    for (const listener of listeners) this.listenerStore.attachOne(this, listener);
    return this;
  }

  /** Load commands and listeners from the configured directories. */
  async load(): Promise<LoadedModules> {
    const result: LoadedModules = { commands: [], listeners: [], files: [] };

    for (const directory of this.config.loadDirs) {
      const absolute = resolve(directory);
      if (this.loadedDirs.has(absolute)) continue;

      const loaded = await loadDirectory(absolute, {
        ...(this.config.extensions ? { extensions: this.config.extensions } : {}),
        ignore: this.config.ignore,
        cacheBust: this.config.cacheBust,
      });

      this.commands.addMany(loaded.commands);
      this.registerListener(...loaded.listeners);
      this.loadedDirs.add(absolute);

      result.commands.push(...loaded.commands);
      result.listeners.push(...loaded.listeners);
      result.files.push(...loaded.files);
    }

    return result;
  }

  /** Drop loaded commands/listeners and scan the configured directories again. */
  async reload(): Promise<LoadedModules> {
    this.listenerStore.detach(this);
    this.listenerStore.clear();
    this.commands.clear();
    this.cooldowns.clear();
    this.loadedDirs.clear();
    return this.load();
  }

  /**
   * Load modules, attach listeners and log in.
   *
   * @param token Token to use. Defaults to `FLUXER_BOT_TOKEN`.
   */
  async start(
    token?: string,
    options?: { signal?: AbortSignal },
  ): Promise<this> {
    await this.load();
    this.listenerStore.attach(this);

    const resolvedToken = (token ?? process.env.FLUXER_BOT_TOKEN)?.trim();
    if (!resolvedToken) {
      throw new Error(
        'A Fluxer bot token is required. Pass it to start() or set FLUXER_BOT_TOKEN.',
      );
    }

    await this.login(resolvedToken, options);
    this.started = true;
    return this;
  }

  /** Detach listeners, leave voice, and disconnect from Fluxer. */
  async stop(): Promise<void> {
    this.listenerStore.detach(this);
    this.cooldowns.clear();
    this.started = false;
    await this.voice.leaveAll();
    await this.destroy();
  }

  /** Whether `start()` has been called on this instance. */
  get isStarted(): boolean {
    return this.started;
  }

  /** Whether a user ID is in `owners`. */
  isOwner(userId: string): boolean {
    return this.config.owners.includes(userId);
  }

  /** Called by the listener store when a listener throws. */
  async handleListenerError(
    error: unknown,
    listener: Listener,
    args: readonly unknown[],
  ): Promise<void> {
    if (this.config.onListenerError) {
      await this.config.onListenerError(error, listener.event, args);
      return;
    }

    this.logger.error('Listener failed', {
      event: listener.event,
      error: serializeError(error),
    });
  }

  private async handleMessage(message: Message): Promise<void> {
    if (message.author.bot && !this.config.allowBots) return;
    if (!message.guildId && !this.config.allowDMs) return;

    const prefix = await resolvePrefix(this.config.prefix, message).catch((error) => {
      this.logger.error('Prefix resolver failed', { error: serializeError(error) });
      return null;
    });
    if (!prefix || !message.content.startsWith(prefix)) return;

    const input = message.content.slice(prefix.length).trimStart();
    if (!input) return;

    const [name, ...args] = tokenize(input);
    if (!name) return;

    const command = this.commands.get(name);
    if (!command) return;

    if (command.guildOnly && !message.guildId) {
      await this.replySafely(message, this.config.messages.guildOnly);
      return;
    }

    if (command.ownerOnly && !this.isOwner(message.author.id)) {
      await this.replySafely(message, this.config.messages.ownerOnly);
      return;
    }

    const ctx = createCommandContext(this, message, command, args, input);

    await this.runMiddlewares(ctx);
  }

  private async runMiddlewares(ctx: CommandContext): Promise<void> {
    const stack = [...this.config.middlewares, ...ctx.command.middlewares];
    let position = -1;

    const dispatch = async (index: number): Promise<void> => {
      if (index <= position) {
        throw new Error('next() called more than once in a middleware');
      }
      position = index;

      const middleware = stack[index];
      if (middleware) {
        await middleware.run(ctx, () => dispatch(index + 1));
        return;
      }

      const cooldown = this.cooldowns.consume(ctx.command, ctx);
      if (!cooldown.ok) {
        await this.replySafely(
          ctx.message,
          this.config.messages.cooldown(cooldown.retryAfter),
        );
        return;
      }

      await ctx.command.run(ctx);
    };

    try {
      await dispatch(0);
    } catch (error) {
      await this.handleCommandError(error, ctx);
    }
  }

  private async handleCommandError(
    error: unknown,
    ctx: CommandContext,
  ): Promise<void> {
    if (this.config.onCommandError) {
      await this.config.onCommandError(error, ctx);
      return;
    }

    this.logger.error('Command failed', {
      command: ctx.command.name,
      userId: ctx.author.id,
      error: serializeError(error),
    });
    await this.replySafely(ctx.message, this.config.messages.error);
  }

  private async replySafely(message: Message, content: string): Promise<void> {
    try {
      await message.reply(content);
    } catch (error) {
      this.logger.warn('Could not send reply', { error: serializeError(error) });
    }
  }
}
