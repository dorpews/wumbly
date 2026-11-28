import { createEvent } from '../../../dist/index.js';

export default createEvent({
  event: 'ready',
  once: true,
  run: (client) => {
    client.logger.info(`Wumbly is online as ${client.user?.username ?? 'unknown'}`);
  },
});
