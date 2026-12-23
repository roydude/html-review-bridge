import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  FolderOpen,
  Globe,
  GripHorizontal,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Keyboard,
  LocateFixed,
  MessageSquarePlus,
  MessageSquareText,
  Minus,
  Moon,
  PackageOpen,
  Pencil,
  Power,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import type { AppLanguage, CommentRecord, ExportBundle, Rect } from '@html-review-bridge/core';
import orcaIconUrl from './assets/orca-icon.png';
import type { CapturePreviewResult, DesktopState, HubMode, LaunchAtLoginState, SnapshotPayload, SubmitKeyMode } from './global.d.js';
import type { OpenHtmlResult } from '../main/viewer.js';
import { OrcaTarget } from './AgentIcon.js';
import { getCopy, type RendererCopy } from './i18n.js';
import { formatShortcutLabel, IS_MAC, parseShortcutTokens } from './shortcut.js';
import { ViewerBar } from './ViewerBar.js';

/** Official Orca app icon */
function OrcaIcon({ size = 18 }: { size?: number }) {
  return (
    <img
      src={orcaIconUrl}
      alt="Orca"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size, borderRadius: 4, display: 'block', objectFit: 'contain' }}
    />
  );
}

type DropState = 'idle' | 'over' | 'accepted' | 'rejected';

/** A small window with a pen, shown while a file is dragged over the hub: dropping it opens the file for review. */
function DropZone({ label }: { label: string }) {
  return (
    <div className="drop-zone" role="img" aria-label={label}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <g className="drop-window">
          <rect x="2.5" y="3" width="19" height="17.5" rx="2.25" />
          <path d="M2.5 7.5h19M5.3 5.25h.01M7.4 5.25h.01M9.5 5.25h.01" />
          <path d="M6.25 11.5h5" />
          <path className="drop-line" pathLength={1} d="M6.25 16.25h7" />
        </g>
        <g className="drop-pen">
          <path
            transform="translate(-4.9 -1.8) scale(0.85)"
            d="M21.378 15.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"
          />
        </g>
      </svg>
    </div>
  );
}

function isSubmitKeyEvent(e: React.KeyboardEvent, submitKey: SubmitKeyMode): boolean {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return false;
  if (submitKey === 'enter') {
    return !e.shiftKey && !e.metaKey && !e.ctrlKey;
  }
  return e.metaKey || e.ctrlKey;
}

function readFilesAsDataUrls(files: FileList | File[]): Promise<string[]> {
  const list = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 4);
  return Promise.all(
    list.map(
      (file) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        })
    )
  ).then((arr) => arr.filter((s) => s.startsWith('data:image/')));
}

async function extractPastedImages(e: React.ClipboardEvent): Promise<string[]> {
  const items = Array.from(e.clipboardData?.items ?? []);
  const imageFiles: File[] = [];
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) imageFiles.push(f);
    }
  }
  if (imageFiles.length === 0) return [];
  return readFilesAsDataUrls(imageFiles);
}

function getCapturedDimensions(c: CommentRecord): { width: number; height: number; isWindow: boolean } | null {
  if (c.domGeometry?.viewport?.width && c.domGeometry?.viewport?.height) {
    return {
      width: Math.round(c.domGeometry.viewport.width),
      height: Math.round(c.domGeometry.viewport.height),
      isWindow: true
    };
  }
  if (c.screenContext?.windowBounds?.width && c.screenContext?.windowBounds?.height) {
    return {
      width: Math.round(c.screenContext.windowBounds.width),
      height: Math.round(c.screenContext.windowBounds.height),
      isWindow: true
    };
  }
  if (c.screenContext?.displayBounds?.width && c.screenContext?.displayBounds?.height) {
    return {
      width: Math.round(c.screenContext.displayBounds.width),
      height: Math.round(c.screenContext.displayBounds.height),
      isWindow: false
    };
  }
  return null;
}

function formatPermission(
  status: DesktopState['screenPermission'] | undefined,
  copy: RendererCopy
): { label: string; cls: string } {
  if (status === 'granted') return { label: copy.permission.granted, cls: 'badge-emerald' };
  if (status === 'denied') return { label: copy.permission.denied, cls: 'badge-coral' };
  if (status === 'not-determined') return { label: copy.permission.notDetermined, cls: 'badge-amber' };
  return { label: copy.permission.unknown, cls: 'badge-cobalt' };
}

function eventToAccelerator(e: React.KeyboardEvent): string | null {
  const modifiers: string[] = [];
  if (e.metaKey && IS_MAC) modifiers.push('Command');
  else if (e.ctrlKey) modifiers.push('Control');
  if (e.metaKey && !IS_MAC) modifiers.push('Super');
  if (e.altKey) modifiers.push('Alt');
  if (e.shiftKey) modifiers.push('Shift');

  const rawKey = e.key;
  if (['Meta', 'Control', 'Shift', 'Alt'].includes(rawKey)) return null;
  if (modifiers.length === 0) return null;

  let keyName = rawKey;
  if (rawKey === ' ') keyName = 'Space';
  else if (rawKey.length === 1) keyName = rawKey.toUpperCase();
  return [...modifiers, keyName].join('+');
}

function getComposerPosition(areas: Rect[]) {
  const last = areas[areas.length - 1];
  const gap = 12;
  const width = 348 + gap;
  const right = last.x + last.width + gap;
  const preferred = {
    x: right + width <= window.innerWidth ? right : Math.max(16, last.x - width),
    y: Math.min(Math.max(112, last.y), window.innerHeight - 260)
  };
  if (areas.length === 1) return preferred;

  // Leave room for the attachment strip and for the controls above each box.
  const height = 280;
  const controls = 28;
  const maxX = window.innerWidth - width;
  const maxY = window.innerHeight - height;
  const positions = [
    { x: preferred.x, y: Math.min(preferred.y, maxY) },
    { x: Math.min(last.x, maxX), y: last.y + last.height + gap },
    { x: Math.min(last.x, maxX), y: last.y - height - controls },
    { x: maxX, y: maxY }, { x: gap, y: maxY },
    { x: maxX, y: 56 }, { x: gap, y: 56 }
  ];
  return positions.find(({ x, y }) =>
    y >= 56 && y <= maxY && areas.every((r) =>
      x + width <= r.x || x >= r.x + r.width + gap || y + height + controls <= r.y || y >= r.y + r.height + gap
    )
  ) ?? positions[0];
}

