import type { PermissionOverwrite, PermissionResolvable, Permissions } from './permissions';

export interface User {
  id: string;
  username?: string;
  bot?: boolean;
  global_name?: string | null;
  discriminator?: string;
  [k: string]: unknown;
}

export interface GuildRole {
  id: string;
  name?: string;
  color?: number;
  position?: number;
  permissions?: string | number | bigint;
  [k: string]: unknown;
}

export interface Guild {
  id: string;
  name?: string;
  shardId?: number;
  ownerId?: string | null;
  icon?: string | null;
  iconURL?: (opts?: any) => string | null;
  roles?: GuildRole[];
  channels?: { cache?: Map<string, Channel> | Record<string, Channel>; get?: (id: string) => Channel | undefined; fetch?: (id: string) => Promise<Channel> };
  members?: {
    me?: GuildMember | null;
    cache?: Map<string, GuildMember>;
    get?: (id: string) => GuildMember | undefined;
    fetch?: (id: string) => Promise<GuildMember>;
    fetchMe?: () => Promise<GuildMember>;
  };
  [k: string]: unknown;
}

export interface GuildMember {
  id?: string;
  user?: User;
  roles?: Array<string | { id?: string }>;
  permissions?: Permissions;
  permissionsIn?: (channel: Channel) => Permissions;
  has?: (...flags: PermissionResolvable[]) => boolean;
  voice?: { channelId?: string | null; channel_id?: string | null };
  voiceState?: { channelId?: string | null; channel_id?: string | null };
  [k: string]: unknown;
}

export interface PermissionOverwriteEditOptions {
  /** Defaults to the cached type, then to a role overwrite. */
  type?: number;
  allow?: PermissionResolvable;
  deny?: PermissionResolvable;
}

export interface PermissionOverwriteManager {
  readonly cache: Map<string, PermissionOverwrite>;
  get(id: string): PermissionOverwrite | null;
  has(id: string): boolean;
  values(): IterableIterator<PermissionOverwrite>;
  toArray(): PermissionOverwrite[];
  edit(id: string, options: PermissionOverwriteEditOptions): Promise<PermissionOverwrite>;
  create(id: string, options: PermissionOverwriteEditOptions): Promise<PermissionOverwrite>;
  delete(id: string): Promise<void>;
}

export interface Channel {
  id: string;
  guildId?: string;
  guild?: Guild | null;
  type?: number;
  send?: (options: any) => Promise<Message>;
  isVoice?: () => boolean;
  isTextBased?: () => boolean;
  permissionOverwrites?: PermissionOverwriteManager;
  members?: Map<string, GuildMember> | GuildMember[] | { values?: () => Iterable<GuildMember> };
  [k: string]: unknown;
}

export interface Message {
  id?: string;
  content: string;
  author: User;
  guildId?: string | null;
  channelId?: string;
  channel?: Channel | null;
  guild?: Guild | null;
  member?: GuildMember | null;
  reply: (options: any, replyOptions?: any) => Promise<Message>;
  [k: string]: unknown;
}

export type MessageCreate = [Message];
export interface ClientEventMap {
  ready: [];
  messageCreate: [Message];
  messageUpdate: [Message, Message];
  messageDelete: [Message];
  guildCreate: [Guild];
  guildDelete: [any];
  voiceStateUpdate: [any];
  voiceServerUpdate: [any];
  voiceStateAck: [any];
  voiceStatesSync: [any];
  error: [unknown];
  raw: [any];
  [k: string]: any[];
}

export type ClientEventName = keyof ClientEventMap;
export type ClientEvents = ClientEventMap;
