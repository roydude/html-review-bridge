import chokidar, { type FSWatcher } from 'chokidar';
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
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildExportBundle,
  fileUrlToLocalPath,
  type AppLanguage,
  type CaptureAsset,
  type CommentStatus,
  type ExportOptions,
  type Rect
} from '@html-review-bridge/core';
import {
  buildMcpConfigSnippet,
  listOrcaAgents,
  sendBundleToOrca
} from './agent-bridge.js';
import { clipboardPath, exportBundleToFolder, exportSingleCommentForCopy } from './exporter.js';
import {
  readLaunchAtLogin,
  reconcileLaunchAtLogin,
  setLaunchAtLogin,
  wasLaunchedAtLogin,
  type LoginItemHost
} from './login-item.js';
import { NativeBridgeServer } from './native-bridge.js';
import { saveScreenComment, type ScreenCommentInput } from './screen-comment.js';
import {
  captureActiveDisplaySnapshot,
  createOverlayWindow,
  rendererSnapshot,
  getCurrentBuildFingerprint,
  getPreloadPath,
  getScreenPermissionStatus,
  REQUEST_SCREEN_PERMISSION_ARG,
  requestScreenPermissionRegistration,
  scheduleDetachedPermissionResetAndRelaunch,
  type ActiveSnapshot
} from './overlay.js';
import { ReviewStore, type HubMode, type SubmitKeyMode } from './store.js';
import { checkForAppUpdate, isAllowedReleaseUrl, type UpdateInfo } from './updater.js';
import { findHtmlArgument, HtmlViewer, isHtmlPath, type OpenHtmlResult } from './viewer.js';
import { DocumentWatcher } from './watcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDERER_URL = pathToFileURL(path.join(__dirname, '../renderer/index.html')).href;
const PRELOAD_PATH = getPreloadPath(__dirname);
const LOGIN_ITEM_HOST: LoginItemHost = { app, platform: process.platform, execPath: process.execPath };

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

// Finder and "Open with" can hand over a file before the app is ready.
let pendingHtmlPath = findHtmlArgument(process.argv);
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  openHtmlFile(filePath);
});
app.on('second-instance', (_event, argv, workingDirectory) => {
  const filePath = findHtmlArgument(argv, workingDirectory);
  if (filePath) openHtmlFile(filePath);
});

let store: ReviewStore;
let viewer: HtmlViewer | null = null;
let hubFocusCameFromViewer = false;
let pendingDrawerView: 'list' | 'send' | null = null;
let dropWatchTimer: ReturnType<typeof setInterval> | null = null;
let dropZoneOpen = false;
let storeFileWatcher: FSWatcher | null = null;
let cleanupTimer: ReturnType<typeof setInterval> | null = null;
let updateCheckTimer: ReturnType<typeof setTimeout> | null = null;
let latestUpdateInfo: UpdateInfo | null = null;
let permissionPromptReason: 'updated' | 'first_launch' | null = null;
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

function handleDocumentChanged(changedPath: string): void {
  const res = store.handleDocumentModified(changedPath);
  if (!res) return;
  nativeBridge.broadcast({
    type: 'document_changed',
    canonicalPath: changedPath,
    contentHash: res.newHash
  });
  broadcastStateUpdated();
}

function watchSessionFile(canonicalPath: string): void {
  watcher.watch(canonicalPath, handleDocumentChanged);
}

function openHtmlFile(filePath: string): OpenHtmlResult {
  if (!viewer) {
    pendingHtmlPath = filePath;
    return { ok: true };
  }
  return viewer.open(filePath);
}

async function pickHtmlFile(): Promise<OpenHtmlResult | null> {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'HTML', extensions: ['html', 'htm'] }]
  });
  return res.canceled || !res.filePaths[0] ? null : openHtmlFile(res.filePaths[0]);
}

function showDrawer(view: 'list' | 'send'): void {
  pendingDrawerView = view;
  showOrUpdateHub();
  if (!hubWindow?.webContents.isLoading()) flushDrawerRequest();
}

function flushDrawerRequest(): void {
  if (!pendingDrawerView) return;
  hubWindow?.webContents.send('hrb:drawer-request', pendingDrawerView);
  pendingDrawerView = null;
}

/** On small screens the open list covers part of the page, so fold it when the page is used again. */
function foldDrawerOver(target: Rect): void {
  if (!hubExpandedState || !hubWindow || hubWindow.isDestroyed()) return;
  const hub = hubWindow.getBounds();
  const overlaps =
    hub.x < target.x + target.width && hub.x + hub.width > target.x &&
    hub.y < target.y + target.height && hub.y + hub.height > target.y;
  if (overlaps) hubWindow.webContents.send('hrb:drawer-request', 'close');
}

/**
 * The collapsed bar lets clicks through except where the cursor hovers over it. A file being dragged
 * sends no hover events, so follow the cursor here to let the bar receive the drop.
 */
function watchForDrops(): void {
  let inside = false;
  dropWatchTimer = setInterval(() => {
    if (!hubWindow || hubWindow.isDestroyed() || !hubWindow.isVisible() || hubExpandedState || hubDragState.active) {
      inside = false;
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const { x, y, width, height } = hubWindow.getBounds();
    const docked = store.getSettings().hubMode === 'docked-right';
    const bar = {
      ...(docked ? HUB_DOCKED_BAR : HUB_FLOATING_BAR),
      ...(dropZoneOpen ? (docked ? HUB_DOCKED_DROP_ZONE : HUB_FLOATING_DROP_ZONE) : {})
    };
    const left = x + width - bar.right - bar.width;
    const top = y + height - bar.bottom - bar.height;
    const next = cursor.x >= left && cursor.x < left + bar.width && cursor.y >= top && cursor.y < top + bar.height;
    if (next === inside) return;
    inside = next;
    hubWindow.setIgnoreMouseEvents(!inside, { forward: true });
    if (!inside && dropZoneOpen) hubWindow.webContents.send('hrb:drop-left');
  }, 200);
}

function createTrayIcon(): Electron.NativeImage {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'trayTemplate.png'),
    path.resolve(__dirname, '../../resources/trayTemplate.png')
  ];
  for (const p of candidates) {
    if (p && existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) {
        img.setTemplateImage(true);
        return img;
      }
    }
  }
  return nativeImage.createEmpty();
}

