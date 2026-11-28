import { createListener } from '../../../dist/index.js';

export default createListener({
  event: 'ready',
  once: true,
  run: (client) => {
    client.logger.info(`Wumbly is online as ${client.user?.username ?? 'unknown'}`);
  },
});
