import type { VoiceChannel } from '@fluxerjs/core';
import type { Client } from '../client';

/** Anything a provider can play. Providers may support only a subset. */
export type VoiceSource = string | Uint8Array | AsyncIterable<Uint8Array>;

export interface VoicePlayOptions {
  /** Optional volume hint, 0..1. */
  volume?: number;
  /** Loop the source when the provider supports it. */
  loop?: boolean;
}

/** One active voice connection. */
export interface VoiceSession {
  readonly provider: string;
  readonly channel: VoiceChannel;
  /** Leave the channel and release resources. */
  leave(): Promise<void>;
  /** Play a source. Optional: not every provider implements playback. */
  play?(source: VoiceSource, options?: VoicePlayOptions): Promise<void>;
  /** Stop the current source. Optional. */
  stop?(): void;
}

/**
 * Voice is a plug-in boundary on purpose.
 *
 * Wumbly does not depend on `@fluxerjs/voice` (and therefore never imports
 * LiveKit's native bindings), so Termux/Android and other constrained
 * environments can supply a pure implementation or skip voice entirely.
 */
export interface VoiceProvider {
  readonly name: string;
  join(client: Client, channel: VoiceChannel): Promise<VoiceSession>;
}
