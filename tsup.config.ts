import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    client: 'src/client.ts',
    commands: 'src/commands/index.ts',
    events: 'src/events/index.ts',
    voice: 'src/voice/index.ts',
    loader: 'src/loaders/index.ts',
    permissions: 'src/platform/permissions.ts',
  },
  format: ['esm', 'cjs'],
  target: 'node20',
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  external: ['@fluxerjs/core'],
});