const HUB_FLOATING_COLLAPSED = { width: 284, height: 116 };
const HUB_FLOATING_EXPANDED = { width: 472, height: 696 };
const HUB_DOCKED_COLLAPSED = { width: 290, height: 214 };
const HUB_DOCKED_EXPANDED_WIDTH = 476;
// Visible bar inside the collapsed window, measured from its bottom-right corner.
const HUB_FLOATING_BAR = { right: 14, bottom: 14, width: 149, height: 44 };
const HUB_DOCKED_BAR = { right: 0, bottom: 34, width: 48, height: 146 };
// Size of the bar while a file is dragged over it. Matches .drop-open in styles.css.
const HUB_FLOATING_DROP_ZONE = { width: 149, height: 82 };
const HUB_DOCKED_DROP_ZONE = { width: 96, height: 146 };

let hubExpandedState = false;
let hubDragState: {
  active: boolean;
  offsetX: number;
  offsetY: number;
} = { active: false, offsetX: 0, offsetY: 0 };

function saveDataUrlsAsAttachments(
  sessionId: string,
  commentId: string,
  dataUrls?: string[]
): CaptureAsset[] {
  if (!Array.isArray(dataUrls) || dataUrls.length === 0) return [];
  const saved: CaptureAsset[] = [];
  dataUrls.slice(0, 4).forEach((url, idx) => {
    if (typeof url !== 'string' || !url.startsWith('data:image/')) return;
    const img = nativeImage.createFromDataURL(url);
    if (img.isEmpty()) return;
    const pngName = store.saveAttachmentPng(sessionId, commentId, idx + 1, img.toPNG());
    const sz = img.getSize();
    saved.push({ contextPngPath: pngName, width: sz.width, height: sz.height });
  });
  return saved;
}

function updateTrayBadge(): void {
  if (!tray) return;
  const active = store?.getActiveSession();
  const count = active
    ? store
        .getComments(active.id)
        .filter((c) => c.status === 'open' || c.status === 'sent' || c.status === 'needs_reconfirm').length
    : 0;
  const lang = store?.getSettings().language ?? 'en';
  // Keep macOS Menu Bar clean (crisp template icon only; show count in tooltip)
  if (process.platform === 'darwin') {
    tray.setTitle('');
  }
  if (count > 0) {
    tray.setToolTip(
      lang === 'ko'
        ? `HTML Review Bridge (진행 중 코멘트 ${count}건)`
        : `HTML Review Bridge (${count} active)`
    );
  } else {
    tray.setToolTip('HTML Review Bridge');
  }
}

function broadcastStateUpdated(): void {
  hubWindow?.webContents.send('hrb:state-updated');
  onboardWindow?.webContents.send('hrb:state-updated');
  overlayWindow?.webContents.send('hrb:state-updated');
  viewer?.sync();
}

function notifyHubUpdated(): void {
  updateTrayBadge();
  rebuildTrayMenu();
  broadcastStateUpdated();
}

let lastHubWorkArea: Rect | null = null;
let displayReconcileTimer: ReturnType<typeof setTimeout> | null = null;

function resolveValidDisplay(cur: Electron.Rectangle): Electron.Display {
  const all = screen.getAllDisplays();
  const matched = screen.getDisplayMatching(cur);
  // Verify the window actually overlaps the matched display; otherwise fall back to primary
  const overlaps =
    cur.x < matched.workArea.x + matched.workArea.width &&
    cur.x + cur.width > matched.workArea.x &&
    cur.y < matched.workArea.y + matched.workArea.height &&
    cur.y + cur.height > matched.workArea.y;
  if (overlaps && all.some((d) => d.id === matched.id)) {
    return matched;
  }
  return screen.getPrimaryDisplay();
}

function layoutHubWindow(expanded: boolean, modeOverride?: HubMode): void {
  if (!hubWindow || hubWindow.isDestroyed()) return;
  hubExpandedState = expanded;
  const mode = modeOverride ?? store.getSettings().hubMode ?? 'floating';
  const cur = hubWindow.getBounds();
  const display = resolveValidDisplay(cur);
  const wa = display.workArea;
  lastHubWorkArea = { ...wa };

  hubWindow.setMovable(false);
  if (mode === 'docked-right') {
    if (expanded) {
      const h = Math.min(770, Math.max(560, wa.height - 20));
      const x = wa.x + wa.width - HUB_DOCKED_EXPANDED_WIDTH;
      const y = wa.y + Math.round((wa.height - h) / 2);
      hubWindow.setIgnoreMouseEvents(false);
      hubWindow.setBounds({ x: Math.round(x), y: Math.round(y), width: HUB_DOCKED_EXPANDED_WIDTH, height: Math.round(h) }, false);
    } else {
      const x = wa.x + wa.width - HUB_DOCKED_COLLAPSED.width;
      const centerY = cur.y + Math.round(cur.height / 2);
      const y = Math.min(
        Math.max(wa.y + 8, centerY - Math.round(HUB_DOCKED_COLLAPSED.height / 2)),
        wa.y + wa.height - HUB_DOCKED_COLLAPSED.height - 8
      );
      hubWindow.setIgnoreMouseEvents(true, { forward: true });
      hubWindow.setBounds(
        { x: Math.round(x), y: Math.round(y), width: HUB_DOCKED_COLLAPSED.width, height: HUB_DOCKED_COLLAPSED.height },
        false
      );
    }
  } else {
    const target = expanded ? HUB_FLOATING_EXPANDED : HUB_FLOATING_COLLAPSED;
    const anchorRight = cur.x + cur.width;
    const anchorBottom = cur.y + cur.height;
    const x = Math.min(Math.max(wa.x + 8, anchorRight - target.width), wa.x + wa.width - target.width - 12);
    const y = Math.min(Math.max(wa.y + 8, anchorBottom - target.height), wa.y + wa.height - target.height - 12);
    if (expanded) {
      hubWindow.setIgnoreMouseEvents(false);
    } else {
      hubWindow.setIgnoreMouseEvents(true, { forward: true });
    }
    hubWindow.setBounds({ x: Math.round(x), y: Math.round(y), width: target.width, height: target.height }, false);
  }
}

