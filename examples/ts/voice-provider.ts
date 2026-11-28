// @ts-nocheck - example file; optional voice deps may not be installed
import { spawn } from 'node:child_process';
// @ts-ignore - optional dependency for this example
import {
  AudioFrame,
  AudioSource,
  LocalAudioTrack,
  Room,
  TrackPublishOptions,
  TrackSource,
} from '@livekit/rtc-node';
import { Events, GatewayOpcodes, type VoiceProvider, type VoiceSession } from '../../src/index';

const SAMPLE_RATE = 48000;
const CHANNELS = 2;
const FRAME_SAMPLES = (SAMPLE_RATE / 1000) * 20;

function toInt16Buffer(pcmBuffer: Buffer): Int16Array {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  const out = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) out[i] = pcmBuffer.readInt16LE(i * 2);
  return out;
}

async function waitForDrain(source: AudioSource): Promise<void> {
  while (source.queuedDuration > 200) await source.waitForPlayout();
}

function spawnPcm(url: string) {
  const ffmpeg = spawn(
    'ffmpeg',
    [
      '-hide_banner', '-loglevel', 'error',
      '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5',
      '-i', url,
      '-vn', '-ac', String(CHANNELS), '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let stderr = '';
  ffmpeg.stderr.on('data', (chunk) => (stderr += String(chunk)));
  ffmpeg.on('close', (code) => {
    if (code !== 0 && stderr.trim()) ffmpeg.stdout.emit('error', new Error(stderr.trim().slice(0, 300)));
  });

  return { process: ffmpeg, stdout: ffmpeg.stdout };
}

function waitForVoiceServer(client: any, guildId: string, timeoutMs = 15000): Promise<{ server: any }> {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      reject(new Error('Timed out waiting for VOICE_SERVER_UPDATE'));
    }, timeoutMs);

    const onServer = (data: any) => {
      if (done || data.guild_id !== guildId) return;
      done = true;
      cleanup();
      resolve({ server: data });
    };

    const cleanup = () => {
      clearTimeout(timer);
      client.off(Events.VoiceServerUpdate, onServer);
    };

    client.on(Events.VoiceServerUpdate, onServer);
  });
}

export function createLiveKitVoiceProvider(): VoiceProvider {
  return {
    name: 'livekit-rtc-node',
    async join(client, channel): Promise<VoiceSession> {
      const guildId = channel.guildId;
      if (!guildId) throw new Error('Voice channel is missing guildId');

      const pending = waitForVoiceServer(client, guildId);
      const shardId = (channel.guild as any)?.shardId ?? 0;
      client.sendToGateway(shardId, {
        op: GatewayOpcodes.VoiceStateUpdate,
        d: {
          guild_id: guildId,
          channel_id: channel.id,
          self_mute: false,
          self_deaf: false,
        },
      });

      const { server } = await pending;
      let url = String(server.endpoint ?? '');
      const token = String(server.token ?? '');
      if (!url || !token) throw new Error('Missing voice endpoint/token');
      if (url.startsWith('https://')) url = 'wss://' + url.slice('https://'.length);
      else if (url.startsWith('http://')) url = 'ws://' + url.slice('http://'.length);
      else if (!/^wss?:\/\//.test(url)) url = 'wss://' + url;

      const room = new Room();
      await room.connect(url, token, { autoSubscribe: true, dynacast: false });

      let ffmpeg: ReturnType<typeof spawn> | null = null;
      const session: VoiceSession = {
        provider: 'livekit-rtc-node',
        channel,
        async play(source) {
          if (typeof source !== 'string') throw new TypeError('Only URL/string sources are supported');
          session.stop?.();

          const audioSource = new AudioSource(SAMPLE_RATE, CHANNELS);
          const track = LocalAudioTrack.createAudioTrack('audio', audioSource);
          const options = new TrackPublishOptions();
          options.source = TrackSource.SOURCE_MICROPHONE;
          await room.localParticipant.publishTrack(track, options);

          const { process, stdout } = spawnPcm(source);
          ffmpeg = process;

          let leftover = Buffer.alloc(0);
          const bytesPerFrame = FRAME_SAMPLES * CHANNELS * 2;
          for await (const chunk of stdout) {
            leftover = Buffer.concat([leftover, chunk as Buffer]);
            while (leftover.length >= bytesPerFrame) {
              const frameBuf = leftover.subarray(0, bytesPerFrame);
              leftover = leftover.subarray(bytesPerFrame);
              const frame = new AudioFrame(toInt16Buffer(frameBuf), SAMPLE_RATE, CHANNELS, FRAME_SAMPLES);
              await waitForDrain(audioSource);
              await audioSource.captureFrame(frame);
            }
          }

          while (audioSource.queuedDuration > 0) await audioSource.waitForPlayout();
          try { track.close(); } catch {}
          try { audioSource.close(); } catch {}
          ffmpeg = null;
        },
        stop() {
          if (ffmpeg && !ffmpeg.killed) {
            try { ffmpeg.kill('SIGKILL'); } catch {}
          }
          ffmpeg = null;
        },
        async leave() {
          session.stop?.();
          try {
            client.sendToGateway(shardId, {
              op: GatewayOpcodes.VoiceStateUpdate,
              d: { guild_id: guildId, channel_id: null, self_mute: false, self_deaf: false },
            });
          } catch {}
          try { await room.disconnect(); } catch {}
        },
      };

      return session;
    },
  };
}
