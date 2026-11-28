// @ts-nocheck - example file; optional voice deps may not be installed
import { Client } from '../../src/index';
import { createLiveKitVoiceProvider } from './voice-provider';
import mp3 from './commands/mp3';

const client = new Client({
  prefix: ['!'],
  voice: createLiveKitVoiceProvider(),
});

client.register(mp3);

client.on('error', (error) => {
  client.logger.error('Client error', { error: String(error) });
});

await client.start().catch((error) => {
  console.error(error);
  process.exit(1);
});
