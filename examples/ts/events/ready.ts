import { createListener } from '../../../src/index';

export default createListener({
  event: 'ready',
  once: true,
  run: (client) => {
    client.logger.info(`Wumbly is online as ${client.user?.username ?? 'unknown'}`);
  },
});
