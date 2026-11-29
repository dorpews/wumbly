export const Events = {
  Ready: 'ready',
  MessageCreate: 'messageCreate',
  MessageUpdate: 'messageUpdate',
  MessageDelete: 'messageDelete',
  GuildCreate: 'guildCreate',
  VoiceStateUpdate: 'voiceStateUpdate',
  VoiceServerUpdate: 'voiceServerUpdate',
  VoiceStateAck: 'voiceStateAck',
  VoiceStatesSync: 'voiceStatesSync',
  GuildDelete: 'guildDelete',
} as const;

export type EventName = (typeof Events)[keyof typeof Events] | string;
