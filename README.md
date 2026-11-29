# wumbly

A client and framework for Fluxer bots. It adds prefix commands, events, middleware, cooldowns and directory loading on top of the Fluxer client.

The source is TypeScript. The build emits ESM, CJS and declaration files. Bun runs the TS directly; Node uses the build.

Current state: message/prefix commands, events and provider-based voice. Slash/application commands are not included yet.

## Structure

```
src/
  client.ts              Client
  commands/              definitions, context, store, cooldown
  events/                Event, EventStore
  loaders/               directory scanning + dynamic import
  runtime/environment.ts Bun/Node detection
  util/tokenize.ts       argument parser with quotes
  voice/                 provider interface, no native dependencies
test/                    tests with node:test
examples/
  ts/                    TypeScript example
  js/                    JavaScript example
```

## Install

```bash
npm install wumbly
```

To work on this repository:

```bash
npm install
npm run typecheck
npm run build
```

Bun:

```bash
FLUXER_BOT_TOKEN=... bun run examples/ts/basic.ts
```

Node:

```bash
npm run build
FLUXER_BOT_TOKEN=... node examples/js/basic.js
```

## Usage

```ts
import { Client } from 'wumbly';

const client = new Client({
  prefix: ['!', 'w!'],
  owners: ['YOUR_ID'],
  commandsDir: './commands',
  eventsDir: './events',
});

client.on('error', (error) => {
  client.logger.error('Client error', { error: String(error) });
});

await client.start();
```

A command:

```ts
import { createCommand } from 'wumbly';

export default createCommand({
  name: 'ping',
  description: 'Replies with Pong.',
  run: async (ctx) => {
    await ctx.reply('Pong!');
  },
});
```

An event:

```ts
import { createEvent } from 'wumbly';

export default createEvent({
  event: 'ready',
  once: true,
  run: (client) => {
    client.logger.info(`Online as ${client.user?.username}`);
  },
});
```

The loader accepts default exports, named exports and arrays. A single file can export more than one command or event.

## Command context

`ctx` contains:

- `client`, `message`, `command`, `author`
- `args` (tokens) and `rest` (tokens joined by a space)
- `input` (text after the prefix, including the command name)
- `channel`, `guild`, `member`
- `reply(options)` and `send(options)`

The parser respects single quotes, double quotes and backslashes:

```
!echo "text with spaces"    -> args: ['text with spaces']
```

## Middleware and cooldowns

Middleware runs before the command. Call `next()` to continue; skip it to stop. Code after `await next()` runs after the command, so a middleware can also measure or clean up around it.

```ts
import { createCommand, createMiddleware } from 'wumbly';

export default createCommand({
  name: 'ban',
  cooldown: { limit: 2, window: 60_000, scope: 'user' },
  middlewares: [
    createMiddleware({
      name: 'guild-only',
      run: async (ctx, next) => {
        if (!ctx.member) {
          await ctx.reply('This command only works in a server.');
          return;
        }
        await next();
      },
    }),
  ],
  run: async (ctx) => {
    await ctx.reply('ok');
  },
});
```

Global middleware goes in the `middlewares` client option. Global middleware runs first, then the command's own, then the command.

Cooldown scopes: `user`, `guild`, `channel`, `global`.

## Client options

| Option | Default | Purpose |
| --- | --- | --- |
| `client` | `{}` | Options forwarded to the underlying client |
| `prefix` | `'!'` | String, list or function that resolves the prefix |
| `owners` | `[]` | IDs allowed to use `ownerOnly` commands |
| `allowBots` | `false` | Allow commands from other bots |
| `allowDMs` | `true` | Allow commands in DMs |
| `middlewares` | `[]` | Global middleware, in order |
| `commandsDir` | — | Command directory |
| `eventsDir` | — | Event directory |
| `loadDirs` | `[]` | Extra directories scanned for both |
| `extensions` | JS on Node, JS+TS on Bun | Loader extensions |
| `ignore` | `[]` | File/directory names skipped by the loader |
| `cacheBust` | `true` | Add a unique query string to imports |
| `voice` | — | Voice provider |
| `messages` | English | Error, cooldown and DM strings |
| `onCommandError` | log + reply | Command error handler |
| `onEventError` | log | Event error handler |

You can also register manually:

```ts
client.registerCommand(command);
client.registerEvent(event);
client.register(command, event);
```

`client.commands.list()`, `client.commands.get('name')`, `client.reload()` and `client.stop()` are available on the client.

## Permissions

Guild members expose computed permissions. They are recalculated on access, so role changes show up immediately.

```ts
import { PermissionFlags } from 'wumbly';

client.on('messageCreate', async (message) => {
  const member = message.member;
  if (!member) return;

  if (member.has(PermissionFlags.ManageChannels)) {
    // guild-level permission
  }

  const allowed = member.permissionsIn(message.channel).has(PermissionFlags.SendMessages);
  if (!allowed) return message.reply('I cannot send messages here.');
});
```

Guild owners and administrators get every permission, and channel checks apply the @everyone, role and member overwrites in that order.

Overwrites are edited through REST:

```ts
import { OverwriteType, PermissionFlags } from 'wumbly';

await channel.permissionOverwrites.edit(channel.guildId, {
  type: OverwriteType.Role,
  deny: PermissionFlags.SendMessages,
});

await channel.permissionOverwrites.delete(channel.guildId);
```

`edit` replaces the whole allow/deny pair, it is not a partial update. The manager also exposes `cache`, `get`, `has`, `values` and `toArray`.

Guilds are normalized when cached: `guild.ownerId`, `guild.roles` and `guild.members.me` are filled from the gateway payload, and members received with the guild land in `guild.members.cache`. When `GUILD_CREATE` omits `owner_id`, wumbly fetches `GET /guilds/:id` once before emitting `guildCreate`.

## Logging

`PlatformClient` accepts `logLevel` (`debug`, `info`, `warn`, `error`). The default is `info`. `debug` prints gateway and voice payloads.

```ts
const client = new Client({
  client: { logLevel: 'debug' },
});
```

## Voice

Voice is optional and never bundled. Native voice stacks ship platform-specific binaries, which are a problem on Termux/Android, especially on 32-bit builds. Wumbly has no native dependencies.

Voice sits behind an interface:

```ts
import type { VoiceProvider, VoiceSession } from 'wumbly';

const provider: VoiceProvider = {
  name: 'my-provider',
  async join(client, channel): Promise<VoiceSession> {
    // open the transport, store the session_id, etc.
    return {
      provider: 'my-provider',
      channel,
      async leave() {
        // close the transport
      },
    };
  },
};

const client = new Client({ voice: provider });
```

Without a provider, `client.voice.join(channel)` throws `VoiceUnavailableError`.

A provider can use a UDP path or a pure-JS WebRTC transport. The interface accepts either.

## Runtime

- Node 22.13 or newer.
- Bun runs `.ts` files without a build.
- On Node, use the build (`dist/`) or a TS loader.

## Scripts

```bash
npm run build      # ESM + CJS + .d.ts
npm run typecheck  # tsc --noEmit
npm test           # build + node:test
npm run dev        # Bun example
npm run dev:node   # build + Node example
```

MIT license. Not affiliated with Fluxer or any other bot framework.
