import type { Client } from '../client';
import type { Event } from './event';

type Handler = (...args: unknown[]) => void;

/** Keeps events registered and attaches them to the Fluxer client. */
export class EventStore {
  private readonly items = new Set<Event>();
  private readonly handlers = new Map<Event, Handler>();

  add(event: Event): void {
    this.items.add(event);
  }

  addMany(events: Iterable<Event>): void {
    for (const event of events) this.add(event);
  }

  list(): Event[] {
    return [...this.items];
  }

  get size(): number {
    return this.items.size;
  }

  /** Attach a event if it has not been attached yet. */
  attachOne(client: Client, event: Event): void {
    if (this.handlers.has(event)) return;

    const handler: Handler = (...args) => {
      try {
        Promise.resolve(
          (event.run as (...input: unknown[]) => unknown)(client, ...args),
        ).catch((error) => {
          void client.handleEventError(error, event, args);
        });
      } catch (error) {
        void client.handleEventError(error, event, args);
      }
    };

    if (event.once) {
      client.once(event.event as never, handler as never);
    } else {
      client.on(event.event as never, handler as never);
    }

    this.handlers.set(event, handler);
  }

  /** Attach every known event. */
  attach(client: Client): void {
    for (const event of this.items) this.attachOne(client, event);
  }

  /** Remove every attached handler from the client. */
  detach(client: Client): void {
    for (const [event, handler] of this.handlers) {
      client.off(event.event as never, handler as never);
    }
    this.handlers.clear();
  }

  clear(): void {
    this.items.clear();
    this.handlers.clear();
  }
}

/** @deprecated Use `EventStore`. */
export const ListenerStore = EventStore;
/** @deprecated Use `EventStore`. */
export type ListenerStore = EventStore;
