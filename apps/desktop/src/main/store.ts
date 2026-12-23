import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  deriveRelativePath,
  normalizeLocalPath,
  type AppLanguage,
  type CaptureAsset,
  type CommentRecord,
  type CommentStatus,
  type ScreenOverlayContext,
  type ReviewSession
} from '@html-review-bridge/core';

export interface ExportedBundleRecord {
  id: string;
  dirPath: string;
  rootDir: string;
  sessionId: string;
  commentIds: string[];
  createdAt: string;
  deleteAfterMs: number | null;
}

export type HubMode = 'floating' | 'docked-right';
export type SubmitKeyMode = 'enter' | 'mod_enter';

export interface DesktopSettings {
  shortcut: string;
  theme: 'light' | 'dark';
  language: AppLanguage;
  hubMode: HubMode;
  submitKey: SubmitKeyMode;
  lastOrcaSessionId?: string | null;
  lastSeenBuildFingerprint?: string | null;
  launchAtLogin: boolean;
  /** Build that last registered the login item; see reconcileLaunchAtLogin. */
  launchAtLoginBuild?: string | null;
  ocrEnabled: boolean;
  exportRootDir: string;
  autoCleanupExports: boolean;
}

export interface PersistedState {
  version: number;
  activeSessionId: string | null;
  sessions: ReviewSession[];
  comments: CommentRecord[];
  exportedBundles: ExportedBundleRecord[];
  settings: DesktopSettings;
}

function createDefaultState(dataDir: string): PersistedState {
  return {
    version: 1,
    activeSessionId: null,
    sessions: [],
    comments: [],
    exportedBundles: [],
    settings: {
      shortcut: 'CommandOrControl+Shift+A',
      theme: 'light',
      language: 'en',
      hubMode: 'floating',
      submitKey: 'enter',
      lastOrcaSessionId: null,
      lastSeenBuildFingerprint: null,
      launchAtLogin: true,
      launchAtLoginBuild: null,
      ocrEnabled: true,
      exportRootDir: path.join(dataDir, 'exports'),
      autoCleanupExports: true
    }
  };
}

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

function isSafeManagedExportDir(dirPath: string, rootDir: string): boolean {
  const resolvedDir = path.resolve(dirPath);
  const resolvedRoot = path.resolve(rootDir);
  if (path.dirname(resolvedDir) !== resolvedRoot) return false;
  const base = path.basename(resolvedDir);
  return base.startsWith('review-bundle-') || base.startsWith('review-item-');
}

/**
 * Local userData persistence store with atomic temp-file rename writes
 * and per-session PNG capture directory. Never touches original HTML files.
 */
export class ReviewStore {
  private readonly dbFile: string;
  private readonly capturesRoot: string;
  private state: PersistedState;
  private lastFlushAt = 0;

  constructor(private readonly dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.dbFile = path.join(dataDir, 'review-store.json');
    this.capturesRoot = path.join(dataDir, 'captures');
    mkdirSync(this.capturesRoot, { recursive: true });
    this.state = this.load();
  }

  getDbFilePath(): string {
    return this.dbFile;
  }

  getLastFlushAt(): number {
    return this.lastFlushAt;
  }

  private load(): PersistedState {
    const defaults = createDefaultState(this.dataDir);
    if (!existsSync(this.dbFile)) {
      return defaults;
    }
    try {
      const raw = readFileSync(this.dbFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        ...defaults,
        ...parsed,
        exportedBundles: Array.isArray(parsed.exportedBundles) ? parsed.exportedBundles : [],
        settings: {
          ...defaults.settings,
          ...(parsed.settings ?? {})
        }
      };
    } catch {
      return defaults;
    }
  }

  reloadFromDisk(): boolean {
    if (!existsSync(this.dbFile)) return false;
    this.state = this.load();
    return true;
  }

