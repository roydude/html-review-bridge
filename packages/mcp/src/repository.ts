import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CommentRecord, CommentStatus, ReviewSession } from '@html-review-bridge/core';

export interface PersistedReviewStore {
  version: number;
  activeSessionId: string | null;
  sessions: ReviewSession[];
  comments: CommentRecord[];
  settings?: Record<string, unknown>;
}

/**
 * Resolves the local userData directory shared with the Electron desktop app.
 * Honors HRB_DATA_DIR for deterministic testing or custom setups.
 */
export function resolveDefaultDataDir(): string {
  if (process.env.HRB_DATA_DIR && process.env.HRB_DATA_DIR.trim()) {
    return path.resolve(process.env.HRB_DATA_DIR.trim());
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library/Application Support/HTML Review Bridge');
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData/Roaming');
    return path.join(appData, 'HTML Review Bridge');
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(xdg, 'HTML Review Bridge');
}

export class LocalReviewRepository {
  private readonly storeFile: string;
  private readonly capturesRoot: string;

  constructor(private readonly dataDir = resolveDefaultDataDir()) {
    this.storeFile = path.join(dataDir, 'review-store.json');
    this.capturesRoot = path.join(dataDir, 'captures');
  }

  getDataDir(): string {
    return this.dataDir;
  }

  readState(): PersistedReviewStore {
    if (!existsSync(this.storeFile)) {
      return { version: 1, activeSessionId: null, sessions: [], comments: [] };
    }
    const raw = readFileSync(this.storeFile, 'utf8');
    return JSON.parse(raw) as PersistedReviewStore;
  }

  private writeState(state: PersistedReviewStore): void {
    const tmp = `${this.storeFile}.mcp.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    renameSync(tmp, this.storeFile);
  }

  listSessions(): Array<{
    id: string;
    title: string;
    fileName: string | null;
    relativePath: string | null;
    targetKind: ReviewSession['targetKind'];
    active: boolean;
    openCount: number;
    sentCount: number;
    reconfirmCount: number;
    resolvedCount: number;
    updatedAt: string;
  }> {
    const state = this.readState();
    return [...state.sessions]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((s) => {
        const list = state.comments.filter((c) => c.sessionId === s.id);
        return {
          id: s.id,
          title: s.title,
          fileName: s.fileName,
          relativePath: s.relativePath,
          targetKind: s.targetKind,
          active: s.id === state.activeSessionId,
          openCount: list.filter((c) => c.status === 'open').length,
          sentCount: list.filter((c) => c.status === 'sent').length,
          reconfirmCount: list.filter((c) => c.status === 'needs_reconfirm').length,
          resolvedCount: list.filter((c) => c.status === 'resolved').length,
          updatedAt: s.updatedAt
        };
      });
  }

  resolveSession(sessionId?: string): { session: ReviewSession; comments: CommentRecord[] } | null {
    const state = this.readState();
    const session = sessionId
      ? state.sessions.find((s) => s.id === sessionId)
      : state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0];
    if (!session) return null;
    const comments = state.comments
      .filter((c) => c.sessionId === session.id)
      .sort((a, b) => a.number - b.number);
    return { session, comments };
  }

  readCapturePngBase64(sessionId: string, contextPngPath: string): string | null {
    const safeName = path.basename(contextPngPath);
    const full = path.join(this.capturesRoot, path.basename(sessionId), safeName);
    if (!existsSync(full)) return null;
    return readFileSync(full).toString('base64');
  }

  updateCommentStatus(commentId: string, status: CommentStatus, agentNote?: string): CommentRecord | null {
    const state = this.readState();
    const target = state.comments.find((c) => c.id === commentId);
    if (!target) return null;
    target.status = status;
    if (agentNote && agentNote.trim()) {
      target.agentNote = agentNote.trim();
    }
    if (status === 'sent') {
      target.sentAt = new Date().toISOString();
    }
    target.updatedAt = new Date().toISOString();
    this.writeState(state);
    return target;
  }
}
