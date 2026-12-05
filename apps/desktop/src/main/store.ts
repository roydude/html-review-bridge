import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  deriveRelativePath,
  normalizeLocalPath,
  type CommentRecord,
  type CommentStatus,
  type ReviewSession
} from '@html-review-bridge/core';

export interface PersistedState {
  version: number;
  activeSessionId: string | null;
  sessions: ReviewSession[];
  comments: CommentRecord[];
  settings: {
    shortcut: string;
    theme: 'light' | 'dark';
    ocrEnabled: boolean;
    excludeAbsolutePaths: boolean;
  };
}

const DEFAULT_STATE: PersistedState = {
  version: 1,
  activeSessionId: null,
  sessions: [],
  comments: [],
  settings: {
    shortcut: 'CommandOrControl+Shift+A',
    theme: 'light',
    ocrEnabled: true,
    excludeAbsolutePaths: true
  }
};

export function hashFileSha256(filePath: string): string | null {
  try {
    const buf = readFileSync(filePath);
    return createHash('sha256').update(buf).digest('hex');
  } catch {
    return null;
  }
}

export function inferProjectRoot(filePath: string): string | null {
  let dir = path.dirname(path.resolve(filePath));
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, '.git')) || existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Local userData persistence store with atomic temp-file rename writes
 * and per-session PNG capture directory. Never touches original HTML files.
 */
export class ReviewStore {
  private readonly dbFile: string;
  private readonly capturesRoot: string;
  private state: PersistedState;

  constructor(private readonly dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.dbFile = path.join(dataDir, 'review-store.json');
    this.capturesRoot = path.join(dataDir, 'captures');
    mkdirSync(this.capturesRoot, { recursive: true });
    this.state = this.load();
  }

