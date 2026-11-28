import assert from 'node:assert/strict';
import test from 'node:test';
import { Client, createCommand, createMiddleware, tokenize } from 'wumbly';

function fakeMessage(content, overrides = {}) {
  return {
    author: { id: 'user-1', bot: false, ...overrides.author },
    guildId: 'guild-1',
    channelId: 'channel-1',
    content,
    channel: { send: async () => undefined },
    reply: async () => undefined,
    ...overrides,
  };
}

test('tokenize keeps quoted text together', () => {
  assert.deepEqual(tokenize('echo "hello world" again'), [
    'echo',
    'hello world',
    'again',
  ]);
});

test('routes a command and exposes args/rest', async () => {
  const client = new Client({ prefix: '!' });
  const seen = [];
  const replies = [];

  client.register(
    createCommand({
      name: 'echo',
      run: async (ctx) => {
        seen.push([...ctx.args, ctx.rest]);
        await ctx.reply(ctx.rest);
      },
    }),
  );

  await client.handleMessage(
    fakeMessage('!echo "hello world" again', {
      reply: async (content) => replies.push(content),
    }),
  );

  assert.deepEqual(seen, [['hello world', 'again', 'hello world again']]);
  assert.deepEqual(replies, ['hello world again']);
  await client.stop();
});

test('middleware stops a command and can reply', async () => {
  const client = new Client({ prefix: '!' });
  const replies = [];
  let ran = false;

  client.register(
    createCommand({
      name: 'secret',
      middlewares: [
        createMiddleware({
          run: async (ctx) => {
            await ctx.reply('not allowed');
          },
        }),
      ],
      run: () => {
        ran = true;
      },
    }),
  );

  await client.handleMessage(
    fakeMessage('!secret', {
      reply: async (content) => replies.push(content),
    }),
  );

  assert.equal(ran, false);
  assert.deepEqual(replies, ['not allowed']);
  await client.stop();
});

test('middleware runs in order and wraps the command', async () => {
  const client = new Client({
    prefix: '!',
    middlewares: [
      createMiddleware({
        run: async (_ctx, next) => {
          order.push('global:before');
          await next();
          order.push('global:after');
        },
      }),
    ],
  });
  const order = [];

  client.register(
    createCommand({
      name: 'flow',
      middlewares: [
        createMiddleware({
          run: async (_ctx, next) => {
            order.push('command:before');
            await next();
            order.push('command:after');
          },
        }),
      ],
      run: () => {
        order.push('run');
      },
    }),
  );

  await client.handleMessage(fakeMessage('!flow'));

  assert.deepEqual(order, [
    'global:before',
    'command:before',
    'run',
    'command:after',
    'global:after',
  ]);
  await client.stop();
});

test('cooldown blocks the second use', async () => {
  const client = new Client({ prefix: '!' });
  const replies = [];
  let runs = 0;

  client.register(
    createCommand({
      name: 'spam',
      cooldown: { limit: 1, window: 60_000, scope: 'user' },
      run: async (ctx) => {
        runs++;
        await ctx.reply('ok');
      },
    }),
  );

  const message = fakeMessage('!spam', {
    reply: async (content) => replies.push(content),
  });

  await client.handleMessage(message);
  await client.handleMessage(message);

  assert.equal(runs, 1);
  assert.equal(replies.length, 2);
  assert.match(replies[1], /^Wait /);
  await client.stop();
});
