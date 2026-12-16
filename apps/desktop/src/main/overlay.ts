import { execFile, spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { BrowserWindow, desktopCapturer, nativeImage, screen, systemPreferences } from 'electron';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Rect } from '@html-review-bridge/core';

const execFileAsync = promisify(execFile);

export interface ActiveSnapshot {
  displayId: number;
  displayBounds: Rect;
  scaleFactor: number;
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
  windowTitleHint?: string | null;
  windowBounds?: Rect | null;
}

function parseWindowInfoLine(raw: string): { title: string | null; bounds: Rect | null } {
  const trimmed = raw.trim();
  const pipeIdx = trimmed.indexOf('|');
  if (pipeIdx === -1) return { title: null, bounds: null };
  const nums = trimmed.slice(0, pipeIdx).split(',').map((s) => Number(s.trim()));
  const title = trimmed.slice(pipeIdx + 1).trim() || null;
  if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 50 && nums[3] > 50) {
    return {
      title,
      bounds: { x: nums[0], y: nums[1], width: nums[2], height: nums[3] }
    };
  }
  return { title, bounds: null };
}

/**
 * Lightweight lookup of the topmost target window's title and dimensions so reviewers
 * can re-check responsive issues at the exact same window width.
 * Prefers pre-compiled CoreGraphics helper (needs only Screen Recording, no Accessibility).
 */
async function getFrontmostWindowInfo(cursorX: number, cursorY: number): Promise<{ title: string | null; bounds: Rect | null }> {
  if (process.platform !== 'darwin') {
    return { title: null, bounds: null };
  }
  const bundledHelper = process.resourcesPath ? path.join(process.resourcesPath, 'hrb-window-info') : '';
  if (bundledHelper && existsSync(bundledHelper)) {
    try {
      const { stdout } = await execFileAsync(bundledHelper, [String(Math.round(cursorX)), String(Math.round(cursorY))], {
        timeout: 300
      });
      const parsed = parseWindowInfoLine(stdout);
      if (parsed.bounds || parsed.title) return parsed;
    } catch {
      // Fall through to osascript fallback
    }
  }
  try {
    const script = [
      'tell application "System Events"',
      'set fp to first application process whose frontmost is true',
      'set appName to name of fp',
      'if (count of windows of fp) > 0 then',
      'set w to front window of fp',
      'set winTitle to name of w',
      'set pos to position of w',
      'set sz to size of w',
      'return (item 1 of pos) & "," & (item 2 of pos) & "," & (item 1 of sz) & "," & (item 2 of sz) & "|" & appName & " — " & winTitle',
      'end if',
      'end tell'
    ].join('\n');
    const { stdout } = await execFileAsync('osascript', ['-e', script], { timeout: 350 });
    return parseWindowInfoLine(stdout);
  } catch {
    return { title: null, bounds: null };
  }
}

let lastScreenCaptureSucceeded = false;

export function getScreenPermissionStatus(): 'granted' | 'denied' | 'not-determined' | 'unknown' {
  if (process.platform !== 'darwin') return 'granted';
  const status = systemPreferences.getMediaAccessStatus('screen');
  if (status === 'granted') return 'granted';
  // macOS caches CGPreflightScreenCaptureAccess() per process; if desktopCapturer
  // already succeeded in this session, trust live capture capability over stale cache.
  if (lastScreenCaptureSucceeded) return 'granted';
  if (status === 'denied' || status === 'not-determined') return status;
  return 'unknown';
}

async function resolveCurrentMacBundleId(): Promise<string> {
  const infoPlist = path.resolve(path.dirname(process.execPath), '../Info.plist');
  if (existsSync(infoPlist)) {
    try {
      const { stdout } = await execFileAsync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', infoPlist], {
        timeout: 1500
      });
      const id = stdout.trim();
      if (id) return id;
    } catch {
      // Fall through to default bundle id
    }
  }
  return 'com.htmlreviewbridge.app';
}

