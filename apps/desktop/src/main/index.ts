import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray
} from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildExportBundle,
  fileUrlToLocalPath,
  generateSingleCommentMarkdown,
  type CommentStatus,
  type CommentTag,
  type ExportOptions,
  type Rect
} from '@html-review-bridge/core';
import {
  buildMcpConfigSnippet,
  listOrcaAgents,
  sendBundleToClaudeCode,
  sendBundleToOrca
} from './agent-bridge.js';
import { exportBundleToFolder, exportBundleToZip } from './exporter.js';
import { NativeBridgeServer } from './native-bridge.js';
import { runLocalOcr } from './ocr.js';
import {
  captureActiveDisplaySnapshot,
  createOverlayWindow,
  cropSnapshotWithContext,
  getPreloadPath,
  getScreenPermissionStatus,
  type ActiveSnapshot
} from './overlay.js';
import { ReviewStore } from './store.js';
import { DocumentWatcher } from './watcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDERER_URL = pathToFileURL(path.join(__dirname, '../renderer/index.html')).href;
const PRELOAD_PATH = getPreloadPath(__dirname);

let tray: Tray | null = null;
let hubWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let onboardWindow: BrowserWindow | null = null;
let currentSnapshot: ActiveSnapshot | null = null;
let shortcutRegistered = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let store: ReviewStore;
const watcher = new DocumentWatcher();

const nativeBridge = new NativeBridgeServer((msg) => {
  if (msg.type === 'comment_created') {
    const localPath = msg.sessionHint.url ? fileUrlToLocalPath(msg.sessionHint.url) : null;
    const session = localPath
      ? store.createOrGetLocalFileSession(localPath)
      : (store.getActiveSession() ?? store.createScreenSession(msg.sessionHint.title ?? undefined));

    let capture = msg.comment.capture;
    if (msg.captureDataUrl) {
      const img = nativeImage.createFromDataURL(msg.captureDataUrl);
      const pngName = store.saveCapturePng(session.id, msg.comment.id, img.toPNG());
      const sz = img.getSize();
      capture = { contextPngPath: pngName, width: sz.width, height: sz.height };
    }

    store.addComment(session.id, {
      id: msg.comment.id,
      captureSource: 'dom_booster',
      targetType: msg.comment.targetType,
      status: msg.comment.status,
      tag: msg.comment.tag,
      body: msg.comment.body,
      documentHashAtCreation: session.contentHash,
      sectionContext: msg.comment.sectionContext,
      elementAnchor: msg.comment.elementAnchor,
      domGeometry: msg.comment.domGeometry,
      capture
    });

    if (session.canonicalPath) {
      watchSessionFile(session.canonicalPath);
    }
    showOrUpdateHub();
  }
});

function watchSessionFile(canonicalPath: string): void {
  watcher.watch(canonicalPath, (changedPath) => {
    const res = store.handleDocumentModified(changedPath);
    if (!res) return;
    nativeBridge.broadcast({
      type: 'document_changed',
      canonicalPath: changedPath,
      contentHash: res.newHash
    });
    hubWindow?.webContents.send('hrb:state-updated');
  });
}

function createTrayIcon(): Electron.NativeImage {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
    <circle cx="9" cy="9" r="7.2" fill="none" stroke="black" stroke-width="1.5"/>
    <path d="M6.4 6.5 L4.2 9 L6.4 11.5 M11.6 6.5 L13.8 9 L11.6 11.5" fill="none" stroke="black" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="9" cy="9" r="1.8" fill="black"/>
  </svg>`;
  const img = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  img.setTemplateImage(true);
  return img;
}

function resizeHubWindow(expanded: boolean): void {
  if (!hubWindow || hubWindow.isDestroyed()) return;
  const display = screen.getPrimaryDisplay();
  const width = expanded ? 440 : 390;
  const height = expanded ? 660 : 76;
  const x = display.workArea.x + display.workArea.width - width - 18;
  const y = display.workArea.y + display.workArea.height - height - 18;
  hubWindow.setBounds({ x, y, width, height }, false);
}

function showOrUpdateHub(expanded = true): void {
  if (hubWindow && !hubWindow.isDestroyed()) {
    hubWindow.webContents.send('hrb:state-updated');
    hubWindow.showInactive();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const width = expanded ? 440 : 390;
  const height = expanded ? 660 : 76;
  hubWindow = new BrowserWindow({
    x: display.workArea.x + display.workArea.width - width - 18,
    y: display.workArea.y + display.workArea.height - height - 18,
    width,
    height,
    transparent: true,
    frame: false,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });

  hubWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  void hubWindow.loadURL(`${RENDERER_URL}#hub`);
  hubWindow.on('closed', () => {
    hubWindow = null;
  });
}

