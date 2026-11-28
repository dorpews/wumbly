import { createEvent } from '../../../src/index';

export default createEvent({
  event: 'ready',
  once: true,
  run: (client) => {
    client.logger.info(`Wumbly is online as ${client.user?.username ?? 'unknown'}`);
  },
});
