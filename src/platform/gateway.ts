import { EventEmitter } from 'node:events';
import * as ws from 'ws';

export interface GatewayOptions {
  token: string;
  url?: string;
  intents?: number;
}

export class Gateway extends EventEmitter {
  private ws: ws.WebSocket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private seq: number | null = null;
  private sessionId: string | null = null;
  private token: string;
  private url: string;
  private intents: number;

  constructor(options: GatewayOptions) {
    super();
    this.token = options.token;
    this.url = options.url ?? 'wss://gateway.fluxer.app/?v=1&encoding=json';
    this.intents = options.intents ?? 513;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new ws.WebSocket(this.url);
      this.ws = socket;

      socket.on('open', () => resolve());
      socket.on('error', (err) => {
        this.emit('error', err);
        reject(err);
      });
      socket.on('close', (code, reason) => {
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.emit('close', code, String(reason));
      });
      socket.on('message', (raw) => {
        let payload: any;
        try { payload = JSON.parse(String(raw)); } catch { return; }
        this.handlePayload(payload);
      });
    });
  }

  private handlePayload(payload: any) {
    const { op, d, s, t } = payload;
    if (typeof s === 'number') this.seq = s;

    if (op === 10) { // Hello
      const interval = d?.heartbeat_interval ?? 41250;
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => this.send({ op: 1, d: this.seq }), interval);
      this.identify();
      return;
    }
    if (op === 11) return; // Heartbeat ACK
    if (op === 0) { // Dispatch
      if (t === 'READY') this.sessionId = d?.session_id ?? null;
      this.emit('dispatch', t, d);
      return;
    }
    if (op === 7 || op === 9) { // Reconnect / Invalid session
      try { this.ws?.close(); } catch {}
      return;
    }
    this.emit('packet', payload);
  }

  private identify() {
    this.send({
      op: 2,
      d: {
        token: this.token,
        intents: this.intents,
        properties: { os: process.platform, browser: 'wumbly', device: 'wumbly' },
      },
    });
  }

  send(payload: any) {
    if (this.ws?.readyState === ws.WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  close() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    try { this.ws?.close(); } catch {}
    this.ws = null;
  }
}