/**
 * Re-anchors the floating or right-edge docked hub whenever monitors are attached,
 * detached, rearranged, or change resolution/scale so it never floats orphaned mid-screen.
 */
function reconcileHubBoundsForDisplayChange(): void {
  if (!hubWindow || hubWindow.isDestroyed()) return;
  const cur = hubWindow.getBounds();
  const display = resolveValidDisplay(cur);
  const wa = display.workArea;
  const prevWa = lastHubWorkArea;
  const mode = store.getSettings().hubMode ?? 'floating';

  if (mode === 'docked-right') {
    if (hubExpandedState) {
      const h = Math.min(770, Math.max(560, wa.height - 20));
      hubWindow.setBounds(
        {
          x: Math.round(wa.x + wa.width - HUB_DOCKED_EXPANDED_WIDTH),
          y: Math.round(wa.y + (wa.height - h) / 2),
          width: HUB_DOCKED_EXPANDED_WIDTH,
          height: Math.round(h)
        },
        false
      );
    } else {
      const relCenterY =
        prevWa && prevWa.height > 0
          ? Math.min(1, Math.max(0, (cur.y + cur.height / 2 - prevWa.y) / prevWa.height))
          : 0.5;
      const targetCenterY = wa.y + relCenterY * wa.height;
      const y = Math.min(
        Math.max(wa.y + 8, targetCenterY - HUB_DOCKED_COLLAPSED.height / 2),
        wa.y + wa.height - HUB_DOCKED_COLLAPSED.height - 8
      );
      hubWindow.setBounds(
        {
          x: Math.round(wa.x + wa.width - HUB_DOCKED_COLLAPSED.width),
          y: Math.round(y),
          width: HUB_DOCKED_COLLAPSED.width,
          height: HUB_DOCKED_COLLAPSED.height
        },
        false
      );
    }
  } else {
    const target = hubExpandedState ? HUB_FLOATING_EXPANDED : HUB_FLOATING_COLLAPSED;
    let nextX = cur.x;
    let nextY = cur.y;
    if (prevWa && prevWa.width > 0 && prevWa.height > 0) {
      const relX = Math.min(1, Math.max(0, (cur.x - prevWa.x) / Math.max(1, prevWa.width - target.width)));
      const relY = Math.min(1, Math.max(0, (cur.y - prevWa.y) / Math.max(1, prevWa.height - target.height)));
      nextX = wa.x + relX * Math.max(0, wa.width - target.width - 12);
      nextY = wa.y + relY * Math.max(0, wa.height - target.height - 12);
    }
    const clampedX = Math.min(Math.max(wa.x + 8, nextX), wa.x + wa.width - target.width - 8);
    const clampedY = Math.min(Math.max(wa.y + 8, nextY), wa.y + wa.height - target.height - 8);
    hubWindow.setBounds(
      {
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        width: target.width,
        height: target.height
      },
      false
    );
  }
  lastHubWorkArea = { ...wa };
}

function scheduleDisplayReconcile(): void {
  if (displayReconcileTimer) clearTimeout(displayReconcileTimer);
  displayReconcileTimer = setTimeout(() => {
    displayReconcileTimer = null;
    reconcileHubBoundsForDisplayChange();
  }, 90);
}

