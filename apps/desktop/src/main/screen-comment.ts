import { randomUUID } from 'node:crypto';
import type { CaptureAsset, CommentTag, Rect } from '@html-review-bridge/core';
import { layoutHint, linkCapturedFile } from './capture-context.js';
import { cropSnapshotWithContext } from './crop.js';
import { runLocalOcr } from './ocr.js';
import type { ActiveSnapshot } from './overlay.js';
import type { ReviewStore } from './store.js';

export interface ScreenCommentInput {
  selectionRect: Rect;
  selectionRects?: Rect[];
  body: string;
  tag: CommentTag;
  continueAnnotating: boolean;
  referenceImageDataUrls?: string[];
}

interface ScreenCommentActions {
  saveAttachments: (sessionId: string, commentId: string, urls?: string[]) => CaptureAsset[];
  watchSessionFile: (file: string) => void;
  closeOverlay: () => void;
  notifyHubUpdated: () => void;
}

export function saveScreenComment(
  store: ReviewStore, snapshot: ActiveSnapshot, input: ScreenCommentInput, actions: ScreenCommentActions
) {
  const selections = input.selectionRects?.length ? input.selectionRects : [input.selectionRect];
  const crop = cropSnapshotWithContext(snapshot, selections);
  const session = store.getActiveSession() ?? store.createScreenSession();
  const { page } = snapshot;
  const previousPath = session.canonicalPath;
  const relativePathHint = page.localFilePath ? linkCapturedFile(store, session, page.localFilePath) : null;
  if (!previousPath && session.canonicalPath) actions.watchSessionFile(session.canonicalPath);

  const id = `c_${randomUUID()}`;
  const pngName = crop.pngBuffer && store.saveCapturePng(session.id, id, crop.pngBuffer);
  const attachments = actions.saveAttachments(session.id, id, input.referenceImageDataUrls);
  const windowBounds = page.bounds ?? snapshot.windowBounds ?? null;
  const record = store.addComment(session.id, {
    id,
    captureSource: 'screen_overlay',
    targetType: 'area',
    status: 'open',
    tag: input.tag,
    body: input.body,
    documentHashAtCreation: session.contentHash,
    screenContext: {
      displayId: snapshot.displayId,
      displayBounds: snapshot.displayBounds,
      scaleFactor: snapshot.scaleFactor,
      selectionRect: crop.selectionRects[0],
      contextCropRect: crop.contextCropRect,
      highlightNormalizedRect: crop.highlightNormalizedRect,
      ...(crop.selectionRects.length > 1 && {
        selectionRects: crop.selectionRects,
        highlightNormalizedRects: crop.highlightNormalizedRects
      }),
      relativePathHint,
      pageUrl: page.pageUrl ?? null,
      windowTitleHint: page.title ?? snapshot.windowTitleHint ?? null,
      windowBounds,
      layoutHint: layoutHint(windowBounds ?? snapshot.displayBounds),
      ocr: null
    },
    capture: pngName
      ? { contextPngPath: pngName, width: crop.width, height: crop.height }
      : attachments.shift() ?? null,
    attachments: attachments.length ? attachments : null
  });

  if (!input.continueAnnotating) actions.closeOverlay();
  if (pngName && store.getSettings().ocrEnabled) {
    // Let the save IPC return before even starting the native OCR helper.
    setImmediate(() => {
      void runLocalOcr(store.resolveCapturePath(session.id, pngName)).then((ocr) => {
        if (store.updateCommentOcr(id, pngName, ocr)) actions.notifyHubUpdated();
      }).catch(() => {
        // OCR is optional. An unavailable helper must not invalidate the saved comment.
      });
    });
  }
  return record;
}
