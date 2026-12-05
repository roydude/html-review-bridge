import net from 'node:net';
import { getBridgeSocketPath } from '../main/native-bridge.js';

/**
 * Chrome/Edge Native Messaging stdio host.
 * Transparently relays length-prefixed JSON frames between browser stdio
 * and the local owner-only IPC socket of HTML Review Bridge desktop app.
 */
const socketPath = getBridgeSocketPath();
const client = net.createConnection(socketPath);

process.stdin.on('data', (chunk) => {
  if (!client.destroyed) {
    client.write(chunk);
  }
});

client.on('data', (chunk) => {
  process.stdout.write(chunk);
});

client.on('error', () => {
  process.exit(0);
});

client.on('close', () => {
  process.exit(0);
});

process.stdin.on('end', () => {
  client.end();
  process.exit(0);
});