function showOrUpdateHub(expanded = false): void {
  updateTrayBadge();
  if (hubWindow && !hubWindow.isDestroyed()) {
    hubWindow.webContents.send('hrb:state-updated');
    hubWindow.showInactive();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const mode = store.getSettings().hubMode ?? 'floating';
  const wa = display.workArea;
  lastHubWorkArea = { ...wa };
  const initRect =
    mode === 'docked-right'
      ? {
          x: wa.x + wa.width - HUB_DOCKED_COLLAPSED.width,
          y: wa.y + Math.round((wa.height - HUB_DOCKED_COLLAPSED.height) / 2),
          width: HUB_DOCKED_COLLAPSED.width,
          height: HUB_DOCKED_COLLAPSED.height
        }
      : {
          x: wa.x + wa.width - HUB_FLOATING_COLLAPSED.width - 12,
          y: wa.y + wa.height - HUB_FLOATING_COLLAPSED.height - 12,
          width: HUB_FLOATING_COLLAPSED.width,
          height: HUB_FLOATING_COLLAPSED.height
        };

  hubExpandedState = expanded;
  hubWindow = new BrowserWindow({
    ...initRect,
    transparent: true,
    frame: false,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });

  if (!expanded) {
    hubWindow.setIgnoreMouseEvents(true, { forward: true });
  }
  hubWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  void hubWindow.loadURL(`${RENDERER_URL}#hub`);
  hubWindow.webContents.on('render-process-gone', () => {
    if (hubWindow && !hubWindow.isDestroyed()) {
      void hubWindow.loadURL(`${RENDERER_URL}#hub`);
    }
  });
  hubWindow.on('focus', () => {
    hubFocusCameFromViewer = viewer?.lostFocusWithin(300) ?? false;
  });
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
    width: 680,
    height: 730,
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
  onboardWindow.webContents.on('render-process-gone', () => {
    if (onboardWindow && !onboardWindow.isDestroyed()) {
      void onboardWindow.loadURL(`${RENDERER_URL}#onboarding`);
    }
  });
  onboardWindow.on('closed', () => {
    onboardWindow = null;
  });
}

async function triggerAnnotationMode(): Promise<void> {
  // The review window picks elements directly, so it needs no screen capture.
  if (viewer?.isFocused) {
    viewer.toggleMode();
    return;
  }
  if (viewer?.isOpen && hubWindow?.isFocused() && hubFocusCameFromViewer) {
    viewer.focus();
    viewer.setMode('comment');
    return;
  }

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

  const prevPerm = getScreenPermissionStatus();
  const snapshot = await captureActiveDisplaySnapshot();
  currentSnapshot = snapshot;
  if (snapshot.dataUrl && prevPerm !== 'granted') {
    broadcastStateUpdated();
  }

  const win = createOverlayWindow(PRELOAD_PATH, RENDERER_URL, snapshot.displayBounds);
  overlayWindow = win;
  win.once('closed', () => {
    if (overlayWindow === win) overlayWindow = null;
    if (currentSnapshot === snapshot) currentSnapshot = null;
    viewer?.restoreDock();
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

function formatMenuShortcut(acc: string): string {
  return acc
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
}

async function refreshUpdateInfo(): Promise<UpdateInfo | null> {
  const info = await checkForAppUpdate(app.getVersion());
  if (info) {
    latestUpdateInfo = info;
    rebuildTrayMenu();
    broadcastStateUpdated();
  }
  return info;
}

function rebuildTrayMenu(): void {
  if (!tray || !store) return;
  const settings = store.getSettings();
  const ko = settings.language === 'ko';
  const hubVisible = Boolean(hubWindow && !hubWindow.isDestroyed() && hubWindow.isVisible());
  const updateItem: Electron.MenuItemConstructorOptions = latestUpdateInfo?.available
    ? {
        label: ko
          ? `새 버전 업데이트하기 (v${latestUpdateInfo.latestVersion})`
          : `Download Update (v${latestUpdateInfo.latestVersion})`,
        click: () => {
          openOnboardingWindow();
          if (latestUpdateInfo?.downloadUrl && isAllowedReleaseUrl(latestUpdateInfo.downloadUrl)) {
            void shell.openExternal(latestUpdateInfo.downloadUrl);
          }
        }
      }
    : {
        label: ko ? '업데이트 확인' : 'Check for Updates',
        click: () => {
          void refreshUpdateInfo().then(() => openOnboardingWindow());
        }
      };

  const menu = Menu.buildFromTemplate([
    {
      label: `${ko ? '코멘트 남기기' : 'Leave Comment'} (${formatMenuShortcut(settings.shortcut)})`,
      click: () => void triggerAnnotationMode()
    },
    { label: ko ? 'HTML 파일 열기...' : 'Open HTML File...', click: () => void pickHtmlFile() },
    {
      label: hubVisible
        ? ko
          ? '플로팅 바 상단 메뉴 바로 숨기기'
          : 'Hide Floating Bar to Menu Bar'
        : ko
        ? '플로팅 바 표시'
        : 'Show Floating Bar',
      click: () => {
        if (hubWindow && !hubWindow.isDestroyed() && hubWindow.isVisible()) {
          hubWindow.hide();
        } else {
          showOrUpdateHub(false);
        }
        rebuildTrayMenu();
      }
    },
    { type: 'separator' },
    updateItem,
    { label: ko ? '설정 및 안내' : 'Settings & Getting Started', click: () => openOnboardingWindow() },
    { type: 'separator' },
    { label: ko ? '종료' : 'Quit', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
}

/** The review window is a regular window, so it needs the usual file, edit and zoom shortcuts. */
function rebuildAppMenu(): void {
  const ko = store.getSettings().language === 'ko';
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' as const }] : []),
    {
      label: ko ? '파일' : 'File',
      submenu: [
        { label: ko ? 'HTML 파일 열기...' : 'Open HTML File...', accelerator: 'CmdOrCtrl+O', click: () => void pickHtmlFile() },
        { label: ko ? '창 닫기' : 'Close Window', role: 'close' }
      ]
    },
    { label: ko ? '편집' : 'Edit', role: 'editMenu' },
    {
      label: ko ? '보기' : 'View',
      submenu: [
        { label: ko ? '새로고침' : 'Reload', accelerator: 'CmdOrCtrl+R', click: () => viewer?.reload() },
        { type: 'separator' },
        { label: ko ? '확대' : 'Zoom In', accelerator: 'CmdOrCtrl+=', click: () => viewer?.zoom(0.5) },
        { label: ko ? '축소' : 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => viewer?.zoom(-0.5) },
        { label: ko ? '실제 크기' : 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => viewer?.zoom(null) }
      ]
    },
    { label: ko ? '윈도우' : 'Window', role: 'windowMenu' }
  ]));
}

function setupTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('HTML Review Bridge');
  rebuildTrayMenu();
  rebuildAppMenu();
  updateTrayBadge();
  tray.on('click', () => rebuildTrayMenu());
  tray.on('drop-files', (_event, files) => {
    const html = files.find(isHtmlPath);
    if (html) openHtmlFile(html);
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('hrb:get-state', () => {
    const active = store.getActiveSession();
    const screenPermission = getScreenPermissionStatus();
    if (screenPermission === 'granted') {
      permissionPromptReason = null;
    }
    return {
      activeSession: active,
      sessions: store.listSessions(),
      comments: active ? store.getComments(active.id) : [],
      settings: store.getSettings(),
      shortcutRegistered,
      extensionConnected: nativeBridge.isExtensionDomReady(),
      viewerOpen: viewer?.isOpen ?? false,
      screenPermission,
      permissionPromptReason,
      appVersion: app.getVersion(),
      updateInfo: latestUpdateInfo,
      exportedBundleCount: store.listExportedBundles().length
    };
  });

  ipcMain.handle('hrb:get-snapshot', () => currentSnapshot && rendererSnapshot(currentSnapshot));

  const closeOverlay = () => {
    overlayWindow?.close();
    overlayWindow = null;
    currentSnapshot = null;
  };
  ipcMain.handle('hrb:close-overlay', closeOverlay);

  ipcMain.handle('hrb:save-screen-comment', (_evt, payload: ScreenCommentInput) => {
    if (!currentSnapshot) return { ok: false };
    const comment = saveScreenComment(store, currentSnapshot, payload, {
      saveAttachments: saveDataUrlsAsAttachments,
      watchSessionFile,
      closeOverlay,
      notifyHubUpdated
    });
    showOrUpdateHub();
    return { ok: true, comment };
  });

  ipcMain.handle(
    'hrb:add-text-comment',
    (_evt, payload: { body: string; referenceImageDataUrls?: string[] }) => {
      const text = payload.body?.trim();
      if (!text) return { ok: false };
      const session = store.getActiveSession() ?? store.createScreenSession();
      const commentId = `c_${Date.now()}`;
      const savedRefs = saveDataUrlsAsAttachments(session.id, commentId, payload.referenceImageDataUrls);
      const primaryCapture = savedRefs.shift() ?? null;
      const record = store.addComment(session.id, {
        id: commentId,
        captureSource: 'screen_overlay',
        targetType: 'pin',
        status: 'open',
        body: text,
        documentHashAtCreation: session.contentHash,
        screenContext: null,
        capture: primaryCapture,
        attachments: savedRefs.length > 0 ? savedRefs : null
      });
      notifyHubUpdated();
      return { ok: true, comment: record };
    }
  );

  ipcMain.handle(
    'hrb:update-comment',
    (
      _evt,
      commentId: string,
      patch: {
        body?: string;
        referenceImageDataUrls?: string[];
        removeCapture?: boolean;
        clearAttachments?: boolean;
      }
    ) => {
      const active = store.getActiveSession();
      if (!active) return null;
      const existing = store.getComments(active.id).find((c) => c.id === commentId);
      if (!existing) return null;

      let nextCapture = patch.removeCapture ? null : existing.capture;
      let nextAttachments = patch.clearAttachments ? [] : [...(existing.attachments ?? [])];

      const newlySaved = saveDataUrlsAsAttachments(active.id, existing.id, patch.referenceImageDataUrls);
      if (!nextCapture && newlySaved.length > 0) {
        nextCapture = newlySaved.shift() ?? null;
      }
      if (newlySaved.length > 0) {
        nextAttachments = [...nextAttachments, ...newlySaved];
      }

      const updated = store.updateComment(commentId, {
        body: patch.body !== undefined ? patch.body.trim() : undefined,
        capture: nextCapture,
        attachments: nextAttachments.length > 0 ? nextAttachments : null
      });
      notifyHubUpdated();
      return updated;
    }
  );

  ipcMain.handle('hrb:get-capture-data-url', (_evt, commentId: string) => {
    const active = store.getActiveSession();
    if (!active) return { primaryDataUrl: null, attachmentDataUrls: [] };
    const comment = store.getComments(active.id).find((c) => c.id === commentId);
    if (!comment) return { primaryDataUrl: null, attachmentDataUrls: [] };

    const toDataUrl = (pngName?: string | null): string | null => {
      if (!pngName) return null;
      const fullPath = store.resolveCapturePath(active.id, pngName);
      if (!existsSync(fullPath)) return null;
      try {
        const b64 = readFileSync(fullPath).toString('base64');
        return `data:image/png;base64,${b64}`;
      } catch {
        return null;
      }
    };

    const primaryDataUrl = toDataUrl(comment.capture?.contextPngPath);
    const attachmentDataUrls = (comment.attachments ?? [])
      .map((att) => toDataUrl(att.contextPngPath))
      .filter((u): u is string => Boolean(u));

    return { primaryDataUrl, attachmentDataUrls };
  });

  ipcMain.handle('hrb:open-settings', () => {
    openOnboardingWindow();
    return true;
  });

  ipcMain.handle('hrb:open-html-file', (_evt, filePath: string) => openHtmlFile(filePath));
  ipcMain.handle('hrb:pick-html-file', () => pickHtmlFile());
  ipcMain.handle('hrb:open-session-file', (): OpenHtmlResult => {
    const filePath = store.getActiveSession()?.canonicalPath;
    return filePath ? openHtmlFile(filePath) : { ok: false, reason: 'missing' };
  });
  ipcMain.handle('hrb:locate-comment', (_evt, commentId: string): OpenHtmlResult => {
    const active = store.getActiveSession();
    const comment = active && store.getComments(active.id).find((c) => c.id === commentId);
    if (!viewer || !active?.canonicalPath || !comment) return { ok: false, reason: 'missing' };
    return viewer.locate(comment, active.canonicalPath);
  });

  ipcMain.handle('hrb:update-status', (_evt, commentId: string, status: CommentStatus) => {
    const updated = store.updateCommentStatus(commentId, status);
    if (status === 'resolved' || status === 'dismissed') {
      store.cleanupExportedBundles({ ignoreGrace: true });
    }
    broadcastStateUpdated();
    updateTrayBadge();
    return updated;
  });

  ipcMain.handle('hrb:resolve-all-open', () => {
    const active = store.getActiveSession();
    if (!active) return { count: 0 };
    const count = store.resolveAllOpenInSession(active.id);
    store.cleanupExportedBundles({ ignoreGrace: true });
    notifyHubUpdated();
    return { count };
  });

  ipcMain.handle('hrb:new-session', () => {
    if (viewer?.isOpen) viewer.startNewSession();
    else store.createScreenSession();
    notifyHubUpdated();
    return store.getActiveSession();
  });

  ipcMain.handle('hrb:delete-comment', (_evt, commentId: string) => {
    const ok = store.deleteComment(commentId);
    store.cleanupExportedBundles({ ignoreGrace: true });
    notifyHubUpdated();
    return ok;
  });

  ipcMain.handle('hrb:copy-all-markdown', (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return { ok: false };
    const lang = store.getSettings().language;
    const effectiveOptions: ExportOptions = { language: lang, ...options };
    const exported = exportBundleToFolder(store, active.id, undefined, effectiveOptions);
    const bundle = buildExportBundle(active, store.getComments(active.id), effectiveOptions);
    const folderLabel = lang === 'ko' ? '첨부 캡처 묶음 폴더' : 'Attached Screenshot Bundle Folder';
    const withBundleDir = `${bundle.reviewMd}\n---\n- **${folderLabel}:** \`${clipboardPath(exported.outputDir)}\`\n`;
    clipboard.writeText(withBundleDir);
    store.markCommentsSent(exported.includedCommentIds);
    notifyHubUpdated();
    return { ok: true, reviewMd: withBundleDir, count: bundle.includedComments.length, outputDir: exported.outputDir };
  });

  ipcMain.handle('hrb:copy-single-comment', (_evt, commentId: string) => {
    const active = store.getActiveSession();
    if (!active) return { ok: false };
    const comment = store.getComments(active.id).find((c) => c.id === commentId);
    if (!comment) return { ok: false };
    const exported = exportSingleCommentForCopy(store, active.id, comment);
    clipboard.writeText(exported.markdown);
    store.markCommentsSent([comment.id]);
    notifyHubUpdated();
    return { ok: true, hasImage: Boolean(exported.imagePath), outputDir: exported.outputDir };
  });

  ipcMain.handle('hrb:copy-single-image', (_evt, commentId: string) => {
    const active = store.getActiveSession();
    if (!active) return { ok: false };
    const comment = store.getComments(active.id).find((c) => c.id === commentId);
    if (!comment?.capture?.contextPngPath) return { ok: false };
    const fullPath = store.resolveCapturePath(active.id, comment.capture.contextPngPath);
    if (!existsSync(fullPath)) return { ok: false };
    const img = nativeImage.createFromPath(fullPath);
    if (img.isEmpty()) return { ok: false };
    clipboard.writeImage(img);
    return { ok: true };
  });

  ipcMain.handle('hrb:preview-export', (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return null;
    return buildExportBundle(active, store.getComments(active.id), {
      language: store.getSettings().language,
      ...options
    });
  });

  ipcMain.handle('hrb:export-folder', (_evt, options?: ExportOptions) => {
    const active = store.getActiveSession();
    if (!active) return null;
    const res = exportBundleToFolder(store, active.id, undefined, options);
    store.markCommentsSent(res.includedCommentIds);
    notifyHubUpdated();
    return res;
  });

  ipcMain.handle('hrb:pick-export-root', async () => {
    const picked = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (picked.canceled || !picked.filePaths[0]) return null;
    const next = store.updateSettings({ exportRootDir: picked.filePaths[0] });
    broadcastStateUpdated();
    return next;
  });

  ipcMain.handle('hrb:cleanup-exports-now', () => {
    const removed = store.cleanupExportedBundles({ force: true, ignoreGrace: true });
    broadcastStateUpdated();
    return { removedCount: removed.length };
  });

  ipcMain.handle('hrb:list-orca-agents', () => listOrcaAgents(store.getSettings().language));

  ipcMain.handle(
    'hrb:send-to-orca',
    async (
      _evt,
      payload: {
        orcaSessionId: string;
        kind: 'chat' | 'terminal';
        terminalHandle?: string | null;
        customNote?: string;
      }
    ) => {
      const active = store.getActiveSession();
      const lang = store.getSettings().language;
      if (!active) {
        return {
          ok: false,
          message: lang === 'ko' ? '활성 검토 세션이 없습니다.' : 'No active review session.',
          bundleDir: ''
        };
      }

      const exported = exportBundleToFolder(
        store,
        active.id,
        undefined,
        { language: lang, customNote: payload.customNote }
      );
      const res = await sendBundleToOrca({
        orcaSessionId: payload.orcaSessionId,
        kind: payload.kind,
        terminalHandle: payload.terminalHandle,
        bundleDir: exported.outputDir,
        reviewMdPath: exported.reviewMdPath,
        commentCount: exported.includedCommentIds.length,
        customNote: payload.customNote,
        language: lang
      });

      if (res.ok) {
        store.markCommentsSent(exported.includedCommentIds);
      } else {
        clipboard.writeText(exported.outputDir);
      }
      notifyHubUpdated();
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

  ipcMain.handle(
    'hrb:update-settings',
    (
      _evt,
      patch: Partial<{
        shortcut: string;
        theme: 'light' | 'dark';
        language: AppLanguage;
        hubMode: HubMode;
        submitKey: SubmitKeyMode;
        lastOrcaSessionId: string | null;
        ocrEnabled: boolean;
        exportRootDir: string;
        autoCleanupExports: boolean;
      }>
    ) => {
      const next = store.updateSettings(patch);
      if (patch.shortcut) {
        registerConfiguredShortcut(next.shortcut);
      }
      if (patch.hubMode) {
        layoutHubWindow(hubExpandedState, next.hubMode);
      }
      if (patch.language) rebuildAppMenu();
      updateTrayBadge();
      rebuildTrayMenu();
      broadcastStateUpdated();
      return { settings: next, shortcutRegistered };
    }
  );

  // Kept out of hrb:get-state: the OS lookup is synchronous and the hub polls state often.
  ipcMain.handle('hrb:get-launch-at-login', () => readLaunchAtLogin(LOGIN_ITEM_HOST));

  ipcMain.handle('hrb:set-launch-at-login', (_evt, enabled: boolean) => {
    const next = setLaunchAtLogin(LOGIN_ITEM_HOST, store, enabled === true);
    // macOS keeps a login item off once the user disabled it there; only System Settings can re-enable it.
    if (enabled === true && next.blockedByOs && process.platform === 'darwin') {
      void shell.openExternal('x-apple.systempreferences:com.apple.LoginItems-Settings.extension');
    }
    return next;
  });

  ipcMain.handle('hrb:open-screen-permission-settings', async () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
      overlayWindow = null;
    }
    if (process.platform === 'darwin') {
      if (getScreenPermissionStatus() !== 'granted') {
        await requestScreenPermissionRegistration();
        broadcastStateUpdated();
        await new Promise((r) => setTimeout(r, 200));
      }
      void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
    return true;
  });

  ipcMain.handle('hrb:reset-screen-permission', async () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
      overlayWindow = null;
    }
    if (process.platform === 'darwin') {
      const res = await scheduleDetachedPermissionResetAndRelaunch();
      if (res.shouldExitNow) {
        // Exit immediately so macOS tccutil runs cleanly while the app is stopped (no white-screen SIGKILL)
        setTimeout(() => app.exit(0), 60);
      }
      return { ok: true, resetOk: res.scheduled };
    }
    return { ok: true, resetOk: true };
  });

  ipcMain.handle('hrb:relaunch-app', () => {
    app.relaunch();
    app.exit(0);
    return true;
  });

  ipcMain.handle('hrb:check-for-updates', async () => {
    return refreshUpdateInfo();
  });

  ipcMain.handle('hrb:open-update-download', (_evt, url?: string) => {
    const target =
      typeof url === 'string' && isAllowedReleaseUrl(url)
        ? url
        : latestUpdateInfo?.downloadUrl && isAllowedReleaseUrl(latestUpdateInfo.downloadUrl)
          ? latestUpdateInfo.downloadUrl
          : 'https://github.com/roydude/html-review-bridge/releases/latest';
    void shell.openExternal(target);
    return true;
  });

  ipcMain.handle('hrb:open-extension-folder', async () => {
    const candidates = [
      path.join(process.resourcesPath ?? '', 'extension'),
      path.resolve(__dirname, '../../../extension/dist')
    ];
    for (const dir of candidates) {
      if (dir && existsSync(dir)) {
        await shell.openPath(dir);
        clipboard.writeText(dir);
        return { ok: true, path: dir };
      }
    }
    return { ok: false };
  });

  ipcMain.handle('hrb:trigger-annotate', () => triggerAnnotationMode());
  ipcMain.handle('hrb:set-hub-expanded', (_evt, expanded: boolean) => {
    layoutHubWindow(expanded);
    // The bar reports its collapsed size once on load, which is when it can take a pending request.
    if (!expanded) flushDrawerRequest();
    return true;
  });
  ipcMain.handle('hrb:set-hub-mode', (_evt, mode: HubMode, expanded?: boolean) => {
    store.updateSettings({ hubMode: mode });
    layoutHubWindow(expanded ?? hubExpandedState, mode);
    notifyHubUpdated();
    return true;
  });
  ipcMain.handle('hrb:set-ignore-mouse-events', (_evt, ignore: boolean) => {
    if (!hubWindow || hubWindow.isDestroyed()) return false;
    if (hubExpandedState || hubDragState.active) {
      hubWindow.setIgnoreMouseEvents(false);
      return true;
    }
    hubWindow.setIgnoreMouseEvents(ignore, { forward: true });
    return true;
  });
  ipcMain.handle('hrb:set-drop-zone-open', (_evt, open: boolean) => {
    dropZoneOpen = open;
  });
  ipcMain.handle('hrb:drag-hub-start', () => {
    if (!hubWindow || hubWindow.isDestroyed()) return false;
    const cursor = screen.getCursorScreenPoint();
    const cur = hubWindow.getBounds();
    hubDragState = {
      active: true,
      offsetX: cursor.x - cur.x,
      offsetY: cursor.y - cur.y
    };
    hubWindow.setIgnoreMouseEvents(false);
    return true;
  });
  ipcMain.handle('hrb:drag-hub-move', () => {
    if (!hubWindow || hubWindow.isDestroyed() || !hubDragState.active || hubExpandedState) {
      return { mode: store.getSettings().hubMode ?? 'floating' };
    }
    const cursor = screen.getCursorScreenPoint();
    const disp = screen.getDisplayNearestPoint(cursor);
    const wa = disp.workArea;
    let mode: HubMode = store.getSettings().hubMode ?? 'floating';

    if (mode === 'docked-right') {
      const distFromRight = wa.x + wa.width - cursor.x;
      if (distFromRight > 68) {
        // Pull handle outward past threshold -> pop out into Free Floating mode right under cursor
        mode = 'floating';
        store.updateSettings({ hubMode: mode });
        const nextX = Math.min(
          Math.max(wa.x + 8, cursor.x - Math.round(HUB_FLOATING_COLLAPSED.width * 0.72)),
          wa.x + wa.width - HUB_FLOATING_COLLAPSED.width - 14
        );
        const nextY = Math.min(
          Math.max(wa.y + 8, cursor.y - Math.round(HUB_FLOATING_COLLAPSED.height * 0.65)),
          wa.y + wa.height - HUB_FLOATING_COLLAPSED.height - 8
        );
        hubDragState.offsetX = cursor.x - nextX;
        hubDragState.offsetY = cursor.y - nextY;
        hubWindow.setBounds(
          {
            x: Math.round(nextX),
            y: Math.round(nextY),
            width: HUB_FLOATING_COLLAPSED.width,
            height: HUB_FLOATING_COLLAPSED.height
          },
          false
        );
        notifyHubUpdated();
        return { mode };
      }

      // Slide smoothly up & down along the right screen edge
      const nextY = Math.min(
        Math.max(wa.y + 8, cursor.y - hubDragState.offsetY),
        wa.y + wa.height - HUB_DOCKED_COLLAPSED.height - 8
      );
      hubWindow.setBounds(
        {
          x: Math.round(wa.x + wa.width - HUB_DOCKED_COLLAPSED.width),
          y: Math.round(nextY),
          width: HUB_DOCKED_COLLAPSED.width,
          height: HUB_DOCKED_COLLAPSED.height
        },
        false
      );
      return { mode };
    }

    // Floating mode: move freely, or snap into right-edge dock when pushed flush against right edge
    if (cursor.x >= wa.x + wa.width - 16) {
      mode = 'docked-right';
      store.updateSettings({ hubMode: mode });
      const nextY = Math.min(
        Math.max(wa.y + 8, cursor.y - Math.round(HUB_DOCKED_COLLAPSED.height / 2)),
        wa.y + wa.height - HUB_DOCKED_COLLAPSED.height - 8
      );
      hubDragState.offsetY = cursor.y - nextY;
      hubWindow.setBounds(
        {
          x: Math.round(wa.x + wa.width - HUB_DOCKED_COLLAPSED.width),
          y: Math.round(nextY),
          width: HUB_DOCKED_COLLAPSED.width,
          height: HUB_DOCKED_COLLAPSED.height
        },
        false
      );
      notifyHubUpdated();
      return { mode };
    }

    const nextX = Math.min(
      Math.max(wa.x + 6, cursor.x - hubDragState.offsetX),
      wa.x + wa.width - HUB_FLOATING_COLLAPSED.width - 4
    );
    const nextY = Math.min(
      Math.max(wa.y + 6, cursor.y - hubDragState.offsetY),
      wa.y + wa.height - HUB_FLOATING_COLLAPSED.height - 6
    );
    hubWindow.setBounds(
      {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: HUB_FLOATING_COLLAPSED.width,
        height: HUB_FLOATING_COLLAPSED.height
      },
      false
    );
    return { mode };
  });
  ipcMain.handle('hrb:drag-hub-end', () => {
    hubDragState.active = false;
    if (hubWindow && !hubWindow.isDestroyed()) {
      const disp = resolveValidDisplay(hubWindow.getBounds());
      lastHubWorkArea = { ...disp.workArea };
    }
    return true;
  });
  ipcMain.handle('hrb:minimize-hub-to-tray', () => {
    hubWindow?.hide();
    updateTrayBadge();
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
  store.cleanupExportedBundles({ ignoreGrace: false });

  // Watch review-store.json so external MCP resolve_comment updates the live HUD & cleans up used bundles
  storeFileWatcher = chokidar.watch(store.getDbFilePath(), {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 60 }
  });
  storeFileWatcher.on('change', () => {
    if (Date.now() - store.getLastFlushAt() < 450) return;
    store.reloadFromDisk();
    store.cleanupExportedBundles({ ignoreGrace: true });
    notifyHubUpdated();
  });

  cleanupTimer = setInterval(() => {
    const removed = store.cleanupExportedBundles({ ignoreGrace: false });
    if (removed.length > 0) {
      broadcastStateUpdated();
    }
  }, 60_000);

  nativeBridge.start();
  viewer = new HtmlViewer({
    store,
    rendererUrl: RENDERER_URL,
    toolbarPreload: PRELOAD_PATH,
    documentPreload: path.join(__dirname, '../preload/viewer.cjs'),
    onChanged: notifyHubUpdated,
    onDocumentChanged: handleDocumentChanged,
    showDrawer,
    onPageUse: foldDrawerOver
  });
  registerIpcHandlers();
  setupTray();
  registerConfiguredShortcut(store.getSettings().shortcut);

  screen.on('display-metrics-changed', scheduleDisplayReconcile);
  screen.on('display-added', scheduleDisplayReconcile);
  screen.on('display-removed', scheduleDisplayReconcile);

  const active = store.getActiveSession();
  if (active?.canonicalPath) {
    watchSessionFile(active.canonicalPath);
  }

  // On macOS, detect first launch or newly updated build before the user hits capture mid-flow.
  // If Screen Recording is not granted on a new build, clear any stale previous-build TCC entry
  // once and proactively show the Settings permission card (similar to Orca's post-update flow).
  const currentFingerprint = getCurrentBuildFingerprint(app.getVersion());
  const prevFingerprint = store.getSettings().lastSeenBuildFingerprint ?? null;
  reconcileLaunchAtLogin(LOGIN_ITEM_HOST, store, currentFingerprint);
  const requestPermissionOnLaunch = process.platform === 'darwin' && process.argv.includes(REQUEST_SCREEN_PERMISSION_ARG);
  let openSettingsForPermission = requestPermissionOnLaunch;

  if (process.platform === 'darwin') {
    const perm = getScreenPermissionStatus();
    if (perm === 'granted') {
      if (prevFingerprint !== currentFingerprint) {
        store.updateSettings({ lastSeenBuildFingerprint: currentFingerprint });
      }
      openSettingsForPermission = false;
    } else if (requestPermissionOnLaunch) {
      permissionPromptReason = 'updated';
      store.updateSettings({ lastSeenBuildFingerprint: currentFingerprint });
    } else if (prevFingerprint !== currentFingerprint) {
      permissionPromptReason = prevFingerprint ? 'updated' : 'first_launch';
      store.updateSettings({ lastSeenBuildFingerprint: currentFingerprint });
      openSettingsForPermission = true;
    }
  } else if (prevFingerprint !== currentFingerprint) {
    store.updateSettings({ lastSeenBuildFingerprint: currentFingerprint });
  }

  // Skip the getting-started window on sign-in launches so it does not reappear after every reboot.
  const showGettingStarted = store.listSessions().length === 0 && !wasLaunchedAtLogin(LOGIN_ITEM_HOST, process.argv);
  if (showGettingStarted || openSettingsForPermission) {
    openOnboardingWindow();
    if (store.listSessions().length > 0) {
      showOrUpdateHub(false);
    }
  } else {
    showOrUpdateHub();
  }

  watchForDrops();
  if (pendingHtmlPath) {
    const filePath = pendingHtmlPath;
    pendingHtmlPath = null;
    openHtmlFile(filePath);
  }

  // If relaunched right after `tccutil reset`, probe Screen Recording first so macOS
  // registers the current app binary in the Screen Recording list before opening System Settings.
  if (requestPermissionOnLaunch && getScreenPermissionStatus() !== 'granted') {
    setTimeout(() => {
      void (async () => {
        await requestScreenPermissionRegistration();
        broadcastStateUpdated();
        await new Promise((r) => setTimeout(r, 250));
        void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
      })();
    }, 350);
  }

  // Non-blocking background check against public GitHub Releases (zero telemetry)
  updateCheckTimer = setTimeout(() => {
    void refreshUpdateInfo();
  }, 2200);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (cleanupTimer) clearInterval(cleanupTimer);
  if (dropWatchTimer) clearInterval(dropWatchTimer);
  if (updateCheckTimer) clearTimeout(updateCheckTimer);
  if (displayReconcileTimer) clearTimeout(displayReconcileTimer);
  screen.removeListener('display-metrics-changed', scheduleDisplayReconcile);
  screen.removeListener('display-added', scheduleDisplayReconcile);
  screen.removeListener('display-removed', scheduleDisplayReconcile);
  if (storeFileWatcher) void storeFileWatcher.close();
  watcher.stop();
  nativeBridge.stop();
});

app.on('window-all-closed', () => {
  // Keep ambient tray app alive without open windows
});