export function getCurrentBuildFingerprint(appVersion: string): string {
  try {
    const st = statSync(process.execPath);
    return `${appVersion}:${process.execPath}:${Math.round(st.mtimeMs)}:${st.size}`;
  } catch {
    return `${appVersion}:${process.execPath}`;
  }
}

function resolveCurrentMacAppBundlePath(): string | null {
  const macosDir = path.dirname(process.execPath);
  const contentsDir = path.dirname(macosDir);
  const appDir = path.dirname(contentsDir);
  if (appDir.endsWith('.app') && existsSync(appDir)) {
    return appDir;
  }
  return null;
}

export const REQUEST_SCREEN_PERMISSION_ARG = '--request-screen-permission';

/**
 * Triggers a lightweight 1x1 screen capture probe so macOS registers the current
 * app binary in System Settings -> Privacy & Security -> Screen & System Audio Recording
 * (and displays the native authorization prompt if status is not-determined).
 */
export async function requestScreenPermissionRegistration(): Promise<void> {
  if (process.platform !== 'darwin') return;
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1, height: 1 }
    });
    if (sources.some((s) => s.thumbnail.getSize().width > 0 && s.thumbnail.getSize().height > 0)) {
      lastScreenCaptureSucceeded = true;
    }
  } catch {
    // Expected when macOS denies or presents the native Screen Recording prompt
  }
}

/**
 * Safely resets stale macOS TCC ScreenCapture approval AFTER the current app exits.
 * Running `tccutil reset ScreenCapture <bundleId>` while the app itself is still alive
 * causes macOS `tccd` to SIGKILL the Electron Renderer process (leaving a blank white window).
 * Spawning a detached helper that waits for exit -> runs tccutil -> relaunches the app with
 * `--request-screen-permission` ensures the relaunched binary probes Screen Recording first
 * (re-registering itself in System Settings) before opening Privacy & Security.
 */
export async function scheduleDetachedPermissionResetAndRelaunch(): Promise<{
  scheduled: boolean;
  bundleId: string;
  shouldExitNow: boolean;
}> {
  if (process.platform !== 'darwin') {
    return { scheduled: false, bundleId: '', shouldExitNow: false };
  }
  lastScreenCaptureSucceeded = false;
  const bundleId = await resolveCurrentMacBundleId();
  const appBundlePath = resolveCurrentMacAppBundlePath();

  const script = [
    'sleep 0.5',
    '/usr/bin/tccutil reset ScreenCapture "$1" >/dev/null 2>&1 || true',
    'sleep 0.25',
    'if [ -n "$2" ] && [ -d "$2" ]; then',
    `  /usr/bin/open -a "$2" --args ${REQUEST_SCREEN_PERMISSION_ARG} >/dev/null 2>&1 || true`,
    'else',
    '  /usr/bin/open "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture" >/dev/null 2>&1 || true',
    'fi'
  ].join('\n');

  const child = spawn('/bin/sh', ['-c', script, 'hrb-tcc-reset', bundleId, appBundlePath ?? ''], {
    detached: true,
    stdio: 'ignore'
  });
  child.unref();

  return { scheduled: true, bundleId, shouldExitNow: Boolean(appBundlePath) };
}

export async function captureActiveDisplaySnapshot(): Promise<ActiveSnapshot> {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { width, height } = display.size;
  const scaleFactor = display.scaleFactor || 1;
  const frontWinPromise = getFrontmostWindowInfo(cursor.x, cursor.y);

  try {
    const [sources, frontWin] = await Promise.all([
      desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(width * scaleFactor),
          height: Math.round(height * scaleFactor)
        }
      }),
      frontWinPromise
    ]);

    const matched =
      sources.find((s) => s.display_id === String(display.id)) ??
      sources[0];

    if (matched) {
      const size = matched.thumbnail.getSize();
      if (size.width > 0 && size.height > 0) {
        lastScreenCaptureSucceeded = true;
        return {
          displayId: display.id,
          displayBounds: { ...display.bounds },
          scaleFactor,
          dataUrl: matched.thumbnail.toDataURL(),
          imageWidth: size.width,
          imageHeight: size.height,
          windowTitleHint: frontWin.title,
          windowBounds: frontWin.bounds
        };
      }
    }
  } catch {
    // Fall through to live transparent overlay without frozen screenshot
  }

  const frontWin = await frontWinPromise;
  return {
    displayId: display.id,
    displayBounds: { ...display.bounds },
    scaleFactor,
    dataUrl: '',
    imageWidth: 0,
    imageHeight: 0,
    windowTitleHint: frontWin.title,
    windowBounds: frontWin.bounds
  };
}

