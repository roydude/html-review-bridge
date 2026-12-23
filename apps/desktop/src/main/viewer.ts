import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, screen, session as electronSession, shell, WebContentsView } from 'electron';
import {
  fileUrlToLocalPath,
  type AppLanguage,
  type CommentRecord,
  type CommentStatus,
  type DomViewportGeometry,
  type ElementAnchor,
  type Rect,
  type SectionContext
} from '@html-review-bridge/core';
import { cropSnapshotWithContext } from './crop.js';
import type { ReviewStore, SubmitKeyMode } from './store.js';
import { DocumentWatcher } from './watcher.js';

const TOOLBAR_HEIGHT = 46;
const VIEWER_PARTITION = 'persist:hrb-viewer';

export type ViewerMode = 'comment' | 'browse';
export type OpenHtmlResult = { ok: true } | { ok: false; reason: 'not_html' | 'missing' };

export interface ViewerToolbarState {
  mode: ViewerMode;
  /** Comments not verified yet, and the part of them that has not been sent. */
  activeCount: number;
  openCount: number;
  /** The file changed while a draft was open, so the page has not been reloaded yet. */
  reloadPending: boolean;
  reloadedAt: number | null;
}

/** Everything the page overlay needs. Sent to its isolated world only, never to page scripts. */
export interface ViewerDocumentState {
  mode: ViewerMode;
  language: AppLanguage;
  theme: 'light' | 'dark';
  submitKey: SubmitKeyMode;
  documentHash: string | null;
  comments: CommentRecord[];
}

export interface ViewerCommentDraft {
  targetType: 'element' | 'area';
  body: string;
  sectionContext: SectionContext;
  elementAnchor: ElementAnchor;
  domGeometry: DomViewportGeometry;
  /** Target box in viewport coordinates, used to crop the screenshot. */
  viewportRect: Rect;
}

interface ViewerDeps {
  store: ReviewStore;
  rendererUrl: string;
  toolbarPreload: string;
  documentPreload: string;
  onChanged: () => void;
  onDocumentChanged: (filePath: string) => void;
  showDrawer: (view: 'list' | 'send') => void;
  /** The person turned back to the page, so nothing should cover it. */
  onPageUse: (viewerBounds: Rect) => void;
}

export function isHtmlPath(filePath: string): boolean {
  return /\.html?$/i.test(filePath);
}

/** Picks the HTML file from launch arguments (Windows "Open with", second launches). */
export function findHtmlArgument(argv: string[], cwd = process.cwd()): string | null {
  const arg = argv.slice(1).find((a) => !a.startsWith('-') && isHtmlPath(a));
  return arg ? path.resolve(cwd, arg) : null;
}

/**
 * Review window: an app-owned toolbar above the user's HTML file.
 * The file runs in its own sandboxed view and storage partition because its scripts are untrusted.
 */
export class HtmlViewer {
  private win: BrowserWindow | null = null;
  private doc: WebContentsView | null = null;
  private filePath: string | null = null;
  private sessionId: string | null = null;
  private documentHash: string | null = null;
  private mode: ViewerMode = 'comment';
  private reloadPending = false;
  private reloadedAt: number | null = null;
  private documentReady = false;
  private locateWhenReady: string | null = null;
  private lastInputAt = 0;
  private blurredAt = 0;
  private readonly watcher = new DocumentWatcher();

  constructor(private readonly deps: ViewerDeps) {
    this.registerIpc();
  }

  get isOpen(): boolean {
    return this.win !== null;
  }

  get isFocused(): boolean {
    return this.win?.isFocused() ?? false;
  }

  /** True when focus just moved from this window, e.g. to the floating bar. */
  lostFocusWithin(ms: number): boolean {
    return this.win !== null && Date.now() - this.blurredAt < ms;
  }

  open(filePath: string): OpenHtmlResult {
    return this.show(filePath);
  }

  focus(): void {
    if (!this.win) return;
    if (this.win.isMinimized()) this.win.restore();
    this.win.show();
    app.focus({ steal: true });
    this.doc?.webContents.focus();
  }

