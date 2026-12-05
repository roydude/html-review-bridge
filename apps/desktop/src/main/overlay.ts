import { BrowserWindow, desktopCapturer, nativeImage, screen, systemPreferences } from 'electron';
import path from 'node:path';
import type { Rect } from '@html-review-bridge/core';

export interface ActiveSnapshot {
  displayId: number;
  displayBounds: Rect;
  scaleFactor: number;
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
}

export function getScreenPermissionStatus(): 'granted' | 'denied' | 'not-determined' | 'unknown' {
  if (process.platform !== 'darwin') return 'granted';
  const status = systemPreferences.getMediaAccessStatus('screen');
  if (status === 'granted' || status === 'denied' || status === 'not-determined') return status;
  return 'unknown';
}

export async function captureActiveDisplaySnapshot(): Promise<ActiveSnapshot | null> {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { width, height } = display.size;
  const scaleFactor = display.scaleFactor || 1;

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(width * scaleFactor),
      height: Math.round(height * scaleFactor)
    }
  });

  const matched =
    sources.find((s) => s.display_id === String(display.id)) ??
    sources[0];

  if (!matched) return null;

  const size = matched.thumbnail.getSize();
  return {
    displayId: display.id,
    displayBounds: { ...display.bounds },
    scaleFactor,
    dataUrl: matched.thumbnail.toDataURL(),
    imageWidth: size.width,
    imageHeight: size.height
  };
}

/**
 * Crops a context-padded PNG region from the display snapshot, accurately accounting for HiDPI scaling.
 */
export function cropSnapshotWithContext(
  snapshot: ActiveSnapshot,
  selectionDipRect: Rect
): { pngBuffer: Buffer; contextCropRect: Rect; highlightNormalizedRect: Rect; width: number; height: number } {
  const img = nativeImage.createFromDataURL(snapshot.dataUrl);
  const imgSize = img.getSize();
  const sx = imgSize.width / Math.max(1, snapshot.displayBounds.width);
  const sy = imgSize.height / Math.max(1, snapshot.displayBounds.height);

  const pad = Math.min(180, Math.max(64, Math.round(Math.max(selectionDipRect.width, selectionDipRect.height) * 0.25)));
  const cropX = Math.max(0, Math.round(selectionDipRect.x - pad));
  const cropY = Math.max(0, Math.round(selectionDipRect.y - pad));
  const cropRight = Math.min(snapshot.displayBounds.width, Math.round(selectionDipRect.x + selectionDipRect.width + pad));
  const cropBottom = Math.min(snapshot.displayBounds.height, Math.round(selectionDipRect.y + selectionDipRect.height + pad));
  const cropW = Math.max(16, cropRight - cropX);
  const cropH = Math.max(16, cropBottom - cropY);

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
    highlightNormalizedRect: {
      x: (selectionDipRect.x - cropX) / cropW,
      y: (selectionDipRect.y - cropY) / cropH,
      width: selectionDipRect.width / cropW,
      height: selectionDipRect.height / cropH
    },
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
  void win.loadURL(`${rendererUrl}#overlay`);
  return win;
}

export function getPreloadPath(mainDir: string): string {
  return path.join(mainDir, '../preload/index.cjs');
}
