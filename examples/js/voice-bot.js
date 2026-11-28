import { Client } from '../../dist/index.js';
import { createLiveKitVoiceProvider } from './voice-provider.js';
import mp3 from './commands/mp3.js';

const client = new Client({
  prefix: ['!'],
  commands: [mp3],
  voice: createLiveKitVoiceProvider(),
});

client.on('error', (error) => {
  client.logger.error('Client error', { error: String(error) });
});

await client.start().catch((error) => {
  console.error(error);
  process.exit(1);
});
