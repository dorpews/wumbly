import { Client } from '../../src/index';

const client = new Client({
  prefix: ['!', 'w!'],
  owners: process.env.OWNER_ID ? [process.env.OWNER_ID] : [],
  commandsDir: './examples/ts/commands',
  listenersDir: './examples/ts/events',
});

client.on('error', (error) => {
  client.logger.error('Client error', { error: String(error) });
});

async function shutdown(): Promise<void> {
  await client.stop();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());

await client.start().catch((error) => {
  console.error(error);
  process.exit(1);
});
