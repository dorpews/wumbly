import type { ClientEventName, ClientEvents } from '../platform/types';
import type { Client } from '../client';
import type { Awaitable } from '../types';

/** Runtime brand used by the loader to recognise events. */
export const EVENT_BRAND: unique symbol = Symbol.for('wumbly.event');

/** Options accepted by {@link Event}. */
export interface EventOptions<K extends ClientEventName> {
  event: K;
  once?: boolean;
  run: (client: Client, ...args: ClientEvents[K]) => Awaitable<unknown>;
}

/**
 * An immutable event definition.
 *
 * @example
 * export default new Event({
 *   event: 'ready',
 *   once: true,
 *   run: (client) => client.logger.info(`Logged in as ${client.user?.username}`),
 * });
 */
export class Event<K extends ClientEventName = ClientEventName> {
  readonly [EVENT_BRAND] = true as const;
  readonly event: K;
  readonly once: boolean;
  readonly run: (client: Client, ...args: ClientEvents[K]) => Awaitable<unknown>;

  constructor(input: EventOptions<K>) {
    if (!input.event) throw new TypeError('Event name is required');

    this.event = input.event;
    this.once = input.once ?? false;
    this.run = input.run;
    Object.freeze(this);
  }
}

/** Type guard used by the directory loader. */
export function isEvent(value: unknown): value is Event {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<PropertyKey, unknown>)[EVENT_BRAND] === true
  );
}

/** Create an event definition. */
export function createEvent<K extends ClientEventName>(
  input: EventOptions<K>,
): Event<K> {
  return new Event(input);
}

/** @deprecated Use `createEvent`. */
export function createListener<K extends ClientEventName>(
  input: EventOptions<K>,
): Event<K> {
  return new Event(input);
}

/** @deprecated Use `EVENT_BRAND`. */
export const LISTENER_BRAND = EVENT_BRAND;
/** @deprecated Use `EventOptions`. */
export type ListenerOptions<K extends ClientEventName> = EventOptions<K>;
/** @deprecated Use `Event`. */
export const Listener = Event;
/** @deprecated Use `Event`. */
export type Listener<K extends ClientEventName = ClientEventName> = Event<K>;
/** @deprecated Use `isEvent`. */
export function isListener(value: unknown): value is Event {
  return isEvent(value);
}
