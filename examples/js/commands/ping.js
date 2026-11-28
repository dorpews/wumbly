import { createCommand } from '../../../dist/index.js';

export default createCommand({
  name: 'ping',
  description: 'Check that the bot is awake.',
  run: async (ctx) => {
    await ctx.reply('Pong!');
  },
});