  private flush(): void {
    const tmp = `${this.dbFile}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    renameSync(tmp, this.dbFile);
    this.lastFlushAt = Date.now();
  }

  getSettings(): DesktopSettings {
    return { ...this.state.settings };
  }

  updateSettings(patch: Partial<DesktopSettings>): DesktopSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    if (this.state.settings.exportRootDir) {
      mkdirSync(this.state.settings.exportRootDir, { recursive: true });
    }
    this.flush();
    return this.getSettings();
  }

  getExportRootDir(): string {
    const root = this.state.settings.exportRootDir || path.join(this.dataDir, 'exports');
    mkdirSync(root, { recursive: true });
    return root;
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

  /** Several reviews can share one file. Continue the active one, or else the latest. */
  private findLocalFileSession(canonicalPath: string): ReviewSession | undefined {
    const active = this.getActiveSession();
    if (active?.canonicalPath === canonicalPath) return active;
    return this.listSessions().find((s) => s.canonicalPath === canonicalPath);
  }

  createOrGetLocalFileSession(localFilePath: string): ReviewSession {
    const canonicalPath = normalizeLocalPath(path.resolve(localFilePath));
    const existing = this.findLocalFileSession(canonicalPath);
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
    const defaultPrefix = this.state.settings.language === 'ko' ? '화면 검토' : 'Screen Review';
    const session: ReviewSession = {
      id: `sess_${randomUUID()}`,
      title: title || `${defaultPrefix} ${now.slice(0, 16).replace('T', ' ')}`,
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

  saveAttachmentPng(sessionId: string, commentId: string, index: number, pngBuffer: Buffer): string {
    const dir = path.join(this.capturesRoot, sessionId);
    mkdirSync(dir, { recursive: true });
    const fileName = `${commentId}-ref-${index}-${Date.now()}.png`;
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

  updateComment(
    commentId: string,
    patch: {
      body?: string;
      capture?: CaptureAsset | null;
      attachments?: CaptureAsset[] | null;
      agentNote?: string | null;
    }
  ): CommentRecord | null {
    const c = this.state.comments.find((item) => item.id === commentId);
    if (!c) return null;
    if (patch.body !== undefined) c.body = patch.body;
    if (patch.capture !== undefined) c.capture = patch.capture;
    if (patch.attachments !== undefined) c.attachments = patch.attachments;
    if (patch.agentNote !== undefined) c.agentNote = patch.agentNote;
    c.updatedAt = new Date().toISOString();
    this.flush();
    return c;
  }

  updateCommentOcr(
    commentId: string, pngName: string, ocr: NonNullable<ScreenOverlayContext['ocr']>
  ): CommentRecord | null {
    // MCP may have edited the file while recognition was running, before our watcher fired.
    if (!this.reloadFromDisk()) return null;
    const comment = this.state.comments.find((item) => item.id === commentId);
    if (!comment?.screenContext || comment.capture?.contextPngPath !== pngName) return null;
    comment.screenContext.ocr = ocr;
    comment.updatedAt = new Date().toISOString();
    this.flush();
    return comment;
  }

  updateCommentStatus(commentId: string, status: CommentStatus): CommentRecord | null {
    const c = this.state.comments.find((item) => item.id === commentId);
    if (!c) return null;
    c.status = status;
    if (status === 'sent') {
      c.sentAt = new Date().toISOString();
    }
    c.updatedAt = new Date().toISOString();
    this.flush();
    return c;
  }

  markCommentsSent(commentIds: string[]): number {
    const targetSet = new Set(commentIds);
    const now = new Date().toISOString();
    let count = 0;
    for (const c of this.state.comments) {
      if (targetSet.has(c.id) && (c.status === 'open' || c.status === 'needs_reconfirm')) {
        c.status = 'sent';
        c.sentAt = now;
        c.updatedAt = now;
        count += 1;
      }
    }
    if (count > 0) this.flush();
    return count;
  }

  resolveComments(commentIds: string[]): number {
    const targetSet = new Set(commentIds);
    const now = new Date().toISOString();
    let count = 0;
    for (const c of this.state.comments) {
      if (targetSet.has(c.id) && c.status !== 'resolved' && c.status !== 'dismissed') {
        c.status = 'resolved';
        c.updatedAt = now;
        count += 1;
      }
    }
    if (count > 0) this.flush();
    return count;
  }

  resolveAllOpenInSession(sessionId: string): number {
    const ids = this.state.comments
      .filter((c) => c.sessionId === sessionId && (c.status === 'open' || c.status === 'sent' || c.status === 'needs_reconfirm'))
      .map((c) => c.id);
    return this.resolveComments(ids);
  }

  deleteComment(commentId: string): boolean {
    const idx = this.state.comments.findIndex((item) => item.id === commentId);
    if (idx === -1) return false;
    const [removed] = this.state.comments.splice(idx, 1);
    if (removed?.capture?.contextPngPath) {
      const p = this.resolveCapturePath(removed.sessionId, removed.capture.contextPngPath);
      if (existsSync(p)) rmSync(p, { force: true });
    }
    if (removed?.attachments) {
      for (const att of removed.attachments) {
        const p = this.resolveCapturePath(removed.sessionId, att.contextPngPath);
        if (existsSync(p)) rmSync(p, { force: true });
      }
    }
    this.flush();
    return true;
  }

  recordExportedBundle(params: {
    dirPath: string;
    rootDir: string;
    sessionId: string;
    commentIds: string[];
    graceMs?: number;
  }): ExportedBundleRecord {
    const now = Date.now();
    const record: ExportedBundleRecord = {
      id: `exp_${randomUUID()}`,
      dirPath: path.resolve(params.dirPath),
      rootDir: path.resolve(params.rootDir),
      sessionId: params.sessionId,
      commentIds: [...params.commentIds],
      createdAt: new Date(now).toISOString(),
      deleteAfterMs: params.graceMs ? now + params.graceMs : null
    };
    this.state.exportedBundles.push(record);
    this.flush();
    return record;
  }

  listExportedBundles(): ExportedBundleRecord[] {
    return this.state.exportedBundles.filter((b) => existsSync(b.dirPath));
  }

  /**
   * Safely cleans up timestamped bundle folders created by this app once all referenced
   * comments are resolved/dismissed (or when force=true for manual cleanup).
   * Strictly verifies the folder is a managed review-bundle-* / review-item-* folder
   * directly inside its recorded rootDir.
   */
  cleanupExportedBundles(options: { force?: boolean; ignoreGrace?: boolean; nowMs?: number } = {}): string[] {
    const force = options.force ?? false;
    const ignoreGrace = options.ignoreGrace ?? false;
    const nowMs = options.nowMs ?? Date.now();

    if (!force && !this.state.settings.autoCleanupExports) {
      return [];
    }

    const removedDirs: string[] = [];
    const remaining: ExportedBundleRecord[] = [];

    for (const bundle of this.state.exportedBundles) {
      if (!existsSync(bundle.dirPath)) {
        continue;
      }

      const allCompleted =
        bundle.commentIds.length > 0 &&
        bundle.commentIds.every((cid) => {
          const found = this.state.comments.find((c) => c.id === cid);
          return !found || found.status === 'resolved' || found.status === 'dismissed';
        });

      const graceElapsed = ignoreGrace || !bundle.deleteAfterMs || nowMs >= bundle.deleteAfterMs;
      const shouldDelete = force || (allCompleted && graceElapsed);

      if (shouldDelete && isSafeManagedExportDir(bundle.dirPath, bundle.rootDir)) {
        rmSync(bundle.dirPath, { recursive: true, force: true });
        removedDirs.push(bundle.dirPath);
      } else {
        remaining.push(bundle);
      }
    }

    if (removedDirs.length > 0 || remaining.length !== this.state.exportedBundles.length) {
      this.state.exportedBundles = remaining;
      this.flush();
    }
    return removedDirs;
  }

  handleDocumentModified(canonicalPath: string): { session: ReviewSession; newHash: string } | null {
    const norm = normalizeLocalPath(path.resolve(canonicalPath));
    const newHash = hashFileSha256(norm);
    if (!newHash) return null;
    const outdated = this.state.sessions.filter((s) => s.canonicalPath === norm && s.contentHash !== newHash);
    if (outdated.length === 0) return null;

    const session = this.findLocalFileSession(norm) ?? outdated[0];
    for (const item of outdated) item.contentHash = newHash;
    session.updatedAt = new Date().toISOString();
    this.flush();
    return { session, newHash };
  }
}
