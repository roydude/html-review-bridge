import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalReviewRepository } from '../src/repository.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('LocalReviewRepository (local stdio MCP backend)', () => {
  it('lists sessions, reads PNG capture as base64, and resolves comments atomically', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'hrb-mcp-'));
    tempDirs.push(dir);

    const capDir = path.join(dir, 'captures', 'sess_1');
    mkdirSync(capDir, { recursive: true });
    writeFileSync(path.join(capDir, 'c1-context.png'), TINY_PNG);

    writeFileSync(
      path.join(dir, 'review-store.json'),
      JSON.stringify({
        version: 1,
        activeSessionId: 'sess_1',
        sessions: [
          {
            id: 'sess_1',
            title: '2026 보고서.html',
            targetKind: 'local_html',
            canonicalPath: '/Users/secret/repo/2026 보고서.html',
            fileName: '2026 보고서.html',
            projectRootPath: '/Users/secret/repo',
            relativePath: '2026 보고서.html',
            pageUrl: null,
            contentHash: 'abc123',
            linkedAgentSession: null,
            createdAt: '2026-12-05T10:00:00Z',
            updatedAt: '2026-12-05T10:05:00Z'
          }
        ],
        comments: [
          {
            id: 'c1',
            sessionId: 'sess_1',
            number: 1,
            captureSource: 'screen_overlay',
            targetType: 'area',
            status: 'open',
            tag: 'layout',
            body: '노치에 가리지 않게 내려주세요',
            documentHashAtCreation: 'abc123',
            capture: { contextPngPath: 'c1-context.png', width: 100, height: 60 },
            createdAt: '2026-12-05T10:01:00Z',
            updatedAt: '2026-12-05T10:01:00Z'
          }
        ]
      })
    );

    const repo = new LocalReviewRepository(dir);
    const sessions = repo.listSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].openCount).toBe(1);
    expect(sessions[0].active).toBe(true);

    const b64 = repo.readCapturePngBase64('sess_1', 'c1-context.png');
    expect(b64).toBe(TINY_PNG.toString('base64'));

    const verify = repo.updateCommentStatus('c1', 'sent', 'Moved legend below x-axis');
    expect(verify?.status).toBe('sent');
    expect(verify?.agentNote).toBe('Moved legend below x-axis');
    expect(repo.listSessions()[0].sentCount).toBe(1);

    const resolved = repo.updateCommentStatus('c1', 'resolved', 'Verified at 1280px');
    expect(resolved?.status).toBe('resolved');
    expect(resolved?.agentNote).toBe('Verified at 1280px');

    const after = repo.listSessions();
    expect(after[0].openCount).toBe(0);
    expect(after[0].sentCount).toBe(0);
    expect(after[0].resolvedCount).toBe(1);
  });
});