  setMode(mode: ViewerMode): void {
    this.mode = mode;
    this.sync();
    this.doc?.webContents.focus();
  }

  toggleMode(): void {
    this.setMode(this.mode === 'comment' ? 'browse' : 'comment');
  }

  reload(): void {
    if (!this.doc || !this.sessionId || !this.filePath) return;
    this.deps.onDocumentChanged(this.filePath);
    const session = this.deps.store.listSessions().find((s) => s.id === this.sessionId);
    this.beginLoad(session?.contentHash ?? null);
    this.doc.webContents.reload();
    this.sync();
  }

  zoom(step: number | null): void {
    const wc = this.doc?.webContents;
    wc?.setZoomLevel(step === null ? 0 : wc.getZoomLevel() + step);
  }

  /** Starts an empty review of the file on screen. */
  startNewSession(): void {
    if (!this.filePath) return;
    const { store } = this.deps;
    const created = store.createScreenSession();
    this.sessionId = store.attachLocalFileToSession(created.id, this.filePath)?.id ?? created.id;
  }

  locate(comment: CommentRecord, filePath: string): OpenHtmlResult {
    const result = this.open(filePath);
    if (!result.ok) return result;
    this.locateWhenReady = comment.id;
    this.flushLocate();
    this.reportPageUse();
    return result;
  }

  /** Pushes the latest comments and settings to both parts of the window. */
  sync(): void {
    if (!this.win) return;
    this.win.webContents.send('hrb:state-updated');
    if (this.documentReady) this.doc?.webContents.send('viewer:state', this.documentState());
  }

  /** macOS drops the Dock icon whenever an overlay window joins all Spaces. */
  restoreDock(): void {
    if (this.win) void app.dock?.show();
  }

  private show(filePath: string, link?: { suffix: string }): OpenHtmlResult {
    if (!isHtmlPath(filePath)) return { ok: false, reason: 'not_html' };
    if (!existsSync(filePath) || !statSync(filePath).isFile()) return { ok: false, reason: 'missing' };

    const session = this.deps.store.createOrGetLocalFileSession(filePath);
    const target = session.canonicalPath ?? filePath;
    this.sessionId = session.id;
    if (this.filePath !== target || link?.suffix) {
      // Following a link keeps the mode, so people can click through several pages.
      if (!link) this.mode = 'comment';
      this.filePath = target;
      this.reloadedAt = null;
      const { win, doc } = this.ensureWindow();
      win.setTitle(path.basename(target));
      win.setRepresentedFilename(target);
      this.beginLoad(session.contentHash);
      void doc.webContents.loadURL(pathToFileURL(target).href + (link?.suffix ?? '')).catch(() => {
        // A newer navigation replaces this one, so the rejected promise needs no handling.
      });
      this.watcher.watch(target, () => this.handleFileChange());
    }
    this.focus();
    this.deps.onChanged();
    return { ok: true };
  }

  private beginLoad(hash: string | null): void {
    this.documentHash = hash;
    this.documentReady = false;
    this.reloadPending = false;
  }

  private documentState(): ViewerDocumentState {
    const { store } = this.deps;
    const { language, theme, submitKey } = store.getSettings();
    return {
      mode: this.mode,
      language,
      theme,
      submitKey,
      documentHash: this.documentHash,
      comments: this.sessionId
        ? store.getComments(this.sessionId).filter((c) =>
            c.elementAnchor && c.status !== 'resolved' && c.status !== 'dismissed')
        : []
    };
  }

  private toolbarState(): ViewerToolbarState {
    const comments = this.sessionId ? this.deps.store.getComments(this.sessionId) : [];
    const active = comments.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    return {
      mode: this.mode,
      activeCount: active.length,
      openCount: active.filter((c) => c.status !== 'sent').length,
      reloadPending: this.reloadPending,
      reloadedAt: this.reloadedAt
    };
  }

  private reportPageUse(): void {
    if (this.win) this.deps.onPageUse(this.win.getBounds());
  }

