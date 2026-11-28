import type { ClientEventName, ClientEvents } from '@fluxerjs/core';
import type { Client } from '../client';
import type { Awaitable } from '../types';

/** Runtime brand used by the loader to recognise listeners. */
export const LISTENER_BRAND: unique symbol = Symbol.for('wumbly.listener');

/** Options accepted by {@link Listener}. */
export interface ListenerOptions<K extends ClientEventName> {
  event: K;
  once?: boolean;
  run: (client: Client, ...args: ClientEvents[K]) => Awaitable<unknown>;
}

/**
 * An immutable event listener definition.
 *
 * @example
 * export default new Listener({
 *   event: 'ready',
 *   once: true,
 *   run: (client) => client.logger.info(`Logged in as ${client.user?.username}`),
 * });
 */
export class Listener<K extends ClientEventName = ClientEventName> {
  readonly [LISTENER_BRAND] = true as const;
  readonly event: K;
  readonly once: boolean;
  readonly run: (client: Client, ...args: ClientEvents[K]) => Awaitable<unknown>;

  constructor(input: ListenerOptions<K>) {
    if (!input.event) throw new TypeError('Listener event is required');

    this.event = input.event;
    this.once = input.once ?? false;
    this.run = input.run;
    Object.freeze(this);
  }
}

/** Type guard used by the directory loader. */
export function isListener(value: unknown): value is Listener {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<PropertyKey, unknown>)[LISTENER_BRAND] === true
  );
}

/** Create a listener definition. */
export function createListener<K extends ClientEventName>(
  input: ListenerOptions<K>,
): Listener<K> {
  return new Listener(input);
}

/** Alias for {@link createListener}. */
export function createEvent<K extends ClientEventName>(
  input: ListenerOptions<K>,
): Listener<K> {
  return new Listener(input);
}
