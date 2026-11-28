import { Client } from '../../dist/index.js';

const client = new Client({
  prefix: ['!', 'w!'],
  owners: process.env.OWNER_ID ? [process.env.OWNER_ID] : [],
  commandsDir: './examples/js/commands',
  listenersDir: './examples/js/events',
});

client.on('error', (error) => {
  client.logger.error('Client error', { error: String(error) });
});

async function shutdown() {
  await client.stop();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());

await client.start().catch((error) => {
  console.error(error);
  process.exit(1);
});