  private flushLocate(): void {
    if (!this.documentReady || !this.locateWhenReady) return;
    this.doc?.webContents.send('viewer:locate', this.locateWhenReady);
    this.locateWhenReady = null;
  }

  private handleFileChange(): void {
    if (!this.doc || !this.filePath) return;
    this.deps.onDocumentChanged(this.filePath);
    // The page decides, because reloading would discard a comment that is being written.
    if (this.documentReady) this.doc.webContents.send('viewer:file-changed');
    else this.reload();
  }

  private ensureWindow(): { win: BrowserWindow; doc: WebContentsView } {
    if (this.win && this.doc) return { win: this.win, doc: this.doc };
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const win = new BrowserWindow({
      width: Math.min(1320, workArea.width - 80),
      height: Math.min(900, workArea.height - 60),
      minWidth: 420,
      minHeight: 360,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        preload: this.deps.toolbarPreload,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    const doc = new WebContentsView({
      webPreferences: {
        preload: this.deps.documentPreload,
        partition: VIEWER_PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    doc.setBackgroundColor('#ffffff');
    win.contentView.addChildView(doc);
    const layout = () => {
      const { width, height } = win.getContentBounds();
      doc.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width, height: Math.max(0, height - TOOLBAR_HEIGHT) });
    };
    layout();
    win.on('resize', layout);
    win.on('page-title-updated', (event) => event.preventDefault());
    win.on('blur', () => { this.blurredAt = Date.now(); });
    win.on('closed', () => {
      this.watcher.stop();
      doc.webContents.close();
      this.win = null;
      this.doc = null;
      this.filePath = null;
      this.documentReady = false;
      app.dock?.hide();
      this.deps.onChanged();
    });
    this.guardDocument(doc.webContents);
    void win.loadURL(`${this.deps.rendererUrl}#viewer`);
    // The app normally has no Dock icon, but people need one to find a window behind others.
    void app.dock?.show();
    this.win = win;
    this.doc = doc;
    return { win, doc };
  }

  private guardDocument(wc: Electron.WebContents): void {
    const ses = electronSession.fromPartition(VIEWER_PARTITION);
    const allowed = (permission: string) => permission === 'clipboard-sanitized-write';
    ses.setPermissionRequestHandler((_wc, permission, done) => done(allowed(permission)));
    ses.setPermissionCheckHandler((_wc, permission) => allowed(permission));

    wc.on('input-event', (_event, input) => {
      if (input.type === 'mouseUp' || input.type === 'keyDown' || input.type === 'rawKeyDown') {
        this.lastInputAt = Date.now();
      }
      if (input.type === 'mouseDown') this.reportPageUse();
    });
    wc.setWindowOpenHandler(({ url }) => {
      this.followLink(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (event) => {
      if (event.url === wc.getURL()) return;
      event.preventDefault();
      this.followLink(event.url);
    });
    // Reloading after an edit must not stop at a page's own "leave site?" handler.
    wc.on('will-prevent-unload', (event) => event.preventDefault());
  }

  private followLink(url: string): void {
    if (/^(https?|mailto):/i.test(url)) {
      // Pages must not open browser tabs by themselves.
      if (Date.now() - this.lastInputAt < 1000) void shell.openExternal(url);
      return;
    }
    const local = fileUrlToLocalPath(url);
    const { search, hash } = new URL(url);
    if (local) this.show(local, { suffix: search + hash });
  }

  private async captureDocument(): Promise<Electron.NativeImage | null> {
    const wc = this.doc?.webContents;
    if (!wc) return null;
    // An occluded window may never produce a frame, and the comment matters more than its picture.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const image = await Promise.race([wc.capturePage().catch(() => null), timeout]);
    return image && !image.isEmpty() ? image : null;
  }

  private async saveComment(draft: ViewerCommentDraft): Promise<{ ok: boolean }> {
    const { store } = this.deps;
    const sessionId = this.sessionId;
    const documentHash = this.documentHash;
    const body = typeof draft?.body === 'string' ? draft.body.trim() : '';
    if (!sessionId || !body) return { ok: false };

    const thumbnail = await this.captureDocument();
    const { width, height } = draft.domGeometry.viewport;
    const id = `c_${randomUUID()}`;
    let capture: CommentRecord['capture'] = null;
    if (thumbnail) {
      try {
        const crop = cropSnapshotWithContext(
          { displayBounds: { x: 0, y: 0, width, height }, thumbnail },
          [draft.viewportRect]
        );
        if (crop.pngBuffer) {
          capture = {
            contextPngPath: store.saveCapturePng(sessionId, id, crop.pngBuffer),
            width: crop.width,
            height: crop.height
          };
        }
      } catch {
        // The target can be scrolled out of view. Its anchor still identifies it.
      }
    }
    store.addComment(sessionId, {
      id,
      captureSource: 'dom_booster',
      targetType: draft.targetType,
      status: 'open',
      body,
      documentHashAtCreation: documentHash,
      sectionContext: draft.sectionContext,
      elementAnchor: draft.elementAnchor,
      domGeometry: draft.domGeometry,
      capture
    });
    store.setActiveSession(sessionId);
    this.deps.onChanged();
    return { ok: true };
  }

  private registerIpc(): void {
    const { store } = this.deps;
    ipcMain.handle('hrb:viewer-state', () => this.toolbarState());
    ipcMain.handle('hrb:viewer-set-mode', (_evt, mode: ViewerMode) => this.setMode(mode));
    ipcMain.handle('hrb:viewer-reload', () => this.reload());
    ipcMain.handle('hrb:viewer-open-in-browser', () => (this.filePath ? shell.openPath(this.filePath) : ''));
    ipcMain.handle('hrb:viewer-show-drawer', (_evt, view: 'list' | 'send') => {
      if (this.sessionId) store.setActiveSession(this.sessionId);
      this.deps.onChanged();
      this.deps.showDrawer(view);
    });

    // Only the overlay in the document view may use these channels.
    const handle = <A extends unknown[], R>(channel: string, listener: (...args: A) => R) =>
      ipcMain.handle(channel, (event, ...args) =>
        event.sender === this.doc?.webContents && event.senderFrame === event.sender.mainFrame
          ? listener(...(args as A))
          : null
      );
    const isOwn = (id: string) =>
      this.sessionId !== null && store.getComments(this.sessionId).some((c) => c.id === id);

    handle('viewer:ready', () => {
      this.documentReady = true;
      setImmediate(() => this.flushLocate());
      return this.documentState();
    });
    handle('viewer:set-mode', (mode: ViewerMode) => this.setMode(mode));
    handle('viewer:save-comment', (draft: ViewerCommentDraft) => this.saveComment(draft));
    handle('viewer:edit-comment', (id: string, body: string) => {
      if (!isOwn(id) || !body.trim()) return { ok: false };
      store.updateComment(id, { body: body.trim() });
      this.deps.onChanged();
      return { ok: true };
    });
    handle('viewer:close-comment', (id: string, action: 'resolve' | 'delete') => {
      if (!isOwn(id)) return { ok: false };
      if (action === 'delete') store.deleteComment(id);
      else store.updateCommentStatus(id, 'resolved');
      store.cleanupExportedBundles({ ignoreGrace: true });
      this.deps.onChanged();
      return { ok: true };
    });
    handle('viewer:anchor-status', (id: string, status: CommentStatus) => {
      // Sent comments stay in the verify queue wherever their element went.
      const current = this.sessionId && store.getComments(this.sessionId).find((c) => c.id === id)?.status;
      if (current !== 'open' && current !== 'needs_reconfirm') return;
      if (status !== current && (status === 'open' || status === 'needs_reconfirm')) {
        store.updateCommentStatus(id, status);
        this.deps.onChanged();
      }
    });
    handle('viewer:reload', () => {
      this.reload();
      this.reloadedAt = Date.now();
      this.sync();
    });
    handle('viewer:reload-pending', () => {
      this.reloadPending = true;
      this.sync();
    });
  }
}