/**
 * Crops a context-padded PNG region from the display snapshot, accurately accounting for HiDPI scaling.
 */
export function cropSnapshotWithContext(
  snapshot: ActiveSnapshot,
  selectionDipRect: Rect
): { pngBuffer: Buffer | null; contextCropRect: Rect; highlightNormalizedRect: Rect; width: number; height: number } {
  const pad = Math.min(180, Math.max(64, Math.round(Math.max(selectionDipRect.width, selectionDipRect.height) * 0.25)));
  const cropX = Math.max(0, Math.round(selectionDipRect.x - pad));
  const cropY = Math.max(0, Math.round(selectionDipRect.y - pad));
  const cropRight = Math.min(snapshot.displayBounds.width, Math.round(selectionDipRect.x + selectionDipRect.width + pad));
  const cropBottom = Math.min(snapshot.displayBounds.height, Math.round(selectionDipRect.y + selectionDipRect.height + pad));
  const cropW = Math.max(16, cropRight - cropX);
  const cropH = Math.max(16, cropBottom - cropY);

  const highlightNormalizedRect = {
    x: (selectionDipRect.x - cropX) / cropW,
    y: (selectionDipRect.y - cropY) / cropH,
    width: selectionDipRect.width / cropW,
    height: selectionDipRect.height / cropH
  };

  if (!snapshot.dataUrl) {
    return {
      pngBuffer: null,
      contextCropRect: { x: cropX, y: cropY, width: cropW, height: cropH },
      highlightNormalizedRect,
      width: cropW,
      height: cropH
    };
  }

  const img = nativeImage.createFromDataURL(snapshot.dataUrl);
  const imgSize = img.getSize();
  if (imgSize.width === 0 || imgSize.height === 0) {
    return {
      pngBuffer: null,
      contextCropRect: { x: cropX, y: cropY, width: cropW, height: cropH },
      highlightNormalizedRect,
      width: cropW,
      height: cropH
    };
  }

  const sx = imgSize.width / Math.max(1, snapshot.displayBounds.width);
  const sy = imgSize.height / Math.max(1, snapshot.displayBounds.height);

  const pxRect = {
    x: Math.max(0, Math.round(cropX * sx)),
    y: Math.max(0, Math.round(cropY * sy)),
    width: Math.min(imgSize.width - Math.round(cropX * sx), Math.max(16, Math.round(cropW * sx))),
    height: Math.min(imgSize.height - Math.round(cropY * sy), Math.max(16, Math.round(cropH * sy)))
  };

  const cropped = img.crop(pxRect);
  const croppedSize = cropped.getSize();

  return {
    pngBuffer: cropped.toPNG(),
    contextCropRect: { x: cropX, y: cropY, width: cropW, height: cropH },
    highlightNormalizedRect,
    width: croppedSize.width,
    height: croppedSize.height
  };
}

export function createOverlayWindow(preloadPath: string, rendererUrl: string, displayBounds: Rect): BrowserWindow {
  const win = new BrowserWindow({
    x: displayBounds.x,
    y: displayBounds.y,
    width: displayBounds.width,
    height: displayBounds.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    fullscreenable: false,
    enableLargerThanScreen: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });

  // Prevent infinite self-capture loop when capturing screen
  win.setContentProtection(true);
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });
  void win.loadURL(`${rendererUrl}#overlay`);
  return win;
}

export function getPreloadPath(mainDir: string): string {
  return path.join(mainDir, '../preload/index.cjs');
}
