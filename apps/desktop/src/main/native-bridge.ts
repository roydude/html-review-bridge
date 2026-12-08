import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { NativeBridgeMessage } from '@html-review-bridge/core';

export const NATIVE_HOST_NAME = 'com.htmlreviewbridge.host';

export function getBridgeSocketPath(): string {
  if (process.platform === 'win32') {
    return '\\\\.\\pipe\\html-review-bridge-ipc';
  }
  return path.join(os.tmpdir(), `html-review-bridge-${os.userInfo().uid}.sock`);
}

export function encodeNativeMessage(msg: NativeBridgeMessage): Buffer {
  const payload = Buffer.from(JSON.stringify(msg), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(payload.length, 0);
  return Buffer.concat([header, payload]);
}

export function decodeNativeMessages(chunk: Buffer, carry: Buffer): { messages: NativeBridgeMessage[]; rest: Buffer } {
  let buf = Buffer.concat([carry, chunk]);
  const messages: NativeBridgeMessage[] = [];
  while (buf.length >= 4) {
    const len = buf.readUInt32LE(0);
    if (len === 0 || len > 32 * 1024 * 1024) {
      throw new Error(`Invalid native message frame length: ${len}`);
    }
    if (buf.length < 4 + len) break;
    const jsonStr = buf.subarray(4, 4 + len).toString('utf8');
    messages.push(JSON.parse(jsonStr) as NativeBridgeMessage);
    buf = buf.subarray(4 + len);
  }
  return { messages, rest: buf };
}

export interface NativeManifest {
  name: string;
  description: string;
  path: string;
  type: 'stdio';
  allowed_origins: string[];
}

export function generateNativeManifest(hostBinaryPath: string, extensionIds: string[]): NativeManifest {
  return {
    name: NATIVE_HOST_NAME,
    description: 'HTML Review Bridge local Native Messaging host',
    path: hostBinaryPath,
    type: 'stdio',
    allowed_origins: extensionIds.map((id) => `chrome-extension://${id}/`)
  };
}

export function installMacOsNativeManifest(hostBinaryPath: string, extensionIds: string[]): string[] {
  const manifest = generateNativeManifest(hostBinaryPath, extensionIds);
  const dirs = [
    path.join(os.homedir(), 'Library/Application Support/Google/Chrome/NativeMessagingHosts'),
    path.join(os.homedir(), 'Library/Application Support/Microsoft Edge/NativeMessagingHosts')
  ];
  const written: string[] = [];
  for (const dir of dirs) {
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${NATIVE_HOST_NAME}.json`);
    writeFileSync(file, JSON.stringify(manifest, null, 2), 'utf8');
    written.push(file);
  }
  return written;
}

export class NativeBridgeServer {
  private server: net.Server | null = null;
  private clients = new Set<net.Socket>();
  private lastTabFocus: { active: boolean; url: string | null; title: string | null; fileUrlAllowed: boolean } = {
    active: false,
    url: null,
    title: null,
    fileUrlAllowed: false
  };

  constructor(private readonly onMessage: (msg: NativeBridgeMessage) => void) {}

  start(socketPath = getBridgeSocketPath()): void {
    if (this.server) return;
    if (process.platform !== 'win32' && existsSync(socketPath)) {
      rmSync(socketPath, { force: true });
    }

    this.server = net.createServer((socket) => {
      this.clients.add(socket);
      let carry: Buffer = Buffer.alloc(0);

      socket.on('data', (chunk) => {
        try {
          const { messages, rest } = decodeNativeMessages(chunk, carry);
          carry = rest;
          for (const msg of messages) {
            if (msg.type === 'ping') {
              this.sendToSocket(socket, { type: 'pong', version: '1.1.1', desktopReady: true });
            } else if (msg.type === 'tab_focus_state') {
              this.lastTabFocus = {
                active: msg.active,
                url: msg.url,
                title: msg.title,
                fileUrlAllowed: msg.fileUrlAllowed
              };
            }
            this.onMessage(msg);
          }
        } catch {
          socket.destroy();
        }
      });

      socket.on('close', () => {
        this.clients.delete(socket);
      });
    });

    this.server.listen(socketPath, () => {
      if (process.platform !== 'win32') {
        try {
          chmodSync(socketPath, 0o600);
        } catch {
          // Best-effort owner-only permissions
        }
      }
    });
  }

  stop(): void {
    for (const c of this.clients) c.destroy();
    this.clients.clear();
    this.server?.close();
    this.server = null;
  }

  isExtensionDomReady(): boolean {
    if (this.clients.size === 0 || !this.lastTabFocus.active || !this.lastTabFocus.url) return false;
    if (this.lastTabFocus.url.startsWith('file://') && !this.lastTabFocus.fileUrlAllowed) return false;
    return true;
  }

  broadcast(msg: NativeBridgeMessage): boolean {
    if (this.clients.size === 0) return false;
    const frame = encodeNativeMessage(msg);
    for (const socket of this.clients) {
      socket.write(frame);
    }
    return true;
  }

  private sendToSocket(socket: net.Socket, msg: NativeBridgeMessage): void {
    socket.write(encodeNativeMessage(msg));
  }
}