function openOnboardingWindow(): void {
  if (onboardWindow && !onboardWindow.isDestroyed()) {
    onboardWindow.focus();
    return;
  }
  onboardWindow = new BrowserWindow({
    width: 660,
    height: 540,
    title: 'HTML Review Bridge',
    resizable: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });
  void onboardWindow.loadURL(`${RENDERER_URL}#onboarding`);
  onboardWindow.on('closed', () => {
    onboardWindow = null;
  });
}

async function triggerAnnotationMode(): Promise<void> {
  // Single shortcut auto-dispatch:
  // If optional Chrome/Edge DOM Booster extension has an active connected tab, upgrade to DOM Boost Mode.
  if (nativeBridge.isExtensionDomReady()) {
    const sent = nativeBridge.broadcast({ type: 'command_toggle_annotate', mode: 'auto' });
    if (sent) return;
  }

  // Otherwise launch Ambient Screen Overlay Mode immediately (zero extension required)
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
    overlayWindow = null;
    return;
  }

  const snapshot = await captureActiveDisplaySnapshot();
  currentSnapshot = snapshot;

  overlayWindow = createOverlayWindow(PRELOAD_PATH, RENDERER_URL, snapshot.displayBounds);
  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
}

function registerConfiguredShortcut(accelerator: string): boolean {
  globalShortcut.unregisterAll();
  try {
    shortcutRegistered = globalShortcut.register(accelerator, () => {
      void triggerAnnotationMode();
    });
  } catch {
    shortcutRegistered = false;
  }
  return shortcutRegistered;
}

function setupTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('HTML Review Bridge');
  const formatMenuShortcut = (acc: string) =>
    acc
      .split('+')
      .map((p) => {
        const l = p.trim().toLowerCase();
        if (l === 'commandorcontrol' || l === 'cmdorctrl') return process.platform === 'darwin' ? '⌘ Command' : 'Ctrl';
        if (l === 'command' || l === 'cmd') return '⌘ Command';
        if (l === 'shift') return process.platform === 'darwin' ? '⇧ Shift' : 'Shift';
        if (l === 'alt' || l === 'option') return process.platform === 'darwin' ? '⌥ Option' : 'Alt';
        return p.trim();
      })
      .join(' + ');

  const rebuildMenu = () => {
    const settings = store.getSettings();
    const menu = Menu.buildFromTemplate([
      { label: `주석 시작 (${formatMenuShortcut(settings.shortcut)})`, click: () => void triggerAnnotationMode() },
      { label: '검토 패널 열기', click: () => showOrUpdateHub() },
      { type: 'separator' },
      { label: '첫 실행 안내 및 설정', click: () => openOnboardingWindow() },
      { type: 'separator' },
      { label: '종료', click: () => app.quit() }
    ]);
    tray?.setContextMenu(menu);
  };
  rebuildMenu();
  tray.on('click', () => showOrUpdateHub());
}

