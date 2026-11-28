import type { Client } from '../client';
import type { Listener } from './listener';

type Handler = (...args: unknown[]) => void;

/** Keeps listeners registered and attaches them to the Fluxer client. */
export class ListenerStore {
  private readonly items = new Set<Listener>();
  private readonly handlers = new Map<Listener, Handler>();

  add(listener: Listener): void {
    this.items.add(listener);
  }

  addMany(listeners: Iterable<Listener>): void {
    for (const listener of listeners) this.add(listener);
  }

  list(): Listener[] {
    return [...this.items];
  }

  get size(): number {
    return this.items.size;
  }

  /** Attach a listener if it has not been attached yet. */
  attachOne(client: Client, listener: Listener): void {
    if (this.handlers.has(listener)) return;

    const handler: Handler = (...args) => {
      try {
        Promise.resolve(
          (listener.run as (...input: unknown[]) => unknown)(client, ...args),
        ).catch((error) => {
          void client.handleListenerError(error, listener, args);
        });
      } catch (error) {
        void client.handleListenerError(error, listener, args);
      }
    };

    if (listener.once) {
      client.once(listener.event, handler as never);
    } else {
      client.on(listener.event, handler as never);
    }

    this.handlers.set(listener, handler);
  }

  /** Attach every known listener. */
  attach(client: Client): void {
    for (const listener of this.items) this.attachOne(client, listener);
  }

  /** Remove every attached handler from the client. */
  detach(client: Client): void {
    for (const [listener, handler] of this.handlers) {
      client.off(listener.event, handler as never);
    }
    this.handlers.clear();
  }

  clear(): void {
    this.items.clear();
    this.handlers.clear();
  }
}
