import { Events } from '../platform/events';
import type { Channel } from '../platform/types';
import type { Client } from '../client';
import type { VoiceProvider, VoiceSession } from './types';

/** Thrown when voice is used without a provider. */
export class VoiceUnavailableError extends Error {
  constructor() {
    super(
      'Voice is not enabled. Pass a provider to `new Client({ voice })` or call `client.voice.use(provider)`.',
    );
    this.name = 'VoiceUnavailableError';
  }
}

interface VoiceStateLike {
  guild_id?: string | null;
  channel_id?: string | null;
  user_id?: string;
}

/** Provider-agnostic voice session registry. */
export class VoiceManager {
  private provider: VoiceProvider | null;
  private readonly sessions = new Map<string, VoiceSession>();
  private readonly voiceStates = new Map<string, Map<string, string | null>>();
  private attached = false;

  constructor(
    readonly client: Client,
    provider: VoiceProvider | null = null,
  ) {
    this.provider = provider;
  }

  /** Start tracking gateway voice states for `getVoiceChannelId`. */
  attach(): this {
    if (this.attached) return this;
    this.attached = true;

    this.client.on(Events.VoiceStateUpdate as never, ((data: VoiceStateLike) => {
      const guildId = data.guild_id;
      const userId = data.user_id;
      if (!guildId || !userId) return;
      let guild = this.voiceStates.get(guildId);
      if (!guild) {
        guild = new Map();
        this.voiceStates.set(guildId, guild);
      }
      guild.set(userId, data.channel_id ?? null);
    }) as never);

    this.client.on(Events.VoiceStatesSync as never, ((data: { guildId: string; voiceStates?: VoiceStateLike[] }) => {
      const guild = new Map<string, string | null>();
      for (const state of data.voiceStates ?? []) {
        if (state.user_id) guild.set(state.user_id, state.channel_id ?? null);
      }
      this.voiceStates.set(data.guildId, guild);
    }) as never);

    return this;
  }

  getVoiceChannelId(guildId: string, userId: string): string | null {
    return this.voiceStates.get(guildId)?.get(userId) ?? null;
  }

  get available(): boolean { return this.provider !== null; }
  use(provider: VoiceProvider | null): this { this.provider = provider; return this; }
  get(channelId: string): VoiceSession | null { return this.sessions.get(channelId) ?? null; }

  async join(channel: Channel): Promise<VoiceSession> {
    const existing = this.sessions.get(channel.id);
    if (existing) return existing;
    if (!this.provider) throw new VoiceUnavailableError();

    const session = await this.provider.join(this.client, channel);
    this.sessions.set(channel.id, session);
    return session;
  }

  async leave(channelOrId: Channel | string): Promise<boolean> {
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
    await Promise.allSettled(sessions.map((s) => s.leave()));
  }
}
