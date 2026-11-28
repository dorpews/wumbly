export interface User {
  id: string;
  username?: string;
  bot?: boolean;
  global_name?: string | null;
  discriminator?: string;
  [k: string]: unknown;
}

export interface Guild {
  id: string;
  name?: string;
  shardId?: number;
  channels?: { cache?: Map<string, Channel> | Record<string, Channel>; get?: (id: string) => Channel | undefined };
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
  voice?: { channelId?: string | null; channel_id?: string | null };
  voiceState?: { channelId?: string | null; channel_id?: string | null };
  [k: string]: unknown;
}

export interface Channel {
  id: string;
  guildId?: string;
  guild?: Guild | null;
  type?: number;
  send?: (options: any) => Promise<Message>;
  isVoice?: () => boolean;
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
