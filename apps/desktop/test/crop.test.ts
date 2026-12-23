import type { Rect } from '@html-review-bridge/core';
import type { NativeImage } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { cropSnapshotWithContext } from '../src/main/crop.js';

const displayBounds = { x: -1440, y: 0, width: 1440, height: 900 };

describe('screen comment context crop', () => {
  it('crops the cached Retina thumbnail once around the padded union and keeps drawing order', () => {
    const png = Buffer.from('synthetic crop');
    const crop = vi.fn(({ width, height }: Rect) => ({
      getSize: () => ({ width, height }),
      toPNG: () => png
    }));
    const thumbnail = { getSize: () => ({ width: 2880, height: 1800 }), crop } as unknown as NativeImage;
    const result = cropSnapshotWithContext({ displayBounds, thumbnail }, [
      { x: 600, y: 330, width: 80, height: 50 },
      { x: 280, y: 180, width: 20, height: 30 },
      { x: 300, y: 200, width: 60, height: 40 }
    ]);
    expect(crop).toHaveBeenCalledTimes(1);
    expect(crop).toHaveBeenCalledWith({ x: 360, y: 160, width: 1200, height: 800 });
    expect(result.pngBuffer).toBe(png);
    expect(result.width).toBe(1200);
    expect(result.height).toBe(800);
    expect(result.contextCropRect).toEqual({ x: 180, y: 80, width: 600, height: 400 });
    expect(result.highlightNormalizedRects).toEqual([
      { x: 420 / 600, y: 250 / 400, width: 80 / 600, height: 50 / 400 },
      { x: 100 / 600, y: 100 / 400, width: 20 / 600, height: 30 / 400 },
      { x: 0.2, y: 0.3, width: 0.1, height: 0.1 }
    ]);
    expect(result.highlightNormalizedRect).toEqual(result.highlightNormalizedRects[0]);
  });

  it('keeps the original single-area padding and geometry without screen recording access', () => {
    const result = cropSnapshotWithContext({ displayBounds, thumbnail: null }, [
      { x: 100, y: 100, width: 32, height: 16 }
    ]);
    expect(result.pngBuffer).toBeNull();
    expect(result.contextCropRect).toEqual({ x: 36, y: 36, width: 160, height: 144 });
    expect(result.highlightNormalizedRect).toEqual({ x: 0.4, y: 64 / 144, width: 0.2, height: 16 / 144 });
  });

  it('clips selections and padding at opposite display edges', () => {
    const result = cropSnapshotWithContext({ displayBounds, thumbnail: null }, [
      { x: -5, y: -20, width: 149, height: 110 },
      { x: 1296, y: 810, width: 150, height: 100 }
    ]);
    expect(result.contextCropRect).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
    expect(result.selectionRects[1]).toEqual({ x: 1296, y: 810, width: 144, height: 90 });
    expect(result.highlightNormalizedRects).toEqual([
      { x: 0, y: 0, width: 0.1, height: 0.1 },
      { x: 0.9, y: 0.9, width: 0.1, height: 0.1 }
    ]);
  });

  it('rejects selections with no visible area', () => {
    const source = { displayBounds, thumbnail: null };
    expect(() => cropSnapshotWithContext(source, [])).toThrow(RangeError);
    expect(() => cropSnapshotWithContext(source, [{ x: -25, y: 0, width: 10, height: 10 }])).toThrow(RangeError);
  });
});
