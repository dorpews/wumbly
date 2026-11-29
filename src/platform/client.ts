import { EventEmitter } from 'node:events';
import { Gateway } from './gateway';
import { RestClient } from './rest';
import { Events } from './events';
import {
  OverwriteType,
  computePermissions,
  normalizeOverwrite,
  resolvePermission,
  type PermissionOverwrite,
  type PermissionResolvable,
} from './permissions';
import type {
  Channel,
  Guild,
  GuildMember,
  Message,
  PermissionOverwriteManager,
  User,
} from './types';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface PlatformClientOptions {
  token?: string;
  apiBase?: string;
  gatewayUrl?: string;
  intents?: number;
  /** Minimum level written to the console. Defaults to `info`. */
  logLevel?: LogLevel;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function makeLogger(level: LogLevel = 'info') {
  const threshold = LOG_LEVELS[level] ?? LOG_LEVELS.info;

  const wrap = (name: LogLevel) => (msg: string, data?: unknown) => {
    if (LOG_LEVELS[name] < threshold) return;
    let line = msg;
    if (data !== undefined) {
      try {
        line = `${msg} ${JSON.stringify(data)}`;
      } catch {
        line = `${msg} [unserializable]`;
      }
    }
    if (name === 'error') console.error(line);
    else if (name === 'warn') console.warn(line);
    else console.log(line);
  };

  return { debug: wrap('debug'), info: wrap('info'), warn: wrap('warn'), error: wrap('error') };
}

function makeMessage(client: PlatformClient, raw: any): Message {
  const author: User = raw.author ?? { id: raw.author_id };
  const channelId = raw.channel_id;
  const cached = client.channels.get(channelId);
  const guildId = raw.guild_id ?? cached?.guildId ?? null;
  const guild = guildId ? client.guilds.get(guildId) ?? null : null;
  const channel =
    cached ?? (client as any).wrapChannel({ id: channelId, guildId, type: 0 }, guild);

  const message: Message = {
    ...raw,
    id: raw.id,
    content: raw.content ?? '',
    author,
    guildId,
    channelId,
    channel,
    guild,
    member: raw.member
      ? guild
        ? (client as any).wrapMember(raw.member, guild)
        : { ...raw.member, user: author }
      : null,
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
  readonly logger: ReturnType<typeof makeLogger>;
  readonly guilds = new Map<string, Guild>() as any;
  readonly channels = new Map<string, Channel>() as any;
  readonly users = new Map<string, User>();
  user: User | null = null;
  ws: any = null;
  options: PlatformClientOptions;
  readyAt: number | null = null;
  private readyResolve: (() => void) | null = null;

  constructor(options: PlatformClientOptions = {}) {
    super();
    this.options = options;
    this.logger = makeLogger(options.logLevel ?? 'info');
    if (options.apiBase) this.rest.baseUrl = options.apiBase;

    (this.channels as any).fetch = async (id: string) => {
      const cached = this.channels.get(id);
      if (cached) return cached;
      const raw = await this.rest.get<any>(`/channels/${id}`);
      const ch = this.wrapChannel(raw);
      this.channels.set(ch.id, ch);
      return ch;
    };
    (this.guilds as any).fetch = async (id: string) => {
      const cached = this.guilds.get(id);
      if (cached) return cached;
      const raw = await this.rest.get<any>(`/guilds/${id}`);
      const g = this.wrapGuild(raw);
      this.guilds.set(g.id, g);
      return g;
    };
  }

  get uptime() { return this.readyAt ? Date.now() - this.readyAt : null; }

  /**
   * Normalize a guild payload. Gateway payloads often omit `owner_id` and
   * deliver members as an array, so both are handled here.
   */
  private wrapGuild(guild: any): Guild {
    if (!guild) return guild;

    const g: any = { ...guild };
    g.shardId = g.shardId ?? 0;
    g.ownerId = g.ownerId ?? g.owner_id ?? null;
    g.roles = Array.isArray(g.roles) ? g.roles : [];
    g.iconURL = (opts?: any) =>
      g.icon ? `https://fluxerusercontent.com/icons/${g.id}/${g.icon}${opts?.extension ? '.' + opts.extension : ''}` : null;

    const rawMembers = g.members;
    const cache = new Map<string, GuildMember>();
    const members: any = { cache, me: null };

    members.get = (id: string) => cache.get(String(id)) ?? null;
    members.fetch = async (id: string) => {
      const cached = cache.get(String(id));
      if (cached) return cached;
      const raw = await this.rest.get(`/guilds/${g.id}/members/${id}`);
      const member = this.wrapMember(raw, g);
      if (member?.id) cache.set(member.id, member);
      return member;
    };
    members.fetchMe = async () => {
      const raw = await this.rest.get(`/guilds/${g.id}/members/@me`);
      const member = this.wrapMember(raw, g);
      if (member?.id) cache.set(member.id, member);
      members.me = member;
      return member;
    };

    if (Array.isArray(rawMembers)) {
      for (const raw of rawMembers) {
        const member = this.wrapMember(raw, g);
        if (member?.id) cache.set(member.id, member);
      }
    }

    const meId = String(this.user?.id ?? '');
    members.me = meId ? cache.get(meId) ?? null : null;
    g.members = members;

    g.channels = g.channels && !Array.isArray(g.channels) ? { ...g.channels } : {};
    g.channels.cache = this.channels;
    g.channels.get = (id: string) => this.channels.get(id);
    g.channels.fetch = (id: string) => (this.channels as any).fetch(id);

    return g as Guild;
  }

  /** Attach permission helpers to a raw member payload. */
  private wrapMember(raw: any, guild: any): GuildMember {
    if (!raw) return raw;

    const member: any = { ...raw };
    member.id = String(member.id ?? member.user?.id ?? '');
    if (!member.user && member.id) member.user = { id: member.id };

    Object.defineProperty(member, 'permissions', {
      enumerable: true,
      configurable: true,
      get: () => computePermissions(guild, member),
    });

    member.permissionsIn = (channel: any) => computePermissions(guild, member, channel);
    member.has = (...flags: PermissionResolvable[]) => member.permissions.has(...flags);

    return member as GuildMember;
  }

  private wrapChannel(ch: any, guild?: any): Channel {
    if (!ch) return ch;

    const c: any = { ...ch };
    c.guildId = c.guildId ?? c.guild_id ?? guild?.id;
    c.guild = guild ?? (c.guildId ? this.guilds.get(c.guildId) ?? null : c.guild ?? null);
    c.isVoice = () => [2, 13].includes(c.type);
    c.isTextBased = () => [0, 1, 5, 10, 11, 12].includes(c.type);
    c.send = (options: any) => this.sendMessage(c.id, options);

    const rawOverwrites = Array.isArray(ch.permission_overwrites) ? ch.permission_overwrites : [];
    const manager = this.createOverwriteManager(c.id, rawOverwrites);
    c.permissionOverwrites = manager;
    Object.defineProperty(c, 'permission_overwrites', {
      enumerable: true,
      configurable: true,
      get: () => manager.toArray(),
    });

    return c as Channel;
  }

  /** Overwrite manager backed by `PUT/DELETE /channels/:id/permissions/:id`. */
  private createOverwriteManager(
    channelId: string,
    raw: any[],
  ): PermissionOverwriteManager {
    const cache = new Map<string, PermissionOverwrite>();

    for (const item of raw) {
      const overwrite = normalizeOverwrite(item);
      if (overwrite.id) cache.set(overwrite.id, overwrite);
    }

    const write = async (
      id: string,
      options: { type?: number; allow?: PermissionResolvable; deny?: PermissionResolvable } = {},
    ): Promise<PermissionOverwrite> => {
      const overwriteId = String(id);
      const existing = cache.get(overwriteId);
      const type = options.type ?? existing?.type ?? OverwriteType.Role;
      const allow = resolvePermission(options.allow ?? 0n);
      const deny = resolvePermission(options.deny ?? 0n);

      await this.rest.put(`/channels/${channelId}/permissions/${overwriteId}`, {
        type,
        allow: allow.toString(),
        deny: deny.toString(),
      });

      const overwrite: PermissionOverwrite = { id: overwriteId, type, allow, deny };
      cache.set(overwriteId, overwrite);
      return overwrite;
    };

    return {
      cache,
      get: (id) => cache.get(String(id)) ?? null,
      has: (id) => cache.has(String(id)),
      values: () => cache.values(),
      toArray: () => [...cache.values()],
      edit: write,
      create: write,
      delete: async (id) => {
        const overwriteId = String(id);
        await this.rest.delete(`/channels/${channelId}/permissions/${overwriteId}`);
        cache.delete(overwriteId);
      },
    };
  }

  async login(token: string, _options?: { signal?: AbortSignal }): Promise<void> {
    this.rest.setToken(token);
    const gw = new Gateway({ token, url: this.options.gatewayUrl, intents: this.options.intents });
    this.ws = gw as any;
    (this.ws as any).ping = -1;
    gw.on('dispatch', (t: string, d: any) => this.handleDispatch(t, d));
    gw.on('error', (e) => this.emit('error', e));
    await gw.connect();
    await new Promise<void>((resolve) => { this.readyResolve = resolve; });
  }

  async destroy(): Promise<void> {
    try { this.ws?.close(); } catch {}
    this.ws = null;
  }

  sendToGateway(_shardId: number, payload: any) {
    this.logger.debug('[gateway send]', payload);
    this.ws?.send(payload);
  }

  private handleDispatch(t: string, d: any) {
    this.emit('raw', { t, d });
    if (t.includes('VOICE')) this.logger.debug('[voice dispatch]', { t, d });
    switch (t) {
      case 'READY': {
        this.user = d?.user ?? null;
        if (this.user) (this.user as any).setPresence = async (_p: any) => {};
        if (this.user) this.users.set(this.user.id, this.user);
        for (const g of d?.guilds ?? []) this.guilds.set(g.id, this.wrapGuild({ ...g, shardId: 0 }));
        this.readyAt = Date.now();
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
        void this.handleGuildCreate(d).catch((error) => {
          this.logger.warn('Could not load guild', { guildId: d?.id, error: String(error) });
        });
        return;
      }
      case 'GUILD_DELETE': {
        this.guilds.delete(d?.id);
        this.emit((Events as any).GuildDelete ?? 'guildDelete', d);
        return;
      }
      case 'CHANNEL_CREATE':
      case 'CHANNEL_UPDATE': {
        const guild = d.guild_id ? this.guilds.get(d.guild_id) ?? null : null;
        const ch: Channel = this.wrapChannel({ ...d, guildId: d.guild_id, guild }, guild);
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

  /**
   * Cache a gateway guild. Gateway payloads can include `roles` but omit
   * `owner_id`, so the REST guild is fetched once and merged before the
   * `guildCreate` event is emitted.
   */
  private async handleGuildCreate(raw: any): Promise<void> {
    if (!raw?.id) return;

    let data = raw;
    if (!raw.owner_id && !raw.ownerId) {
      const fetched = await this.rest.get<any>(`/guilds/${raw.id}`).catch(() => null);
      if (fetched) {
        data = {
          ...raw,
          ...fetched,
          channels: raw.channels ?? fetched.channels,
          members: raw.members ?? fetched.members,
        };
      }
    }

    const guild = this.wrapGuild({ ...data, shardId: 0 });
    this.guilds.set(guild.id, guild);

    for (const ch of data?.channels ?? []) {
      const channel = this.wrapChannel({ ...ch, guildId: guild.id }, guild);
      this.channels.set(channel.id, channel);
    }

    this.emit(Events.GuildCreate, guild);
    this.emit(Events.VoiceStatesSync, {
      guildId: guild.id,
      voiceStates: data?.voice_states ?? [],
    });
  }

  async sendMessage(channelId: string, options: any): Promise<Message> {
    const payload = typeof options === 'string' ? { content: options } : options;
    const raw = await this.rest.post<any>(`/channels/${channelId}/messages`, payload);
    return makeMessage(this, raw);
  }
}
