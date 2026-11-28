import { createCommand } from '../../../dist/index.js';

export default createCommand({
  name: 'help',
  description: 'List the loaded commands.',
  aliases: ['h', 'commands'],
  run: async (ctx) => {
    const lines = ctx.client.commands.list().map((command) => {
      const description = command.description || 'No description.';
      const aliases = command.aliases.length
        ? ` (aliases: ${command.aliases.join(', ')})`
        : '';
      return `\`${command.name}\` — ${description}${aliases}`;
    });

    await ctx.reply(lines.length ? lines.join('\n') : 'No commands loaded.');
  },
});
