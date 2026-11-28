import { createCommand } from '../../../src/index';

export default createCommand({
  name: 'ping',
  description: 'Check that the bot is awake.',
  run: async (ctx) => {
    await ctx.reply('Pong!');
  },
});
