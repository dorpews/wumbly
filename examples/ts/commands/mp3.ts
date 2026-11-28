// @ts-nocheck - example file; optional voice deps may not be installed
import { createCommand } from '../../../src/index';

const TEST_MP3 = 'https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3';

async function resolveVoiceChannelId(ctx: any): Promise<string | null> {
  const fromManager = ctx.client.voice.getVoiceChannelId(ctx.guild.id, ctx.author.id);
  if (fromManager) return fromManager;

  const channels = ctx.guild.channels?.cache?.values?.() ?? [];
  for (const channel of channels) {
    if (!channel?.isVoice?.()) continue;
    const members = channel.members?.values?.() ?? channel.members ?? [];
    for (const member of members as any[]) {
      const id = member?.id ?? member?.user?.id ?? member?.userId;
      if (id === ctx.author.id) return channel.id;
    }
  }

  return null;
}

export default createCommand({
  name: 'mp3',
  description: 'Join your voice channel and play a test MP3.',
  guildOnly: true,
  async run(ctx) {
    if (!ctx.guild) {
      await ctx.reply('This command can only be used in a server.');
      return;
    }

    const channelId = await resolveVoiceChannelId(ctx);
    if (!channelId) {
      await ctx.reply('Join a voice channel first.');
      return;
    }

    const channel =
      ctx.client.channels.get(channelId) ??
      (await (ctx.client.channels as any).fetch?.(channelId).catch(() => null));

    if (!channel?.isVoice?.()) {
      await ctx.reply('Could not find your voice channel.');
      return;
    }

    await ctx.reply(`Joining <#${channel.id}> and playing a test MP3...`);

    try {
      await ctx.client.voice.join(channel as any);
      const session = ctx.client.voice.get(channel.id);
      await session?.play?.(TEST_MP3);
      await ctx.reply('Playing: T-Rex Roar (MDN CC0).');
    } catch (error) {
      ctx.client.logger.error('!mp3 failed', { error: String(error) });
      await ctx.reply(`Failed to play: ${String(error).slice(0, 300)}`);
    }
  },
});
