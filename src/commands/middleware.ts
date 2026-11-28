import type { Awaitable } from '../types';
import type { CommandContext } from './types';

/** Call to continue to the next middleware or to the command itself. */
export type MiddlewareNext = () => Promise<void>;

/** Options accepted by {@link Middleware}. */
export interface MiddlewareOptions {
  /** Optional label used in logs and errors. */
  name?: string;
  run: (ctx: CommandContext, next: MiddlewareNext) => Awaitable<unknown>;
}

/**
 * Code that runs before a command.
 *
 * Call `next()` to continue. Skip it to stop the command, optionally replying
 * through `ctx.reply()` first.
 *
 * @example
 * export default createMiddleware({
 *   name: 'guild-only',
 *   run: async (ctx, next) => {
 *     if (!ctx.guild) {
 *       await ctx.reply('This command only works in a server.');
 *       return;
 *     }
 *     await next();
 *   },
 * });
 */
export class Middleware {
  readonly name: string | null;
  readonly run: (ctx: CommandContext, next: MiddlewareNext) => Awaitable<unknown>;

  constructor(options: MiddlewareOptions) {
    this.name = options.name ?? null;
    this.run = options.run;
    Object.freeze(this);
  }
}

/** Create a middleware. */
export function createMiddleware(options: MiddlewareOptions): Middleware {
  return new Middleware(options);
}