function OverlayView() {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [lang, setLang] = useState<AppLanguage>('en');
  const [submitKey, setSubmitKey] = useState<SubmitKeyMode>('enter');
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [selections, setSelections] = useState<Rect[]>([]);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [addingArea, setAddingArea] = useState(false);
  const addingToSelection = addingArea || (selections.length > 0 && !!draft);
  const composerOpen = selections.length > 0 && !addingToSelection;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [composerPos, setComposerPos] = useState<{ x: number; y: number }>({ x: 80, y: 120 });
  const [popoverDragging, setPopoverDragging] = useState(false);
  const popoverDragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [body, setBody] = useState('');
  const [refImages, setRefImages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const t = getCopy(lang);

  useEffect(() => {
    void window.hrb.getSnapshot().then(setSnapshot);
    const syncState = () => {
      void window.hrb.getState().then((s) => {
        setLang(s.settings.language ?? 'en');
        setSubmitKey(s.settings.submitKey ?? 'enter');
        document.documentElement.lang = s.settings.language ?? 'en';
        document.documentElement.setAttribute('data-hud-theme', s.settings.theme);
      });
    };
    syncState();
    return window.hrb.onStateUpdated(syncState);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDragStart(null);
        setDraft(null);
        if (addingToSelection) {
          setAddingArea(false);
        } else if (composerOpen) {
          setSelections([]);
          setRefImages([]);
        } else {
          void window.hrb.closeOverlay();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composerOpen, addingToSelection]);

  useEffect(() => {
    if (!popoverDragging) return;
    const onMove = (e: MouseEvent) => {
      const nextX = Math.min(Math.max(12, e.clientX - popoverDragOffset.current.dx), window.innerWidth - 360);
      const nextY = Math.min(Math.max(56, e.clientY - popoverDragOffset.current.dy), window.innerHeight - 190);
      setComposerPos({ x: nextX, y: nextY });
    };
    const onUp = () => setPopoverDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [popoverDragging]);

  const handleSave = async (continueAnnotating: boolean) => {
    if (!selections.length || !body.trim() || saving) return;
    setSaving(true);
    await window.hrb.saveScreenComment({
      selectionRect: selections[0],
      selectionRects: selections.length > 1 ? selections : undefined,
      body: body.trim(),
      continueAnnotating,
      referenceImageDataUrls: refImages.length > 0 ? refImages : undefined
    });
    setSaving(false);
    setBody('');
    setRefImages([]);
    setSelections([]);
  };

  return (
    <div
      className="overlay-root"
      onMouseDown={(e) => {
        if (saving || e.button !== 0) return;
        e.preventDefault();
        setDragStart({ x: e.clientX, y: e.clientY });
      }}
      onMouseMove={(e) => {
        if (!dragStart) return;
        const x = Math.min(dragStart.x, e.clientX);
        const y = Math.min(dragStart.y, e.clientY);
        const width = Math.abs(e.clientX - dragStart.x);
        const height = Math.abs(e.clientY - dragStart.y);
        if (composerOpen && Math.hypot(width, height) <= 6) return;
        setDraft({ x, y, width, height });
      }}
      onMouseUp={(e) => {
        if (!dragStart) return;
        setDragStart(null);
        setDraft(null);
        const endX = Math.max(0, Math.min(e.clientX, window.innerWidth));
        const endY = Math.max(0, Math.min(e.clientY, window.innerHeight));
        const dx = Math.abs(endX - dragStart.x);
        const dy = Math.abs(endY - dragStart.y);
        const clicked = Math.hypot(dx, dy) <= 6;
        // An ordinary click outside the composer must not add an accidental box.
        if (clicked && selections.length && !addingArea) return;
        const width = Math.min(window.innerWidth, clicked ? 120 : Math.max(16, dx));
        const height = Math.min(window.innerHeight, clicked ? 60 : Math.max(16, dy));
        const finalRect = {
          x: Math.min(window.innerWidth - width, clicked ? Math.max(0, endX - 60) : Math.min(dragStart.x, endX)),
          y: Math.min(window.innerHeight - height, clicked ? Math.max(0, endY - 30) : Math.min(dragStart.y, endY)),
          width,
          height
        };
        const next = [...selections, finalRect];
        setSelections(next);
        setAddingArea(false);
        setComposerPos(getComposerPosition(next));
      }}
    >
      {snapshot?.dataUrl && <img className="overlay-bg" src={snapshot.dataUrl} alt={t.overlay.snapshotAlt} draggable={false} />}

      <div className="overlay-capsule glass-surface" hidden={!!snapshot?.dataUrl && composerOpen && selections.length > 1}>
        <span className="badge badge-coral">{t.overlay.modeBadge}</span>
        <span>{addingToSelection ? t.overlay.addAreaGuide : t.overlay.guide}</span>
        {snapshot && !snapshot.dataUrl && (
          <button
            type="button"
            className="btn btn-cobalt"
            style={{ padding: '3px 9px', fontSize: 11 }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => void window.hrb.resetScreenPermission({ fromOverlay: true })}
          >
            {t.overlay.grantPermissionBtn}
          </button>
        )}
      </div>

      {[...selections, ...(draft ? [draft] : [])].map((selection, index) => (
        <div
          key={index}
          className="selection-rect"
          style={{ left: selection.x, top: selection.y, width: selection.width, height: selection.height }}
        >
          {selections.length > 1 && selection !== draft ? (
            <div
              className="selection-controls"
              style={{ top: selection.y >= 28 ? -28 : 2, left: Math.min(-2, window.innerWidth - selection.x - 60) }}
            >
              <span>{index + 1}</span>
              <button
                type="button"
                aria-label={t.overlay.removeArea(index + 1)}
                title={t.overlay.removeArea(index + 1)}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setSelections((prev) => prev.filter((_, i) => i !== index));
                  textareaRef.current?.focus();
                }}
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
          ) : (
            <span className="selection-size">
              {Math.round(selection.width)} x {Math.round(selection.height)}
            </span>
          )}
        </div>
      ))}

      {composerOpen && (
        <div
          className="composer-card glass-surface"
          style={{ left: composerPos.x, top: composerPos.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            className={`composer-drag-handle ${popoverDragging ? 'dragging' : ''}`}
            title={t.overlay.dragToMoveTooltip}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              popoverDragOffset.current = { dx: e.clientX - composerPos.x, dy: e.clientY - composerPos.y };
              setPopoverDragging(true);
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <GripHorizontal size={14} style={{ color: 'var(--hud-text-3)' }} />
              <span className="badge badge-coral" title={t.overlay.ocrHint}>{t.overlay.areaCommentBadge}</span>
            </div>
            <button
              type="button"
              className="btn add-area"
              disabled={saving}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setAddingArea(true)}
            >
              {t.overlay.addArea}
            </button>
          </div>

          <textarea
            autoFocus
            ref={textareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t.overlay.placeholder}
            onPaste={async (e) => {
              const imgs = await extractPastedImages(e);
              if (imgs.length > 0) {
                e.preventDefault();
                setRefImages((prev) => [...prev, ...imgs].slice(0, 4));
              }
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (isSubmitKeyEvent(e, submitKey)) {
                e.preventDefault();
                void handleSave(false);
              } else if (submitKey === 'enter' && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSave(true);
              } else if (submitKey === 'mod_enter' && e.shiftKey && e.key === 'Enter') {
                e.preventDefault();
                void handleSave(true);
              }
            }}
          />

          {refImages.length > 0 && (
            <div className="attach-strip">
              {refImages.map((src, idx) => (
                <div key={idx} className="attach-thumb">
                  <img src={src} alt="Attachment" />
                  <button
                    type="button"
                    className="attach-remove"
                    aria-label="Remove attachment"
                    onClick={() => setRefImages((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSelections([]);
                  setRefImages([]);
                }}
              >
                {t.overlay.cancel}
              </button>
              <button
                type="button"
                className="icon-btn sm"
                data-tooltip={t.overlay.attachImageTooltip}
                data-tooltip-align="left"
                aria-label={t.overlay.attachImageTooltip}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={13} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={async (e) => {
                  if (e.target.files?.length) {
                    const imgs = await readFilesAsDataUrls(e.target.files);
                    if (imgs.length > 0) setRefImages((prev) => [...prev, ...imgs].slice(0, 4));
                    e.target.value = '';
                  }
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn" disabled={saving} onClick={() => void handleSave(true)}>
                {t.overlay.saveAndContinue}
              </button>
              <button type="button" className="btn btn-coral" disabled={saving} onClick={() => void handleSave(false)}>
                {saving ? t.overlay.saving : t.overlay.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CropImage({ src, comment, copy }: { src: string; comment: CommentRecord; copy: RendererCopy }) {
  // The first reference can be promoted to primary if no screenshot was available.
  const isReference = comment.capture?.contextPngPath.startsWith(`${comment.id}-ref-`);
  const context = isReference ? null : comment.screenContext;
  const highlights = context?.highlightNormalizedRects?.length
    ? context.highlightNormalizedRects
    : context?.highlightNormalizedRect ? [context.highlightNormalizedRect] : [];

  return (
    <div className="crop-image">
      <img src={src} alt={`#${comment.number} ${isReference ? copy.overlay.referenceAlt : copy.overlay.snapshotAlt}`} />
      {highlights.map((rect, index) => (
        <div
          key={index}
          className="crop-highlight-box"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`
          }}
        />
      ))}
    </div>
  );
}

function CommentCropThumbnail({
  comment,
  copy,
  onOpenLightbox
}: {
  comment: CommentRecord;
  copy: RendererCopy;
  onOpenLightbox: (dataUrl: string, isCapture: boolean) => void;
}) {
  const [preview, setPreview] = useState<CapturePreviewResult | null>(null);
  const hasAnyImage = Boolean(comment.capture || (comment.attachments && comment.attachments.length > 0));

  useEffect(() => {
    if (!hasAnyImage || comment.status === 'resolved') return;
    let alive = true;
    void window.hrb.getCaptureDataUrl(comment.id).then((res) => {
      if (alive) setPreview(res);
    });
    return () => {
      alive = false;
    };
  }, [comment.id, comment.updatedAt, comment.status, hasAnyImage]);

  if (!hasAnyImage || comment.status === 'resolved' || !preview) return null;
  const primary = preview.primaryDataUrl;
  const extras = preview.attachmentDataUrls;

  return (
    <>
      {primary && (
        <div
          className="crop-preview-wrap"
          onClick={() => onOpenLightbox(primary, true)}
          title={copy.hub.zoomCropHint}
        >
          <CropImage src={primary} comment={comment} copy={copy} />
          <span className="crop-zoom-hint">{copy.hub.zoomCropHint}</span>
        </div>
      )}
      {extras.length > 0 && (
        <div className="attach-strip" style={{ marginBottom: 7 }}>
          {extras.map((src, i) => (
            <div
              key={i}
              className="attach-thumb"
              style={{ cursor: 'zoom-in' }}
              onClick={() => onOpenLightbox(src, false)}
            >
              <img src={src} alt={`Reference ${i + 1}`} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function FloatingHub() {
  const [state, setState] = useState<DesktopState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'open' | 'sent' | 'resolved'>('all');
  const [preview, setPreview] = useState<{ bundle?: ExportBundle } | null>(null);
  const previewOpen = preview !== null;
  const exportPreview = preview?.bundle;
  const [exportTab, setExportTab] = useState<'orca' | 'bundle'>('orca');
  const [orcaAgents, setOrcaAgents] = useState<Array<{ orcaSessionId: string; kind: 'chat' | 'terminal'; terminalHandle?: string | null; agent: string; state: string; repo: string; workspace: string; title: string }>>([]);
  const [orcaAvailable, setOrcaAvailable] = useState<boolean | null>(null);
  const [selectedOrcaId, setSelectedOrcaId] = useState('');
  const [orcaMenuOpen, setOrcaMenuOpen] = useState(false);
  const orcaMenuRef = useRef<HTMLDivElement | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [sending, setSending] = useState(false);

  // Capture-free inline note composer state
  const [textNoteOpen, setTextNoteOpen] = useState(false);
  const [textNoteBody, setTextNoteBody] = useState('');
  const [textNoteImages, setTextNoteImages] = useState<string[]>([]);
  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline comment edit state (#3)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editNewImages, setEditNewImages] = useState<string[]>([]);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  // Lightbox crop comparison & hub drag state
  const [lightbox, setLightbox] = useState<{ dataUrl: string; comment: CommentRecord; isCapture: boolean } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hubDragging, setHubDragging] = useState(false);
  const [dropState, setDropState] = useState<DropState>('idle');

  const lang: AppLanguage = state?.settings.language ?? 'en';
  const hubMode: HubMode = state?.settings.hubMode ?? 'floating';
  const submitKey: SubmitKeyMode = state?.settings.submitKey ?? 'enter';
  const isDocked = hubMode === 'docked-right';
  const t = getCopy(lang);

  const dragInFlight = useRef(false);
  const hubRootRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const finishHubDrag = () => {
    if (activePointerId.current !== null && hubRootRef.current?.hasPointerCapture(activePointerId.current)) {
      try {
        hubRootRef.current.releasePointerCapture(activePointerId.current);
      } catch {
        // Ignore if already released
      }
    }
    activePointerId.current = null;
    setHubDragging(false);
    dragInFlight.current = false;
    void window.hrb.dragHubEnd();
  };

  useEffect(() => {
    if (!hubDragging) return;
    const onMove = (e: PointerEvent) => {
      // Safety guard: if primary button was released anywhere, stop dragging immediately
      if ((e.buttons & 1) === 0) {
        finishHubDrag();
        return;
      }
      if (dragInFlight.current) return;
      dragInFlight.current = true;
      void window.hrb.dragHubMove().finally(() => {
        dragInFlight.current = false;
      });
    };
    const onUp = () => finishHubDrag();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [hubDragging]);

  useEffect(() => {
    if (!orcaMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (orcaMenuRef.current && !orcaMenuRef.current.contains(e.target as Node)) {
        setOrcaMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOrcaMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [orcaMenuOpen]);

  useEffect(() => {
    if (!exportPreview || exportTab !== 'orca') {
      setOrcaMenuOpen(false);
    }
  }, [exportPreview, exportTab]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || drawerOpen) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    try {
      hubRootRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Fallback to window listeners
    }
    setHubDragging(true);
    void window.hrb.dragHubStart();
  };

  const handleSurfaceEnter = () => {
    void window.hrb.setIgnoreMouseEvents(false);
  };

  const handleSurfaceLeave = () => {
    if (!drawerOpen && !hubDragging) {
      void window.hrb.setIgnoreMouseEvents(true);
    }
  };

  const loadOrcaAgents = async (preferredId?: string | null) => {
    const res = await window.hrb.listOrcaAgents();
    setOrcaAvailable(res.available);
    setOrcaAgents(res.agents);
    if (res.agents.length === 0) return false;
    const savedId = preferredId ?? state?.settings.lastOrcaSessionId ?? null;
    if (savedId && res.agents.some((a) => a.orcaSessionId === savedId)) {
      setSelectedOrcaId(savedId);
    } else if (!selectedOrcaId || !res.agents.some((a) => a.orcaSessionId === selectedOrcaId)) {
      setSelectedOrcaId(res.agents[0].orcaSessionId);
    }
    return true;
  };

  const toggleDrawer = (next: boolean) => {
    setDrawerOpen(next);
    void window.hrb.setHubExpanded(next);
  };

  const openSendPanel = async () => {
    setPreview({});
    setExportTab('orca');
    // Without an agent to send to, copying and saving are the only options left.
    if (!(await loadOrcaAgents())) setExportTab('bundle');
  };

  const drawerRequestRef = useRef<(view: 'list' | 'send' | 'close') => void>(() => {});
  drawerRequestRef.current = (view) => {
    if (view === 'send') void openSendPanel();
    else if (view === 'list') setPreview(null);
    toggleDrawer(view !== 'close');
  };

  const reload = async () => {
    const next = await window.hrb.getState();
    setState(next);
    document.documentElement.lang = next.settings.language ?? 'en';
    document.documentElement.setAttribute('data-hud-theme', next.settings.theme);
  };

  useEffect(() => {
    void window.hrb.setHubExpanded(false);
    void reload();
    const stopState = window.hrb.onStateUpdated(() => void reload());
    const stopDrawer = window.hrb.onDrawerRequest((view) => drawerRequestRef.current(view));
    return () => {
      stopState();
      stopDrawer();
    };
  }, []);

  // Refresh in-flight previews when background OCR arrives.
  useEffect(() => {
    if (!previewOpen) return;
    let active = true;
    void window.hrb.previewExport({ customNote }).then((next) => {
      if (active) setPreview(next ? { bundle: next } : null);
    });
    return () => { active = false; };
  }, [previewOpen, state?.comments, lang, customNote]);

  // The bar grows while a file is over it, so the main process has to accept drops on the larger area.
  const dropOpen = dropState !== 'idle';
  useEffect(() => {
    void window.hrb.setDropZoneOpen(dropOpen);
  }, [dropOpen]);

  useEffect(() => window.hrb.onDropLeft(() => setDropState((s) => (s === 'over' ? 'idle' : s))), []);

  useEffect(() => {
    if (dropState !== 'accepted' && dropState !== 'rejected') return;
    const timer = setTimeout(() => setDropState('idle'), 420);
    return () => clearTimeout(timer);
  }, [dropState]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const reportOpen = (res: OpenHtmlResult | null) => {
    if (res && !res.ok) flash(res.reason === 'not_html' ? t.hub.openNotHtmlFlash : t.hub.openMissingFlash);
  };

  const comments = state?.comments ?? [];
  const filtered = comments.filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'open') return c.status === 'open' || c.status === 'needs_reconfirm';
    return c.status === filter;
  });
  const activeCount = comments.filter((c) => c.status === 'open' || c.status === 'sent' || c.status === 'needs_reconfirm').length;
  const openCount = comments.filter((c) => c.status === 'open' || c.status === 'needs_reconfirm').length;
  const verifyCount = comments.filter((c) => c.status === 'sent').length;

  const startEditing = (c: CommentRecord) => {
    setEditingId(c.id);
    setEditBody(c.body);
    setEditNewImages([]);
  };

  const saveEdit = async () => {
    if (!editingId || !editBody.trim()) return;
    await window.hrb.updateComment(editingId, {
      body: editBody.trim(),
      referenceImageDataUrls: editNewImages.length > 0 ? editNewImages : undefined
    });
    setEditingId(null);
    setEditNewImages([]);
    flash(t.hub.commentUpdatedFlash);
  };

  return (
    <div
      ref={hubRootRef}
      className={`hub-root ${isDocked ? 'docked-right' : ''} ${dropOpen ? `drop-open drop-${dropState}` : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) setDropState('over');
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropState('idle');
      }}
      onDrop={async (e) => {
        const file = e.dataTransfer.files[0];
        setDropState(!file ? 'idle' : /\.html?$/i.test(file.name) ? 'accepted' : 'rejected');
        if (file) reportOpen(await window.hrb.openDroppedHtml(file));
      }}
    >
      {notice && !isDocked && (
        <div
          className="glass-surface hub-notice"
          onMouseEnter={handleSurfaceEnter}
          onMouseLeave={handleSurfaceLeave}
        >
          {notice}
        </div>
      )}

      {drawerOpen && (
        <section
          className={`drawer-shell glass-surface ${isDocked ? 'docked' : ''}`}
          onMouseEnter={handleSurfaceEnter}
        >
          <DropZone label={t.hub.dropHint} />
          {notice && isDocked && (
            <div
              style={{
                padding: '6px 12px',
                fontSize: 11.5,
                background: 'var(--cobalt)',
                color: '#fff',
                textAlign: 'center'
              }}
            >
              {notice}
            </div>
          )}

          <div className="drawer-head">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5 }}>{t.hub.title}</strong>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                {state?.extensionConnected && (
                  <span className="badge badge-cobalt">{t.hub.domConnectedBadge}</span>
                )}
                <button
                  type="button"
                  className={`icon-btn sm ${state?.updateInfo?.available ? 'cobalt' : ''}`}
                  data-tooltip={
                    state?.updateInfo?.available
                      ? `${t.hub.settingsTooltip} (v${state.updateInfo.latestVersion})`
                      : t.hub.settingsTooltip
                  }
                  data-tooltip-pos="bottom"
                  aria-label={t.hub.settingsTooltip}
                  onClick={() => void window.hrb.openSettings()}
                >
                  <Settings size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip={state?.settings.theme === 'dark' ? t.hub.lightModeTooltip : t.hub.darkModeTooltip}
                  data-tooltip-pos="bottom"
                  aria-label={t.hub.themeToggleAria}
                  onClick={async () => {
                    const nextTheme = state?.settings.theme === 'dark' ? 'light' : 'dark';
                    await window.hrb.updateSettings({ theme: nextTheme });
                    await reload();
                  }}
                >
                  {state?.settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip={t.hub.collapseDrawerTooltip}
                  data-tooltip-pos="bottom"
                  data-tooltip-align="right"
                  aria-label={t.hub.collapseDrawerAria}
                  onClick={() => toggleDrawer(false)}
                >
                  {isDocked ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                padding: '6px 9px',
                borderRadius: 9,
                background: 'var(--hud-chip-bg)',
                fontSize: 11.5
              }}
            >
              {state?.activeSession?.canonicalPath ? (
                <button
                  type="button"
                  className="file-link"
                  title={t.hub.openSessionFileTooltip}
                  onClick={async () => reportOpen(await window.hrb.openSessionFile())}
                >
                  {state.activeSession.relativePath || state.activeSession.title}
                </button>
              ) : (
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {state?.activeSession?.title || t.hub.noLinkedFile}
                </span>
              )}
              <button
                type="button"
                className="btn btn-inline-icon"
                style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
                title={t.hub.openHtmlTooltip}
                onClick={async () => reportOpen(await window.hrb.pickHtmlFile())}
              >
                <FolderOpen size={12} />
                <span>{t.hub.openHtmlBtn}</span>
              </button>
            </div>

            {/* #4 New Session (RefreshCw) far left | Filters center | #2 Add Comment (accent) far right */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip={t.hub.newSessionTooltip}
                  data-tooltip-pos="bottom"
                  data-tooltip-align="left"
                  aria-label={t.hub.newSessionAria}
                  onClick={async () => {
                    await window.hrb.newSession();
                    flash(t.hub.newSessionFlash);
                  }}
                >
                  <RefreshCw size={13} />
                </button>
                {(['all', 'open', 'sent', 'resolved'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn ${filter === f ? 'btn-cobalt' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => setFilter(f)}
                  >
                    {t.hub.filters[f]}
                    {f === 'sent' && verifyCount > 0 ? ` ${verifyCount}` : ''}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {activeCount > 0 && (
                  <button
                    type="button"
                    className="icon-btn sm"
                    data-tooltip={t.hub.resolveAllTooltip}
                    data-tooltip-pos="bottom"
                    aria-label={t.hub.resolveAllTooltip}
                    onClick={async () => {
                      const res = await window.hrb.resolveAllOpen();
                      flash(t.hub.resolveAllFlash(res.count));
                    }}
                  >
                    <CheckCheck size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className={`icon-btn sm ${textNoteOpen ? 'accent' : 'cobalt'}`}
                  data-tooltip={t.hub.addNoteTooltip}
                  data-tooltip-pos="bottom"
                  data-tooltip-align="right"
                  aria-label={t.hub.addNoteAria}
                  onClick={() => setTextNoteOpen((v) => !v)}
                >
                  <MessageSquarePlus size={14} />
                </button>
              </div>
            </div>
          </div>

          {exportPreview ? (
            <div className="send-panel">
              {/* #8 Official product icon tabs with hover tooltips */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div className="delivery-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={exportTab === 'orca'}
                    className={`delivery-tab-btn ${exportTab === 'orca' ? 'active' : ''}`}
                    data-tooltip={t.hub.tabs.orca}
                    data-tooltip-pos="bottom"
                    data-tooltip-align="left"
                    aria-label={t.hub.tabs.orca}
                    onClick={() => {
                      setExportTab('orca');
                      void loadOrcaAgents();
                    }}
                  >
                    <OrcaIcon size={18} />
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={exportTab === 'bundle'}
                    className={`delivery-tab-btn ${exportTab === 'bundle' ? 'active' : ''}`}
                    data-tooltip={t.hub.tabs.bundle}
                    data-tooltip-pos="bottom"
                    aria-label={t.hub.tabs.bundle}
                    onClick={() => setExportTab('bundle')}
                  >
                    <PackageOpen size={16} />
                  </button>
                </div>
                <span className="badge badge-cobalt">
                  {exportPreview.includedComments.length} {lang === 'ko' ? '건 선택됨' : 'ready'}
                </span>
              </div>

              {exportTab === 'orca' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ color: 'var(--hud-text-2)' }}>{t.hub.orcaSelectLabel}</span>
                      <span
                        className="info-tip-icon"
                        data-tooltip={t.hub.orcaAgentHintTooltip}
                        data-tooltip-pos="bottom"
                        data-tooltip-align="left"
                        data-tooltip-wrap="true"
                        aria-label={t.hub.orcaAgentHintTooltip}
                      >
                        <Info size={13} />
                      </span>
                    </div>
                    <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => void loadOrcaAgents()}>
                      {t.hub.refresh}
                    </button>
                  </div>
                  {orcaAvailable === false ? (
                    <div style={{ fontSize: 12, color: 'var(--hud-text-2)', padding: 10, borderRadius: 10, background: 'var(--hud-chip-bg)' }}>
                      {t.hub.orcaUnavailable}
                    </div>
                  ) : orcaAgents.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--hud-text-2)', padding: 10, borderRadius: 10, background: 'var(--hud-chip-bg)' }}>
                      {t.hub.orcaEmpty}
                    </div>
                  ) : (
                    (() => {
                      const visibleAgents = orcaAgents.slice(0, 20);
                      const selectedAgent =
                        visibleAgents.find((a) => a.orcaSessionId === selectedOrcaId) ?? visibleAgents[0];
                      const dark = state?.settings.theme === 'dark';
                      const selectAgent = (nextId: string) => {
                        setSelectedOrcaId(nextId);
                        setOrcaMenuOpen(false);
                        void window.hrb.updateSettings({ lastOrcaSessionId: nextId });
                      };
                      return (
                        <div className="hud-select-wrap" ref={orcaMenuRef}>
                          <button
                            type="button"
                            className={`hud-select-trigger ${orcaMenuOpen ? 'open' : ''}`}
                            role="combobox"
                            aria-haspopup="listbox"
                            aria-expanded={orcaMenuOpen}
                            onClick={() => setOrcaMenuOpen((v) => !v)}
                            onKeyDown={(e) => {
                              if (visibleAgents.length === 0) return;
                              const idx = Math.max(
                                0,
                                visibleAgents.findIndex((a) => a.orcaSessionId === selectedAgent?.orcaSessionId)
                              );
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                if (!orcaMenuOpen) {
                                  setOrcaMenuOpen(true);
                                } else {
                                  const next = visibleAgents[(idx + 1) % visibleAgents.length];
                                  if (next) {
                                    setSelectedOrcaId(next.orcaSessionId);
                                    void window.hrb.updateSettings({ lastOrcaSessionId: next.orcaSessionId });
                                  }
                                }
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                const prev = visibleAgents[(idx - 1 + visibleAgents.length) % visibleAgents.length];
                                if (prev) {
                                  setSelectedOrcaId(prev.orcaSessionId);
                                  void window.hrb.updateSettings({ lastOrcaSessionId: prev.orcaSessionId });
                                }
                              }
                            }}
                          >
                            {selectedAgent && <OrcaTarget target={selectedAgent} copy={t} dark={dark} />}
                            <ChevronDown
                              size={14}
                              className={`hud-select-chevron ${orcaMenuOpen ? 'open' : ''}`}
                            />
                          </button>
                          {orcaMenuOpen && (
                            <div className="hud-select-menu" role="listbox" aria-label={t.hub.orcaSelectLabel}>
                              {visibleAgents.map((a) => {
                                const isSelected = a.orcaSessionId === selectedAgent?.orcaSessionId;
                                return (
                                  <button
                                    key={a.orcaSessionId}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    className={`hud-select-option ${isSelected ? 'selected' : ''}`}
                                    onClick={() => selectAgent(a.orcaSessionId)}
                                  >
                                    <OrcaTarget target={a} copy={t} dark={dark} />
                                    {isSelected && <Check size={13} className="hud-select-option-check" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </>
              )}

              {exportTab === 'bundle' && (
                <div style={{ fontSize: 11, color: 'var(--hud-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.hub.exportRootLabel}: {state?.settings.exportRootDir}
                </div>
              )}

              <pre className="preview-pre send-panel-preview">{exportPreview.reviewMd}</pre>

              {/* #7 Optional Additional Instructions textarea */}
              <textarea
                className="send-note-input"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={t.hub.customNotePlaceholder}
              />

              <div className="send-panel-footer">
                <button type="button" className="btn" onClick={() => setPreview(null)}>
                  {t.hub.back}
                </button>

                {exportTab === 'orca' && (
                  <button
                    type="button"
                    className="icon-btn accent"
                    data-tooltip={t.hub.sendToOrcaTooltip}
                    data-tooltip-align="right"
                    aria-label={t.hub.sendToOrcaTooltip}
                    disabled={sending || !selectedOrcaId}
                    onClick={async () => {
                      const target = orcaAgents.find((a) => a.orcaSessionId === selectedOrcaId);
                      if (!target) return;
                      void window.hrb.updateSettings({ lastOrcaSessionId: target.orcaSessionId });
                      setSending(true);
                      const res = await window.hrb.sendToOrca({
                        orcaSessionId: target.orcaSessionId,
                        kind: target.kind,
                        terminalHandle: target.terminalHandle,
                        customNote: customNote.trim() || undefined
                      });
                      setSending(false);
                      flash(res.message);
                      if (res.ok) {
                        setCustomNote('');
                        setPreview(null);
                      }
                    }}
                  >
                    <Send size={15} />
                  </button>
                )}

                {exportTab === 'bundle' && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={async () => {
                        const res = await window.hrb.exportFolder({ customNote: customNote.trim() || undefined });
                        if (res) {
                          await window.hrb.copyText(res.outputDir);
                          flash(t.hub.saveFolderFlash);
                          setCustomNote('');
                          setPreview(null);
                        }
                      }}
                    >
                      {t.hub.saveFolderBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-coral btn-inline-icon"
                      onClick={async () => {
                        await window.hrb.copyAllMarkdown({ customNote: customNote.trim() || undefined });
                        flash(t.hub.copyAllFlash);
                        setCustomNote('');
                        setPreview(null);
                      }}
                    >
                      <Copy size={12} />
                      <span>{t.hub.copyAllBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {textNoteOpen && (
                <div className="inline-note-composer">
                  <textarea
                    autoFocus
                    value={textNoteBody}
                    onChange={(e) => setTextNoteBody(e.target.value)}
                    placeholder={t.hub.inlineNotePlaceholder}
                    onPaste={async (e) => {
                      const imgs = await extractPastedImages(e);
                      if (imgs.length > 0) {
                        e.preventDefault();
                        setTextNoteImages((prev) => [...prev, ...imgs].slice(0, 4));
                      }
                    }}
                    onKeyDown={async (e) => {
                      if (isSubmitKeyEvent(e, submitKey) && textNoteBody.trim()) {
                        e.preventDefault();
                        await window.hrb.addTextComment({
                          body: textNoteBody,
                          referenceImageDataUrls: textNoteImages.length > 0 ? textNoteImages : undefined
                        });
                        setTextNoteBody('');
                        setTextNoteImages([]);
                        setTextNoteOpen(false);
                        flash(t.hub.inlineNoteAddedFlash);
                      } else if (e.key === 'Escape') {
                        setTextNoteOpen(false);
                      }
                    }}
                  />

                  {textNoteImages.length > 0 && (
                    <div className="attach-strip">
                      {textNoteImages.map((src, idx) => (
                        <div key={idx} className="attach-thumb">
                          <img src={src} alt="Attachment" />
                          <button
                            type="button"
                            className="attach-remove"
                            aria-label={t.hub.removeImageTooltip}
                            onClick={() => setTextNoteImages((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="icon-btn sm"
                        data-tooltip={t.hub.attachImageTooltip}
                        aria-label={t.hub.attachImageTooltip}
                        onClick={() => inlineFileInputRef.current?.click()}
                      >
                        <ImagePlus size={13} />
                      </button>
                      <input
                        ref={inlineFileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          if (e.target.files?.length) {
                            const imgs = await readFilesAsDataUrls(e.target.files);
                            if (imgs.length > 0) setTextNoteImages((prev) => [...prev, ...imgs].slice(0, 4));
                            e.target.value = '';
                          }
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '3px 9px', fontSize: 11 }}
                        onClick={() => {
                          setTextNoteOpen(false);
                          setTextNoteImages([]);
                        }}
                      >
                        {t.hub.cancel}
                      </button>
                      <button
                        type="button"
                        className="btn btn-coral"
                        style={{ padding: '3px 9px', fontSize: 11 }}
                        disabled={!textNoteBody.trim()}
                        onClick={async () => {
                          if (!textNoteBody.trim()) return;
                          await window.hrb.addTextComment({
                            body: textNoteBody,
                            referenceImageDataUrls: textNoteImages.length > 0 ? textNoteImages : undefined
                          });
                          setTextNoteBody('');
                          setTextNoteImages([]);
                          setTextNoteOpen(false);
                          flash(t.hub.inlineNoteAddedFlash);
                        }}
                      >
                        {t.hub.add}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="drawer-list">
                {filtered.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--hud-text-3)', fontSize: 12 }}>
                    {state?.viewerOpen ? t.hub.emptyStateViewer : t.hub.emptyState(
                      state?.settings.shortcut
                        ? formatShortcutLabel(state.settings.shortcut)
                        : IS_MAC
                        ? '⌘ Command + ⇧ Shift + A'
                        : 'Ctrl + Shift + A'
                    )}
                  </div>
                ) : (
                  filtered.map((c) => {
                    const dims = getCapturedDimensions(c);
                    const isEditing = editingId === c.id;
                    return (
                      <div key={c.id} className={`comment-card ${c.status === 'needs_reconfirm' ? 'reconfirm' : ''}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6, fontSize: 11.5 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              #{c.number} · {c.sectionContext?.title || (c.captureSource === 'screen_overlay' ? t.hub.sourceScreenCapture : t.hub.sourceDocument)}
                            </strong>
                            {dims && (
                              <span
                                className="width-pill"
                                title={t.hub.windowWidthTooltip(dims.width, dims.height)}
                              >
                                {dims.width}×{dims.height}
                              </span>
                            )}
                          </div>
                          <span
                            className={`badge ${
                              c.status === 'needs_reconfirm'
                                ? 'badge-amber'
                                : c.status === 'sent'
                                ? 'badge-amber'
                                : c.status === 'resolved'
                                ? 'badge-emerald'
                                : 'badge-cobalt'
                            }`}
                          >
                            {c.status === 'needs_reconfirm'
                              ? t.hub.statusNeedsReconfirm
                              : c.status === 'sent'
                              ? t.hub.statusSent
                              : c.status === 'resolved'
                              ? t.hub.statusResolved
                              : t.hub.statusOpen}
                          </span>
                        </div>

                        {isEditing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 4 }}>
                            <textarea
                              autoFocus
                              className="send-note-input"
                              style={{ minHeight: 68 }}
                              value={editBody}
                              onChange={(e) => setEditBody(e.target.value)}
                              onPaste={async (e) => {
                                const imgs = await extractPastedImages(e);
                                if (imgs.length > 0) {
                                  e.preventDefault();
                                  setEditNewImages((prev) => [...prev, ...imgs].slice(0, 4));
                                }
                              }}
                              onKeyDown={(e) => {
                                if (isSubmitKeyEvent(e, submitKey)) {
                                  e.preventDefault();
                                  void saveEdit();
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditNewImages([]);
                                }
                              }}
                            />
                            {editNewImages.length > 0 && (
                              <div className="attach-strip">
                                {editNewImages.map((src, idx) => (
                                  <div key={idx} className="attach-thumb">
                                    <img src={src} alt="New attachment" />
                                    <button
                                      type="button"
                                      className="attach-remove"
                                      onClick={() => setEditNewImages((prev) => prev.filter((_, i) => i !== idx))}
                                    >
                                      <X size={10} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5 }}>
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <button
                                  type="button"
                                  className="icon-btn sm"
                                  data-tooltip={t.hub.attachImageTooltip}
                                  aria-label={t.hub.attachImageTooltip}
                                  onClick={() => editFileInputRef.current?.click()}
                                >
                                  <ImagePlus size={12} />
                                </button>
                                <input
                                  ref={editFileInputRef}
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  style={{ display: 'none' }}
                                  onChange={async (e) => {
                                    if (e.target.files?.length) {
                                      const imgs = await readFilesAsDataUrls(e.target.files);
                                      if (imgs.length > 0) setEditNewImages((prev) => [...prev, ...imgs].slice(0, 4));
                                      e.target.value = '';
                                    }
                                  }}
                                />
                              </div>
                              <div style={{ display: 'flex', gap: 5 }}>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  onClick={() => {
                                    setEditingId(null);
                                    setEditNewImages([]);
                                  }}
                                >
                                  {t.hub.cancel}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-coral"
                                  style={{ padding: '3px 9px', fontSize: 11 }}
                                  disabled={!editBody.trim()}
                                  onClick={() => void saveEdit()}
                                >
                                  {t.hub.save}
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p style={{ margin: '0 0 7px', fontSize: 12.5, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                              {c.body}
                            </p>

                            {c.agentNote && (
                              <div className="agent-note-box">
                                <strong>{t.hub.agentNotePrefix}:</strong> {c.agentNote}
                              </div>
                            )}

                            {/* Original crop thumbnail stays visible until resolved */}
                            <CommentCropThumbnail
                              comment={c}
                              copy={t}
                              onOpenLightbox={(dataUrl, isCapture) => setLightbox({ dataUrl, comment: c, isCapture })}
                            />

                            {c.screenContext?.ocr?.text && (
                              <div style={{ fontSize: 11, color: 'var(--hud-text-2)', marginBottom: 7 }}>
                                {t.hub.localOcrPrefix}: {c.screenContext.ocr.text}
                              </div>
                            )}

                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="icon-btn sm"
                                data-tooltip={t.hub.editTooltip}
                                data-tooltip-align="left"
                                aria-label={t.hub.editTooltip}
                                onClick={() => startEditing(c)}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn sm"
                                data-tooltip={t.hub.copyTooltip}
                                aria-label={t.hub.copyTooltip}
                                onClick={async () => {
                                  const res = await window.hrb.copySingleComment(c.id);
                                  flash(
                                    res.hasImage
                                      ? t.hub.copySingleWithImageFlash(c.number)
                                      : t.hub.copySingleTextFlash(c.number)
                                  );
                                }}
                              >
                                <Copy size={13} />
                              </button>
                              {c.elementAnchor && state?.activeSession?.canonicalPath && c.status !== 'resolved' && (
                                <button
                                  type="button"
                                  className="icon-btn sm"
                                  data-tooltip={t.hub.locateTooltip}
                                  aria-label={t.hub.locateTooltip}
                                  onClick={async () => reportOpen(await window.hrb.locateComment(c.id))}
                                >
                                  <LocateFixed size={13} />
                                </button>
                              )}
                              {c.capture && (
                                <button
                                  type="button"
                                  className="icon-btn sm"
                                  data-tooltip={t.hub.copyImageTooltip}
                                  aria-label={t.hub.copyImageTooltip}
                                  onClick={async () => {
                                    const res = await window.hrb.copySingleImage(c.id);
                                    flash(res.ok ? t.hub.copyImageOkFlash(c.number) : t.hub.copyImageMissingFlash);
                                  }}
                                >
                                  <ImageIcon size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                className={`icon-btn sm ${c.status === 'sent' ? 'cobalt' : ''}`}
                                data-tooltip={c.status === 'resolved' ? t.hub.reopenTooltip : t.hub.resolveTooltip}
                                aria-label={c.status === 'resolved' ? t.hub.reopenTooltip : t.hub.resolveTooltip}
                                onClick={() =>
                                  void window.hrb.updateStatus(c.id, c.status === 'resolved' ? 'open' : 'resolved')
                                }
                              >
                                {c.status === 'resolved' ? <RotateCcw size={13} /> : <Check size={13} />}
                              </button>
                              <button
                                type="button"
                                className="icon-btn sm"
                                data-tooltip={t.hub.deleteTooltip}
                                aria-label={t.hub.deleteTooltip}
                                onClick={() => void window.hrb.deleteComment(c.id)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div style={{ padding: '10px 12px', borderTop: '1px solid var(--hud-divider)', display: 'flex' }}>
                <div className="tooltip-wrap">
                  <span className="tooltip-bubble" role="tooltip">
                    {t.hub.deliverTooltip}
                  </span>
                  <button
                    type="button"
                    className="btn btn-coral btn-inline-icon"
                    style={{ flex: 1, borderRadius: 11, justifyContent: 'center', padding: '9px 12px', fontSize: 12.5 }}
                    title={t.hub.deliverTooltip}
                    onClick={() => void openSendPanel()}
                  >
                    <Send size={14} />
                    <span>
                      {t.hub.deliverBtn}
                      {openCount > 0 ? ` (${openCount})` : ''}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}

          {lightbox && (
            <div className="lightbox-overlay" onClick={() => setLightbox(null)}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#f8fafc', fontSize: 12 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong>#{lightbox.comment.number}</strong>
                  {(() => {
                    const d = getCapturedDimensions(lightbox.comment);
                    return d ? <span className="badge badge-cobalt">{d.width} × {d.height}</span> : null;
                  })()}
                </div>
                <button type="button" className="btn" onClick={() => setLightbox(null)}>
                  {t.hub.lightboxClose}
                </button>
              </div>
              <div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
                {lightbox.isCapture ? (
                  <CropImage src={lightbox.dataUrl} comment={lightbox.comment} copy={t} />
                ) : (
                  <img src={lightbox.dataUrl} alt={`#${lightbox.comment.number} ${t.overlay.referenceAlt}`} />
                )}
              </div>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                onClick={(e) => e.stopPropagation()}
              >
                <span style={{ color: '#e2e8f0', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {lightbox.comment.body}
                </span>
                {lightbox.comment.status !== 'resolved' && (
                  <button
                    type="button"
                    className="btn btn-coral btn-inline-icon"
                    onClick={async () => {
                      await window.hrb.updateStatus(lightbox.comment.id, 'resolved');
                      setLightbox(null);
                    }}
                  >
                    <Check size={13} />
                    <span>{t.hub.lightboxVerify}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Docked Right-Edge Vertical Handle (drag up/down, pull left to pop out to floating) */}
      {isDocked && !drawerOpen && (
        <div
          className="dock-tab glass-surface"
          onMouseEnter={handleSurfaceEnter}
          onMouseLeave={handleSurfaceLeave}
        >
          <DropZone label={t.hub.dropHint} />
          <div className="bar-tools">
            <span
              className="dock-drag-handle"
              data-tooltip={t.hub.dockDragTooltip}
              data-tooltip-pos="left"
              onPointerDown={handleDragPointerDown}
            >
              <GripHorizontal size={14} />
            </span>
            <button
              type="button"
              className="icon-btn cobalt"
              data-tooltip={t.hub.pillCaptureTooltip}
              data-tooltip-pos="left"
              aria-label={t.hub.pillCaptureTooltip}
              onClick={() => void window.hrb.triggerAnnotate()}
            >
              <Crosshair size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              data-tooltip={t.hub.pillListTooltip}
              data-tooltip-pos="left"
              aria-label={t.hub.pillListAria(activeCount)}
              onClick={() => toggleDrawer(true)}
            >
              <MessageSquareText size={15} />
              {activeCount > 0 && <span className="icon-badge">{activeCount}</span>}
            </button>
            <button
              type="button"
              className="icon-btn sm"
              data-tooltip={t.hub.pillMinimizeTooltip}
              data-tooltip-pos="left"
              aria-label={t.hub.pillMinimizeTooltip}
              onClick={() => void window.hrb.minimizeHubToTray()}
            >
              <Minus size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Free-Floating Draggable Pill (drag freely; push to right edge to snap-dock) */}
      {!isDocked && (
        <div
          className="pill-bar glass-surface"
          onMouseEnter={handleSurfaceEnter}
          onMouseLeave={handleSurfaceLeave}
        >
          {!drawerOpen && <DropZone label={t.hub.dropHint} />}
          <div className="bar-tools">
            <span
              className="pill-grip"
              title={t.hub.pillDragTitle}
              onPointerDown={handleDragPointerDown}
            >
              <GripVertical size={14} />
            </span>
            <button
              type="button"
              className="icon-btn cobalt"
              data-tooltip={t.hub.pillCaptureTooltip}
              aria-label={t.hub.pillCaptureTooltip}
              onClick={() => void window.hrb.triggerAnnotate()}
            >
              <Crosshair size={15} />
            </button>
            <button
              type="button"
              className={`icon-btn ${drawerOpen ? 'accent' : ''}`}
              data-tooltip={t.hub.pillListTooltip}
              aria-label={t.hub.pillListAria(activeCount)}
              onClick={() => toggleDrawer(!drawerOpen)}
            >
              <MessageSquareText size={15} />
              {activeCount > 0 && <span className="icon-badge">{activeCount}</span>}
            </button>
            <button
              type="button"
              className="icon-btn"
              data-tooltip={t.hub.pillMinimizeTooltip}
              data-tooltip-align="right"
              aria-label={t.hub.pillMinimizeTooltip}
              onClick={() => {
                if (drawerOpen) toggleDrawer(false);
                void window.hrb.minimizeHubToTray();
              }}
            >
              <Minus size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function OnboardingView() {
  const [state, setState] = useState<DesktopState | null>(null);
  const [shortcut, setShortcut] = useState('CommandOrControl+Shift+A');
  const [recording, setRecording] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [extOpened, setExtOpened] = useState(false);
  const [permResetting, setPermResetting] = useState(false);
  const [permResetDone, setPermResetDone] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [launchAtLogin, setLaunchAtLogin] = useState<LaunchAtLoginState | null>(null);

  const loadState = () => {
    void window.hrb.getState().then((s) => {
      setState(s);
      setShortcut(s.settings.shortcut);
      document.documentElement.lang = s.settings.language ?? 'en';
      document.documentElement.setAttribute('data-hud-theme', s.settings.theme);
    });
    void window.hrb.getLaunchAtLogin().then(setLaunchAtLogin);
  };

  useEffect(() => {
    loadState();
    const unsub = window.hrb.onStateUpdated(loadState);
    const onFocus = () => loadState();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') loadState();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsub();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const lang: AppLanguage = state?.settings.language ?? 'en';
  const t = getCopy(lang);
  const permInfo = formatPermission(state?.screenPermission, t);
  const tokens = parseShortcutTokens(shortcut);

  const handleLanguageChange = async (nextLang: AppLanguage) => {
    const res = await window.hrb.updateSettings({ language: nextLang });
    setState((prev) => (prev ? { ...prev, settings: res.settings } : prev));
    document.documentElement.lang = nextLang;
  };

  return (
    <div className="onboard-root">
      {state?.updateInfo?.available && (
        <div
          className="onboard-card"
          style={{
            borderColor: 'var(--cobalt)',
            background: 'var(--cobalt-soft)',
            padding: '12px 16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            <strong style={{ fontSize: 13, color: 'var(--hud-text)' }}>
              {t.settings.updateAvailableTitle}
            </strong>
            <a
              href={state.updateInfo.releaseUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                e.preventDefault();
                void window.hrb.openUpdateDownload(state.updateInfo?.releaseUrl);
              }}
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--cobalt)',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
                cursor: 'pointer'
              }}
            >
              {t.settings.updateReleaseNotesLink(state.updateInfo.latestVersion)}
            </a>
          </div>
          <button
            type="button"
            className="btn btn-cobalt"
            onClick={() => void window.hrb.openUpdateDownload(state.updateInfo?.downloadUrl)}
          >
            {t.settings.updateDownloadBtn}
          </button>
        </div>
      )}

      {state?.permissionPromptReason === 'updated' && state?.screenPermission !== 'granted' && (
        <div
          className="onboard-card"
          style={{
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: 10,
            borderColor: 'var(--amber)',
            background: 'var(--amber-soft)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{t.settings.permissionTitle}</strong>
                <span className="badge badge-amber">{t.settings.permissionPostUpdateBadge}</span>
              </div>
              <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--hud-text-2)', lineHeight: 1.5 }}>
                {permResetDone ? t.settings.permissionResetDoneHint : t.settings.permissionPostUpdateHint}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-cobalt"
                disabled={permResetting}
                onClick={async () => {
                  setPermResetting(true);
                  await window.hrb.resetScreenPermission({ fromOverlay: false });
                  setPermResetting(false);
                  setPermResetDone(true);
                  loadState();
                }}
              >
                {t.settings.resetPermissionBtn}
              </button>
              <button type="button" className="btn" onClick={() => void window.hrb.relaunchApp()}>
                {t.settings.relaunchAppBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      <p style={{ margin: 0, fontSize: 13, color: 'var(--hud-text-2)', lineHeight: 1.55 }}>
        {t.settings.intro}
      </p>

      <div className="onboard-card">
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Globe size={14} />
            <span>{t.settings.languageTitle}</span>
          </strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            {t.settings.languageDesc}
          </p>
        </div>
        <div className="lang-switch" role="group" aria-label="Language">
          <button
            type="button"
            className={`lang-switch-btn ${lang === 'en' ? 'active' : ''}`}
            onClick={() => void handleLanguageChange('en')}
          >
            English
          </button>
          <button
            type="button"
            className={`lang-switch-btn ${lang === 'ko' ? 'active' : ''}`}
            onClick={() => void handleLanguageChange('ko')}
          >
            한국어
          </button>
        </div>
      </div>

      <div className="onboard-card">
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Power size={14} />
            <span>{t.settings.launchAtLoginTitle}</span>
          </strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            {launchAtLogin && !launchAtLogin.supported
              ? t.settings.launchAtLoginUnsupportedHint
              : launchAtLogin?.blockedByOs
              ? t.settings.launchAtLoginBlockedHint
              : t.settings.launchAtLoginDesc}
          </p>
        </div>
        <div className="lang-switch" role="group" aria-label={t.settings.launchAtLoginTitle}>
          {[true, false].map((on) => (
            <button
              key={String(on)}
              type="button"
              className={`lang-switch-btn ${launchAtLogin?.supported && launchAtLogin.enabled === on ? 'active' : ''}`}
              aria-pressed={launchAtLogin?.supported ? launchAtLogin.enabled === on : undefined}
              disabled={!launchAtLogin?.supported}
              onClick={async () => setLaunchAtLogin(await window.hrb.setLaunchAtLogin(on))}
            >
              {on ? t.settings.launchAtLoginOn : t.settings.launchAtLoginOff}
            </button>
          ))}
        </div>
      </div>

      <div className="onboard-card">
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Keyboard size={14} />
            <span>{t.settings.submitKeyTitle}</span>
          </strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            {t.settings.submitKeyDesc}
          </p>
        </div>
        <div className="lang-switch" role="group" aria-label="Comment Submit Key">
          <button
            type="button"
            className={`lang-switch-btn ${(state?.settings.submitKey ?? 'enter') === 'enter' ? 'active' : ''}`}
            onClick={async () => {
              const res = await window.hrb.updateSettings({ submitKey: 'enter' });
              setState((prev) => (prev ? { ...prev, settings: res.settings } : prev));
            }}
          >
            {t.settings.submitKeyEnter}
          </button>
          <button
            type="button"
            className={`lang-switch-btn ${state?.settings.submitKey === 'mod_enter' ? 'active' : ''}`}
            onClick={async () => {
              const res = await window.hrb.updateSettings({ submitKey: 'mod_enter' });
              setState((prev) => (prev ? { ...prev, settings: res.settings } : prev));
            }}
          >
            {t.settings.submitKeyModEnter}
          </button>
        </div>
      </div>

      <div className="onboard-card">
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13 }}>{t.settings.shortcutTitle}</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            {t.settings.shortcutStatusPrefix}: {state?.shortcutRegistered ? t.settings.shortcutRegistered : t.settings.shortcutFailed}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <div
            role="button"
            tabIndex={0}
            className={`shortcut-box ${recording ? 'recording' : ''}`}
            title={t.settings.shortcutBoxTitle}
            onClick={() => setRecording(true)}
            onBlur={() => setRecording(false)}
            onKeyDown={(e) => {
              if (!recording) return;
              e.preventDefault();
              if (e.key === 'Escape') {
                setRecording(false);
                return;
              }
              const next = eventToAccelerator(e);
              if (next) {
                setShortcut(next);
                setRecording(false);
              }
            }}
          >
            {recording ? (
              <span style={{ fontSize: 12, color: 'var(--cobalt)', fontWeight: 550 }}>
                {t.settings.shortcutRecording}
              </span>
            ) : (
              tokens.map((tok, i) => (
                <React.Fragment key={`${tok}-${i}`}>
                  {i > 0 && <span className="key-plus">+</span>}
                  <span className="keycap">{tok}</span>
                </React.Fragment>
              ))
            )}
          </div>
          <button
            type="button"
            className="btn btn-cobalt"
            onClick={async () => {
              const res = await window.hrb.updateSettings({ shortcut });
              setState((prev) => (prev ? { ...prev, settings: res.settings, shortcutRegistered: res.shortcutRegistered } : prev));
            }}
          >
            {t.settings.applyBtn}
          </button>
        </div>
      </div>

      <div className="onboard-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <strong style={{ fontSize: 13 }}>{t.settings.permissionTitle}</strong>
            <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--hud-text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>{t.settings.permissionStatusPrefix}:</span>
              <span className={`badge ${permInfo.cls}`}>{permInfo.label}</span>
            </p>
          </div>
          {state?.screenPermission !== 'granted' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-cobalt"
                disabled={permResetting}
                onClick={async () => {
                  setPermResetting(true);
                  await window.hrb.resetScreenPermission({ fromOverlay: false });
                  setPermResetting(false);
                  setPermResetDone(true);
                  loadState();
                }}
              >
                {t.settings.resetPermissionBtn}
              </button>
              <button type="button" className="btn" onClick={() => void window.hrb.openScreenPermissionSettings()}>
                {t.settings.openSystemSettingsBtn}
              </button>
              <button type="button" className="btn" onClick={() => void window.hrb.relaunchApp()}>
                {t.settings.relaunchAppBtn}
              </button>
            </div>
          )}
        </div>
        <p style={{ margin: 0, fontSize: 11.5, color: 'var(--hud-text-2)', lineHeight: 1.5 }}>
          {state?.screenPermission === 'granted'
            ? t.settings.permissionGrantedHint
            : permResetDone
              ? t.settings.permissionResetDoneHint
              : t.settings.permissionStaleHint}
        </p>
      </div>

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>{t.settings.extensionTitle}</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)', lineHeight: 1.45 }}>
            {t.settings.extensionDesc}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {state?.extensionConnected && <span className="badge badge-emerald">{t.settings.extensionConnectedBadge}</span>}
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const res = await window.hrb.openExtensionFolder();
              if (res.ok) {
                setExtOpened(true);
                setTimeout(() => setExtOpened(false), 2600);
              }
            }}
          >
            {extOpened ? t.settings.extensionOpenedBtn : t.settings.extensionOpenBtn}
          </button>
        </div>
      </div>

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>{t.settings.mcpTitle}</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            {t.settings.mcpDesc}
          </p>
        </div>
        <button
          type="button"
          className="btn"
          style={{ flexShrink: 0 }}
          onClick={async () => {
            const cfg = await window.hrb.getMcpConfig();
            await window.hrb.copyText(cfg.configJson);
            setMcpCopied(true);
            setTimeout(() => setMcpCopied(false), 2000);
          }}
        >
          {mcpCopied ? t.settings.mcpCopiedBtn : t.settings.mcpCopyBtn}
        </button>
      </div>

      <div className="onboard-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <strong style={{ fontSize: 13 }}>{t.settings.exportRootTitle}</strong>
            <p style={{ margin: '4px 0 0', fontSize: 11.5, color: 'var(--hud-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {state?.settings.exportRootDir || t.settings.exportRootDefault}
            </p>
          </div>
          <button
            type="button"
            className="btn"
            style={{ flexShrink: 0 }}
            onClick={async () => {
              const next = await window.hrb.pickExportRoot();
              if (next) setState((prev) => (prev ? { ...prev, settings: next } : prev));
            }}
          >
            {t.settings.pickExportRootBtn}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: 'var(--hud-text-2)' }}>
            <input
              type="checkbox"
              checked={state?.settings.autoCleanupExports ?? true}
              onChange={async (e) => {
                const res = await window.hrb.updateSettings({ autoCleanupExports: e.target.checked });
                setState((prev) => (prev ? { ...prev, settings: res.settings } : prev));
              }}
            />
            {t.settings.autoCleanupLabel}
          </label>
          <button
            type="button"
            className="btn"
            style={{ padding: '3px 9px', fontSize: 11, flexShrink: 0 }}
            onClick={async () => {
              await window.hrb.cleanupExportsNow();
              const refreshed = await window.hrb.getState();
              setState(refreshed);
            }}
          >
            {t.settings.cleanupNowBtn(state?.exportedBundleCount ?? 0)}
          </button>
        </div>
      </div>

      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--hud-text-3)' }}>
          <span>v{state?.appVersion ?? '1.1.1'}</span>
          <button
            type="button"
            className="btn"
            style={{ padding: '3px 9px', fontSize: 11 }}
            disabled={checkingUpdate}
            onClick={async () => {
              setCheckingUpdate(true);
              setUpdateCheckMsg(null);
              const info = await window.hrb.checkForUpdates();
              setCheckingUpdate(false);
              if (!info) {
                setUpdateCheckMsg(t.settings.updateCheckFailedLabel);
              } else if (!info.available) {
                setUpdateCheckMsg(t.settings.upToDateLabel);
              }
              loadState();
            }}
          >
            {checkingUpdate ? t.settings.checkingUpdatesBtn : t.settings.checkUpdatesBtn}
          </button>
          {updateCheckMsg && <span style={{ color: 'var(--hud-text-2)' }}>{updateCheckMsg}</span>}
        </div>
        <button type="button" className="btn btn-coral" onClick={() => void window.hrb.hideOnboarding()}>
          {t.settings.doneBtn}
        </button>
      </div>
    </div>
  );
}

export function App() {
  const hash = window.location.hash;
  // Without this, dropping a file anywhere would replace the app screen with that file.
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragenter', prevent);
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragenter', prevent);
    window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);
  if (hash === '#viewer') return <ViewerBar />;
  if (hash === '#overlay') return <OverlayView />;
  if (hash === '#onboarding') return <OnboardingView />;
  return <FloatingHub />;
}
