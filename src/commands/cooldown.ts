import type { Command } from './command';
import type { CommandContext, CooldownScope } from './types';

function scopeKey(ctx: CommandContext, scope: CooldownScope): string {
  switch (scope) {
    case 'user':
      return ctx.author.id;
    case 'guild':
      return ctx.message.guildId ?? 'dm';
    case 'channel':
      return ctx.message.channelId ?? 'unknown';
    case 'global':
      return '*';
  }
}

/** Sliding-window cooldown buckets keyed by command and scope. */
export class CooldownStore {
  private readonly buckets = new Map<string, number[]>();

  /** Register a use, or report how long the caller has to wait. */
  consume(
    command: Command,
    ctx: CommandContext,
  ): { ok: true } | { ok: false; retryAfter: number } {
    const cooldown = command.cooldown;
    if (!cooldown) return { ok: true };

    const key = `${command.name}:${cooldown.scope ?? 'user'}:${scopeKey(
      ctx,
      cooldown.scope ?? 'user',
    )}`;
    const now = Date.now();
    const windowStart = now - cooldown.window;
    const hits = (this.buckets.get(key) ?? []).filter((time) => time > windowStart);

    if (hits.length >= cooldown.limit) {
      const oldest = hits[0] ?? now;
      this.buckets.set(key, hits);
      return {
        ok: false,
        retryAfter: Math.max(0, oldest + cooldown.window - now),
      };
    }

    hits.push(now);
    this.buckets.set(key, hits);
    return { ok: true };
  }

  clear(): void {
    this.buckets.clear();
  }
}
