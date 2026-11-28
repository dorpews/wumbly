import { createCommand } from '../../../dist/index.js';

export default createCommand({
  name: 'echo',
  description: 'Repeat the text you send.',
  aliases: ['say'],
  cooldown: { limit: 3, window: 10_000, scope: 'user' },
  run: async (ctx) => {
    if (!ctx.rest) {
      await ctx.reply('Usage: !echo <text>');
      return;
    }
    await ctx.reply(ctx.rest);
  },
});