  private load(): PersistedState {
    if (!existsSync(this.dbFile)) {
      return structuredClone(DEFAULT_STATE);
    }
    try {
      const raw = readFileSync(this.dbFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        settings: {
          ...DEFAULT_STATE.settings,
          ...(parsed.settings ?? {})
        }
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  private flush(): void {
    const tmp = `${this.dbFile}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    renameSync(tmp, this.dbFile);
  }

  getSettings(): PersistedState['settings'] {
    return { ...this.state.settings };
  }

  updateSettings(patch: Partial<PersistedState['settings']>): PersistedState['settings'] {
    this.state.settings = { ...this.state.settings, ...patch };
    this.flush();
    return this.getSettings();
  }

  listSessions(): ReviewSession[] {
    return [...this.state.sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getActiveSession(): ReviewSession | null {
    if (this.state.activeSessionId) {
      const found = this.state.sessions.find((s) => s.id === this.state.activeSessionId);
      if (found) return found;
    }
    return this.state.sessions[0] ?? null;
  }

  setActiveSession(sessionId: string): ReviewSession | null {
    const found = this.state.sessions.find((s) => s.id === sessionId) ?? null;
    if (found) {
      this.state.activeSessionId = found.id;
      this.flush();
    }
    return found;
  }

  createOrGetLocalFileSession(localFilePath: string): ReviewSession {
    const canonicalPath = normalizeLocalPath(path.resolve(localFilePath));
    const existing = this.state.sessions.find((s) => s.canonicalPath === canonicalPath);
    const contentHash = hashFileSha256(canonicalPath);
    const now = new Date().toISOString();

    if (existing) {
      existing.contentHash = contentHash ?? existing.contentHash;
      existing.updatedAt = now;
      this.state.activeSessionId = existing.id;
      this.flush();
      return existing;
    }

    const fileName = path.basename(canonicalPath);
    const projectRootPath = inferProjectRoot(canonicalPath);
    const relativePath = deriveRelativePath(canonicalPath, projectRootPath, fileName);

    const session: ReviewSession = {
      id: `sess_${randomUUID()}`,
      title: fileName,
      targetKind: 'local_html',
      canonicalPath,
      fileName,
      projectRootPath,
      relativePath,
      pageUrl: null,
      contentHash,
      linkedAgentSession: null,
      createdAt: now,
      updatedAt: now
    };

    this.state.sessions.push(session);
    this.state.activeSessionId = session.id;
    this.flush();
    return session;
  }

  createScreenSession(title?: string): ReviewSession {
    const now = new Date().toISOString();
    const session: ReviewSession = {
      id: `sess_${randomUUID()}`,
      title: title || `화면 검토 ${now.slice(0, 16).replace('T', ' ')}`,
      targetKind: 'screen_only',
      canonicalPath: null,
      fileName: null,
      projectRootPath: null,
      relativePath: null,
      pageUrl: null,
      contentHash: null,
      linkedAgentSession: null,
      createdAt: now,
      updatedAt: now
    };
    this.state.sessions.push(session);
    this.state.activeSessionId = session.id;
    this.flush();
    return session;
  }

  attachLocalFileToSession(sessionId: string, localFilePath: string): ReviewSession | null {
    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!session) return null;
    const canonicalPath = normalizeLocalPath(path.resolve(localFilePath));
    const fileName = path.basename(canonicalPath);
    const projectRootPath = inferProjectRoot(canonicalPath);
    session.targetKind = 'local_html';
    session.canonicalPath = canonicalPath;
    session.fileName = fileName;
    session.title = fileName;
    session.projectRootPath = projectRootPath;
    session.relativePath = deriveRelativePath(canonicalPath, projectRootPath, fileName);
    session.contentHash = hashFileSha256(canonicalPath);
    session.updatedAt = new Date().toISOString();
    this.flush();
    return session;
  }

  getComments(sessionId: string): CommentRecord[] {
    return this.state.comments
      .filter((c) => c.sessionId === sessionId)
      .sort((a, b) => a.number - b.number);
  }

  saveCapturePng(sessionId: string, commentId: string, pngBuffer: Buffer): string {
    const dir = path.join(this.capturesRoot, sessionId);
    mkdirSync(dir, { recursive: true });
    const fileName = `${commentId}-context.png`;
    const fullPath = path.join(dir, fileName);
    const tmp = `${fullPath}.tmp`;
    writeFileSync(tmp, pngBuffer);
    renameSync(tmp, fullPath);
    return fileName;
  }

  resolveCapturePath(sessionId: string, relativePngName: string): string {
    return path.join(this.capturesRoot, sessionId, path.basename(relativePngName));
  }

  addComment(
    sessionId: string,
    input: Omit<CommentRecord, 'id' | 'sessionId' | 'number' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): CommentRecord {
    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    const existing = this.getComments(sessionId);
    const nextNum = existing.reduce((m, c) => Math.max(m, c.number), 0) + 1;
    const now = new Date().toISOString();
    const record: CommentRecord = {
      ...input,
      id: input.id ?? `c_${randomUUID()}`,
      sessionId,
      number: nextNum,
      documentHashAtCreation: input.documentHashAtCreation ?? session.contentHash,
      createdAt: now,
      updatedAt: now
    };
    this.state.comments.push(record);
    session.updatedAt = now;
    this.flush();
    return record;
  }

  updateCommentStatus(commentId: string, status: CommentStatus): CommentRecord | null {
    const c = this.state.comments.find((item) => item.id === commentId);
    if (!c) return null;
    c.status = status;
    c.updatedAt = new Date().toISOString();
    this.flush();
    return c;
  }

  deleteComment(commentId: string): boolean {
    const idx = this.state.comments.findIndex((item) => item.id === commentId);
    if (idx === -1) return false;
    const [removed] = this.state.comments.splice(idx, 1);
    if (removed?.capture?.contextPngPath) {
      const p = this.resolveCapturePath(removed.sessionId, removed.capture.contextPngPath);
      if (existsSync(p)) rmSync(p, { force: true });
    }
    this.flush();
    return true;
  }

  handleDocumentModified(canonicalPath: string): { session: ReviewSession; newHash: string } | null {
    const norm = normalizeLocalPath(path.resolve(canonicalPath));
    const session = this.state.sessions.find((s) => s.canonicalPath === norm);
    if (!session) return null;
    const newHash = hashFileSha256(norm);
    if (!newHash || newHash === session.contentHash) return null;

    session.contentHash = newHash;
    session.updatedAt = new Date().toISOString();
    this.flush();
    return { session, newHash };
  }
}
