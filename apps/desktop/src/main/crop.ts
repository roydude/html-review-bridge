import type { Rect } from '@html-review-bridge/core';
import type { NativeImage } from 'electron';

interface CropSource {
  displayBounds: Rect;
  thumbnail: NativeImage | null;
}

// Overlay coordinates are local to the display, even if its desktop origin is negative.
function clipSelection(rect: Rect, display: Rect): Rect {
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);
  const width = Math.min(display.width, rect.x + rect.width) - x;
  const height = Math.min(display.height, rect.y + rect.height) - y;
  if (!(width > 0 && height > 0)) throw new RangeError('Selection must intersect the display');
  return { x, y, width, height };
}

export function cropSnapshotWithContext({ displayBounds, thumbnail }: CropSource, selections: Rect[]) {
  if (!selections.length) throw new RangeError('At least one selection is required');
  const selectionRects = selections.map((rect) => clipSelection(rect, displayBounds));
  let left = displayBounds.width;
  let top = displayBounds.height;
  let right = 0;
  let bottom = 0;
  for (const rect of selectionRects) {
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }

  const pad = Math.min(180, Math.max(64, Math.round(Math.max(right - left, bottom - top) * 0.25)));
  const x = Math.max(0, Math.round(left - pad));
  const y = Math.max(0, Math.round(top - pad));
  const width = Math.min(displayBounds.width, Math.round(right + pad)) - x;
  const height = Math.min(displayBounds.height, Math.round(bottom + pad)) - y;
  const highlightNormalizedRects = selectionRects.map((rect) => ({
    x: (rect.x - x) / width,
    y: (rect.y - y) / height,
    width: rect.width / width,
    height: rect.height / height
  }));
  const context = {
    selectionRects,
    contextCropRect: { x, y, width, height },
    highlightNormalizedRect: highlightNormalizedRects[0],
    highlightNormalizedRects
  };

  const size = thumbnail?.getSize();
  if (!thumbnail || !size?.width || !size.height) {
    return { ...context, pngBuffer: null, width, height };
  }

  // Convert the padded edges once using the actual capture resolution (including HiDPI).
  const sx = size.width / displayBounds.width;
  const sy = size.height / displayBounds.height;
  const px = Math.round(x * sx);
  const py = Math.round(y * sy);
  const cropped = thumbnail.crop({
    x: px,
    y: py,
    width: Math.round((x + width) * sx) - px,
    height: Math.round((y + height) * sy) - py
  });
  return { ...context, pngBuffer: cropped.toPNG(), ...cropped.getSize() };
}
