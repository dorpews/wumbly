import type { VoiceChannel } from '@fluxerjs/core';
import type { Client } from '../client';
import type { VoiceProvider, VoiceSession } from './types';

/** Thrown when voice is used without a provider. */
export class VoiceUnavailableError extends Error {
  constructor() {
    super(
      'Voice is not enabled. Wumbly does not bundle @fluxerjs/voice/LiveKit; ' +
        'install or write a provider and pass it to `new Client({ voice })` ' +
        'or call `client.voice.use(provider)`.',
    );
    this.name = 'VoiceUnavailableError';
  }
}

/** Provider-agnostic voice session registry. */
export class VoiceManager {
  private provider: VoiceProvider | null;
  private readonly sessions = new Map<string, VoiceSession>();

  constructor(
    readonly client: Client,
    provider: VoiceProvider | null = null,
  ) {
    this.provider = provider;
  }

  /** True when a provider is configured. */
  get available(): boolean {
    return this.provider !== null;
  }

  /** Replace the current provider. Existing sessions are left untouched. */
  use(provider: VoiceProvider | null): this {
    this.provider = provider;
    return this;
  }

  get(channelId: string): VoiceSession | null {
    return this.sessions.get(channelId) ?? null;
  }

  async join(channel: VoiceChannel): Promise<VoiceSession> {
    const existing = this.sessions.get(channel.id);
    if (existing) return existing;
    if (!this.provider) throw new VoiceUnavailableError();

    const session = await this.provider.join(this.client, channel);
    this.sessions.set(channel.id, session);
    return session;
  }

  async leave(channelOrId: VoiceChannel | string): Promise<boolean> {
    const channelId = typeof channelOrId === 'string' ? channelOrId : channelOrId.id;
    const session = this.sessions.get(channelId);
    if (!session) return false;

    this.sessions.delete(channelId);
    await session.leave();
    return true;
  }

  async leaveAll(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.allSettled(sessions.map((session) => session.leave()));
  }
}
