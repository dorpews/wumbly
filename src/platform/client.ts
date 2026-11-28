import { EventEmitter } from 'node:events';
import { Gateway } from './gateway';
import { RestClient } from './rest';
import { Events } from './events';
import type { Channel, Guild, GuildMember, Message, User } from './types';

export interface PlatformClientOptions {
  token?: string;
  apiBase?: string;
  gatewayUrl?: string;
  intents?: number;
  logLevel?: string;
}

function makeLogger() {
  const wrap = (level: string) => (msg: string, data?: unknown) => {
    const line = data === undefined ? msg : `${msg} ${JSON.stringify(data)}`;
    console[level === 'error' ? 'error' : 'log'](line);
  };
  return { info: wrap('info'), warn: wrap('warn'), error: wrap('error'), debug: wrap('debug') };
}

function makeMessage(client: PlatformClient, raw: any): Message {
  const author: User = raw.author ?? { id: raw.author_id };
  const channelId = raw.channel_id;
  const guildId = raw.guild_id ?? null;
  const message: Message = {
    ...raw,
    id: raw.id,
    content: raw.content ?? '',
    author,
    guildId,
    channelId,
    channel: client.channels.get(channelId) ?? {
      id: channelId,
      guildId,
      guild: guildId ? client.guilds.get(guildId) ?? null : null,
      send: (options: any) => client.sendMessage(channelId, options),
      isVoice: () => false,
    },
    guild: guildId ? client.guilds.get(guildId) ?? null : null,
    member: raw.member ? { ...raw.member, user: author } : null,
    reply: async (options: any) => {
      const payload = typeof options === 'string' ? { content: options } : { ...options };
      payload.message_reference = { message_id: raw.id, channel_id: channelId, ...(guildId ? { guild_id: guildId } : {}) };
      return client.sendMessage(channelId, payload);
    },
  };
  return message;
}

export class PlatformClient extends EventEmitter {
  readonly rest = new RestClient();
  readonly logger = makeLogger();
  readonly guilds = new Map<string, Guild>();
  readonly channels = new Map<string, Channel>();
  readonly users = new Map<string, User>();
  user: User | null = null;
  ws: Gateway | null = null;
  options: PlatformClientOptions;
  private readyResolve: (() => void) | null = null;

  constructor(options: PlatformClientOptions = {}) {
    super();
    this.options = options;
    if (options.apiBase) this.rest.baseUrl = options.apiBase;
  }

  async login(token: string, _options?: { signal?: AbortSignal }): Promise<void> {
    this.rest.setToken(token);
    this.ws = new Gateway({ token, url: this.options.gatewayUrl, intents: this.options.intents });
    this.ws.on('dispatch', (t: string, d: any) => this.handleDispatch(t, d));
    this.ws.on('error', (e) => this.emit('error', e));
    await this.ws.connect();
    await new Promise<void>((resolve) => { this.readyResolve = resolve; });
  }

  async destroy(): Promise<void> {
    try { this.ws?.close(); } catch {}
    this.ws = null;
  }

  sendToGateway(_shardId: number, payload: any) {
    this.logger.debug?.('[gateway send]', payload);
    console.log('[gateway send]', JSON.stringify(payload));
    this.ws?.send(payload);
  }

  private handleDispatch(t: string, d: any) {
    this.emit('raw', { t, d });
    if (t.includes('VOICE')) console.log('[voice dispatch]', t, JSON.stringify(d));
    switch (t) {
      case 'READY': {
        this.user = d?.user ?? null;
        if (this.user) this.users.set(this.user.id, this.user);
        for (const g of d?.guilds ?? []) this.guilds.set(g.id, { ...g, shardId: 0 });
        this.emit(Events.Ready);
        this.readyResolve?.();
        this.readyResolve = null;
        return;
      }
      case 'MESSAGE_CREATE': {
        const msg = makeMessage(this, d);
        this.emit(Events.MessageCreate, msg);
        return;
      }
      case 'MESSAGE_UPDATE': {
        const msg = makeMessage(this, d);
        this.emit(Events.MessageUpdate, msg, msg);
        return;
      }
      case 'MESSAGE_DELETE': {
        this.emit(Events.MessageDelete, d);
        return;
      }
      case 'GUILD_CREATE': {
        const guild: Guild = { ...d, shardId: 0 };
        this.guilds.set(guild.id, guild);
        for (const ch of d?.channels ?? []) this.channels.set(ch.id, { ...ch, guildId: guild.id, guild, isVoice: () => [2, 13].includes(ch.type) });
        this.emit(Events.GuildCreate, guild);
        this.emit(Events.VoiceStatesSync, { guildId: guild.id, voiceStates: d?.voice_states ?? [] });
        return;
      }
      case 'CHANNEL_CREATE':
      case 'CHANNEL_UPDATE': {
        const ch: Channel = { ...d, guild: d.guild_id ? this.guilds.get(d.guild_id) ?? null : null, isVoice: () => [2, 13].includes(d.type) };
        this.channels.set(ch.id, ch);
        return;
      }
      case 'VOICE_STATE_UPDATE':
        this.emit(Events.VoiceStateUpdate, d);
        return;
      case 'VOICE_SERVER_UPDATE':
        this.emit(Events.VoiceServerUpdate, d);
        return;
      case 'VOICE_STATE_ACK':
        this.emit(Events.VoiceStateAck, d);
        return;
      default:
        this.emit(t.toLowerCase().replace(/_([a-z])/g, (_: any, c: string) => c.toUpperCase()), d);
    }
  }

  async sendMessage(channelId: string, options: any): Promise<Message> {
    const payload = typeof options === 'string' ? { content: options } : options;
    const raw = await this.rest.post<any>(`/channels/${channelId}/messages`, payload);
    return makeMessage(this, raw);
  }
}