function registerIpcHandlers(): void {
  ipcMain.handle('hrb:get-state', () => {
    const active = store.getActiveSession();
    return {
      activeSession: active,
      sessions: store.listSessions(),
      comments: active ? store.getComments(active.id) : [],
      settings: store.getSettings(),
      shortcutRegistered,
      extensionConnected: nativeBridge.isExtensionDomReady(),
      screenPermission: getScreenPermissionStatus()
    };
  });

  ipcMain.handle('hrb:get-snapshot', () => currentSnapshot);

  ipcMain.handle('hrb:close-overlay', () => {
    overlayWindow?.close();
    overlayWindow = null;
  });

  ipcMain.handle(
    'hrb:save-screen-comment',
    async (
      _evt,
      payload: { selectionRect: Rect; body: string; tag: CommentTag; continueAnnotating: boolean }
    ) => {
      if (!currentSnapshot) return { ok: false };
      const session = store.getActiveSession() ?? store.createScreenSession();
      const cropped = cropSnapshotWithContext(currentSnapshot, payload.selectionRect);

      const commentId = `c_${Date.now()}`;
      let capture: { contextPngPath: string; width: number; height: number } | null = null;
      let ocr: { text: string; engine: 'macos-vision' | 'windows-ocr' | 'none'; confidence: number | null } = {
        text: '',
        engine: 'none',
        confidence: null
      };

      if (cropped.pngBuffer) {
        const pngName = store.saveCapturePng(session.id, commentId, cropped.pngBuffer);
        const pngFullPath = store.resolveCapturePath(session.id, pngName);
        capture = {
          contextPngPath: pngName,
          width: cropped.width,
          height: cropped.height
        };
        const settings = store.getSettings();
        if (settings.ocrEnabled) {
          ocr = await runLocalOcr(pngFullPath);
        }
      }

      const record = store.addComment(session.id, {
        id: commentId,
        captureSource: 'screen_overlay',
        targetType: 'area',
        status: 'open',
        tag: payload.tag,
        body: payload.body,
        documentHashAtCreation: session.contentHash,
        screenContext: {
          displayId: currentSnapshot.displayId,
          displayBounds: currentSnapshot.displayBounds,
          scaleFactor: currentSnapshot.scaleFactor,
          selectionRect: payload.selectionRect,
          contextCropRect: cropped.contextCropRect,
          highlightNormalizedRect: cropped.highlightNormalizedRect,
          ocr
        },
        capture
      });

      if (!payload.continueAnnotating) {
        overlayWindow?.close();
        overlayWindow = null;
      }
      showOrUpdateHub();
      return { ok: true, comment: record };
    }
  );

  ipcMain.handle('hrb:attach-file', (_evt, filePath: string) => {
    const active = store.getActiveSession() ?? store.createScreenSession();
    const updated = store.attachLocalFileToSession(active.id, filePath);
    if (updated?.canonicalPath) {
      watchSessionFile(updated.canonicalPath);
    }
    hubWindow?.webContents.send('hrb:state-updated');
    return updated;
  });

  ipcMain.handle('hrb:pick-local-file', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'HTML Documents', extensions: ['html', 'htm'] }]
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const session = store.createOrGetLocalFileSession(res.filePaths[0]);
    if (session.canonicalPath) watchSessionFile(session.canonicalPath);
    hubWindow?.webContents.send('hrb:state-updated');
    return session;
  });

  ipcMain.handle('hrb:update-status', (_evt, commentId: string, status: CommentStatus) => {
    const updated = store.updateCommentStatus(commentId, status);
    hubWindow?.webContents.send('hrb:state-updated');
    return updated;
  });

  ipcMain.handle('hrb:delete-comment', (_evt, commentId: string) => {
    const ok = store.deleteComment(commentId);
    hubWindow?.webContents.send('hrb:state-updated');
    return ok;
  });

  ipcMain.handle('hrb:copy-all-markdown', (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return { ok: false };
    const bundle = buildExportBundle(active, store.getComments(active.id), options);
    clipboard.writeText(bundle.reviewMd);
    return { ok: true, reviewMd: bundle.reviewMd, count: bundle.includedComments.length };
  });

  ipcMain.handle('hrb:copy-single-comment', (_evt, commentId: string) => {
    const active = store.getActiveSession();
    if (!active) return { ok: false };
    const comment = store.getComments(active.id).find((c) => c.id === commentId);
    if (!comment) return { ok: false };
    const md = generateSingleCommentMarkdown(active, comment, store.getSettings().excludeAbsolutePaths);
    clipboard.writeText(md);
    return { ok: true };
  });

  ipcMain.handle('hrb:preview-export', (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return null;
    return buildExportBundle(active, store.getComments(active.id), options);
  });

  ipcMain.handle('hrb:export-folder', async (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return null;
    const picked = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (picked.canceled || !picked.filePaths[0]) return null;
    return exportBundleToFolder(store, active.id, picked.filePaths[0], options);
  });

  ipcMain.handle('hrb:export-zip', async (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return null;
    const picked = await dialog.showSaveDialog({
      defaultPath: 'review-bundle.zip',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    });
    if (picked.canceled || !picked.filePath) return null;
    return exportBundleToZip(store, active.id, picked.filePath, options);
  });

  ipcMain.handle('hrb:list-orca-agents', () => listOrcaAgents());

  ipcMain.handle('hrb:pick-project-dir', async () => {
    const picked = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return picked.canceled ? null : picked.filePaths[0] ?? null;
  });

  ipcMain.handle(
    'hrb:send-to-orca',
    async (
      _evt,
      payload: { orcaSessionId: string; kind: 'chat' | 'terminal'; options?: ExportOptions; customNote?: string }
    ) => {
      const active = store.getActiveSession();
      if (!active) return { ok: false, message: '활성 검토 세션이 없습니다.', bundleDir: '' };

      const exportsRoot = path.join(app.getPath('userData'), 'exports');
      const exported = exportBundleToFolder(store, active.id, exportsRoot, payload.options);
      const count = store.getComments(active.id).filter((c) => c.status !== 'resolved' && c.status !== 'dismissed').length;

      const res = await sendBundleToOrca({
        orcaSessionId: payload.orcaSessionId,
        kind: payload.kind,
        bundleDir: exported.outputDir,
        reviewMdPath: exported.reviewMdPath,
        commentCount: count,
        customNote: payload.customNote
      });

      if (!res.ok) {
        clipboard.writeText(exported.outputDir);
      }
      return res;
    }
  );

  ipcMain.handle(
    'hrb:send-to-claude',
    async (
      _evt,
      payload: { projectPath: string; sessionId?: string; options?: ExportOptions; customNote?: string }
    ) => {
      const active = store.getActiveSession();
      if (!active) return { ok: false, message: '활성 검토 세션이 없습니다.', bundleDir: '' };

      const exportsRoot = path.join(app.getPath('userData'), 'exports');
      const exported = exportBundleToFolder(store, active.id, exportsRoot, payload.options);
      const count = store.getComments(active.id).filter((c) => c.status !== 'resolved' && c.status !== 'dismissed').length;

      const res = await sendBundleToClaudeCode({
        projectPath: payload.projectPath || active.projectRootPath || '',
        sessionId: payload.sessionId,
        bundleDir: exported.outputDir,
        commentCount: count,
        customNote: payload.customNote
      });

      if (!res.ok) {
        clipboard.writeText(exported.outputDir);
      }
      return res;
    }
  );

  ipcMain.handle('hrb:get-mcp-config', () => {
    const mcpScript = path.join(__dirname, '../mcp/server.cjs');
    return {
      scriptPath: mcpScript,
      configJson: buildMcpConfigSnippet(mcpScript)
    };
  });

  ipcMain.handle('hrb:copy-text', (_evt, text: string) => {
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle('hrb:update-settings', (_evt, patch: Partial<{ shortcut: string; theme: 'light' | 'dark'; ocrEnabled: boolean; excludeAbsolutePaths: boolean }>) => {
    const next = store.updateSettings(patch);
    if (patch.shortcut) {
      registerConfiguredShortcut(next.shortcut);
    }
    hubWindow?.webContents.send('hrb:state-updated');
    return { settings: next, shortcutRegistered };
  });

  ipcMain.handle('hrb:open-screen-permission-settings', () => {
    if (process.platform === 'darwin') {
      void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
    return true;
  });

  ipcMain.handle('hrb:trigger-annotate', () => triggerAnnotationMode());
  ipcMain.handle('hrb:set-hub-expanded', (_evt, expanded: boolean) => {
    resizeHubWindow(expanded);
    return true;
  });
  ipcMain.handle('hrb:hide-onboarding', () => {
    onboardWindow?.close();
    showOrUpdateHub(false);
  });
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.hide();
  }

  store = new ReviewStore(app.getPath('userData'));
  nativeBridge.start();
  registerIpcHandlers();
  setupTray();
  registerConfiguredShortcut(store.getSettings().shortcut);

  const active = store.getActiveSession();
  if (active?.canonicalPath) {
    watchSessionFile(active.canonicalPath);
  }
  if (store.listSessions().length === 0) {
    openOnboardingWindow();
  } else {
    showOrUpdateHub();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  watcher.stop();
  nativeBridge.stop();
});

app.on('window-all-closed', () => {
  // Keep ambient tray app alive without open windows
});
