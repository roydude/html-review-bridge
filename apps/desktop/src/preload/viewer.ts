import { ipcRenderer, webFrame } from 'electron';
import {
  buildElementAnchor,
  inferSectionFromElement,
  locateAnchoredElement,
  normalizeWhitespace,
  type CommentRecord,
  type ElementAnchor,
  type Rect,
  type SectionContext
} from '@html-review-bridge/core';
import type { ViewerCommentDraft, ViewerDocumentState } from '../main/viewer.js';
import { getCopy } from '../renderer/i18n.js';

/*
 * Comment overlay for the HTML viewer. It runs in the preload's isolated world and draws in a closed
 * shadow root, so page scripts can neither reach the app nor read comments.
 */

const DRAG_THRESHOLD = 6;
const COMPOSER_WIDTH = 320;
// Frames swallow pointer events, so skip them to keep selection working above embedded content.
const COMMENT_MODE_CSS = `
  *, *::before, *::after { cursor: crosshair !important; }
  iframe, object, embed { pointer-events: none !important; }
`;

const OVERLAY_CSS = `
  :host { --accent: #2563eb; --coral: #f43f5e; --amber: #b45309; --bg: #ffffff; --text: #0f172a; --text-2: #475569;
    --border: rgba(15,23,42,.14); --chip: rgba(15,23,42,.06); --input: #ffffff; }
  .dark { --bg: #1b1e26; --text: #f8fafc; --text-2: #cbd5e1; --border: rgba(255,255,255,.16); --chip: rgba(255,255,255,.1); --input: #101319; }
  .root { position: fixed; inset: 0; pointer-events: none; color: var(--text);
    font: 13px/1.5 "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; }
  * { box-sizing: border-box; font-family: inherit; }
  [hidden] { display: none !important; }
  .box { position: fixed; border: 2px solid var(--accent); border-radius: 5px; background: rgba(37,99,235,.08); box-shadow: 0 0 0 1px rgba(255,255,255,.85); }
  .box.selected { background: none; box-shadow: 0 0 0 1.5px #fff, 0 0 0 4px rgba(37,99,235,.45); }
  .label { position: absolute; left: -2px; bottom: calc(100% + 5px); max-width: 320px; padding: 2px 8px; border-radius: 6px;
    background: #0f172a; color: #fff; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .label.inside { bottom: auto; top: 4px; left: 4px; }
  .pin { position: fixed; width: 26px; height: 26px; margin: -13px 0 0 -13px; padding: 0; border: 2px solid #fff; border-radius: 50%;
    background: var(--accent); color: #fff; font-size: 12px; font-weight: 700; line-height: 1; cursor: pointer !important;
    pointer-events: auto; box-shadow: 0 2px 8px rgba(15,23,42,.35); }
  .pin.sent { background: var(--amber); }
  .pin:hover, .pin:focus-visible, .pin.active { outline: 3px solid rgba(37,99,235,.4); }
  .composer { position: fixed; width: ${COMPOSER_WIDTH}px; padding: 12px; border: 1px solid var(--border); border-radius: 14px;
    background: var(--bg); box-shadow: 0 16px 40px rgba(15,23,42,.26); pointer-events: auto; cursor: default !important; }
  .composer * { cursor: inherit; }
  .target { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; color: var(--text-2); font-size: 12px; }
  #preview { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kind { flex-shrink: 0; padding: 1px 8px; border-radius: 999px; background: rgba(37,99,235,.13); color: var(--accent); font-weight: 650; }
  .dark .kind { color: #93b4ff; }
  .waiting { background: rgba(217,119,6,.16); color: var(--amber); }
  .dark .waiting { color: #fbbf24; }
  #close { flex-shrink: 0; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--text-2);
    font-size: 15px; line-height: 1; cursor: pointer !important; }
  #close:hover { background: var(--chip); }
  textarea { display: block; width: 100%; min-height: 78px; max-height: 240px; padding: 8px 10px; resize: vertical; cursor: text !important;
    border: 1px solid var(--border); border-radius: 9px; background: var(--input); color: var(--text); font-size: 13px; line-height: 1.5; outline: none; }
  textarea:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(37,99,235,.16); }
  .hint { margin: 6px 2px 0; color: var(--text-2); font-size: 11px; }
  .hint.error { color: #e11d48; }
  .actions { display: flex; gap: 6px; margin-top: 10px; }
  .actions button { padding: 5px 11px; border: 1px solid var(--border); border-radius: 999px; background: var(--chip); color: var(--text);
    font-size: 12px; font-weight: 550; cursor: pointer !important; }
  .actions button.primary { border-color: transparent; background: var(--coral); color: #fff; font-weight: 650; }
  .actions button:disabled { opacity: .5; cursor: default !important; }
  .actions .spacer { flex: 1; }
  .toast { position: fixed; left: 50%; bottom: 28px; max-width: min(460px, 90vw); padding: 9px 16px; border-radius: 12px; transform: translateX(-50%);
    background: #0f172a; color: #fff; font-size: 12.5px; box-shadow: 0 10px 28px rgba(15,23,42,.3); }
  .capturing .pin, .capturing .composer, .capturing .toast, .capturing .label { visibility: hidden; }
`;

interface Target {
  type: 'element' | 'area';
  el: Element;
  /** Area selections: offset from the element, so the box follows it when the layout moves. */
  offset: { normX: number; y: number; normW: number; height: number } | null;
}

interface NewTarget extends Target {
  anchor: ElementAnchor;
  section: SectionContext;
}

function targetRect({ el, offset }: Target): DOMRect {
  const rect = el.getBoundingClientRect();
  if (!offset) return rect;
  return new DOMRect(rect.x + offset.normX * rect.width, rect.y + offset.y, offset.normW * rect.width, offset.height);
}

function areaTarget(el: Element, area: DOMRect): Target {
  const rect = el.getBoundingClientRect();
  const width = rect.width || 1;
  return {
    type: 'area',
    el,
    offset: { normX: (area.x - rect.x) / width, y: area.y - rect.y, normW: area.width / width, height: area.height }
  };
}

function storedTarget(comment: CommentRecord, el: Element): Target {
  const saved = comment.targetType === 'area' ? comment.domGeometry?.sectionRelativeRect : null;
  return {
    type: saved ? 'area' : 'element',
    el,
    offset: saved ? { normX: saved.normX, y: saved.y, normW: saved.normW, height: saved.height } : null
  };
}

/** Headings and paragraphs span the whole line, so pins go next to their text instead of the far edge. */
function pinEdge(target: Target, rect: DOMRect): number {
  if (target.type === 'area') return rect.right;
  const range = document.createRange();
  range.selectNodeContents(target.el);
  const content = range.getBoundingClientRect();
  return content.width > 0 ? Math.min(rect.right, content.right + 14) : rect.right;
}

function isShown(el: Element, rect: DOMRect): boolean {
  if (rect.width === 0 && rect.height === 0) return false;
  if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  // Inside a scrolled panel or a slide deck, a target can sit outside the part that is shown.
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflow === 'visible') continue;
    const clip = p.getBoundingClientRect();
    if (rect.right <= clip.left || rect.left >= clip.right || rect.bottom <= clip.top || rect.top >= clip.bottom) return false;
  }
  return true;
}

function inViewport(rect: DOMRect): boolean {
  return rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
}

async function mount(): Promise<void> {
  const host = document.createElement('div');
  host.setAttribute('data-hrb-host', '');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = OVERLAY_CSS;
  const root = document.createElement('div');
  root.className = 'root';
  root.innerHTML = `
    <div class="box" id="hover" hidden><div class="label" id="hoverLabel"></div></div>
    <div class="box selected" id="outline" hidden></div>
    <div id="pins"></div>
    <div class="composer" id="composer" role="dialog" hidden>
      <div class="target"><span class="kind waiting" id="waiting" hidden></span><span class="kind" id="kind"></span><span id="preview"></span>
        <button type="button" id="close">&#215;</button></div>
      <textarea id="body"></textarea>
      <div class="hint" id="hint" role="status"></div>
      <div class="actions">
        <button type="button" id="remove"></button>
        <button type="button" id="cancel"></button>
        <span class="spacer"></span>
        <button type="button" id="resolve"></button>
        <button type="button" id="save" class="primary"></button>
      </div>
    </div>
    <div class="toast" id="toast" role="status" hidden></div>`;
  shadow.append(style, root);
  const $ = <T extends HTMLElement>(id: string) => shadow.getElementById(id) as T;
  const hover = $('hover');
  const hoverLabel = $('hoverLabel');
  const outline = $('outline');
  const composer = $('composer');
  const textarea = $<HTMLTextAreaElement>('body');
  const hint = $('hint');
  const toast = $('toast');
  const buttons = {
    remove: $<HTMLButtonElement>('remove'),
    cancel: $<HTMLButtonElement>('cancel'),
    resolve: $<HTMLButtonElement>('resolve'),
    save: $<HTMLButtonElement>('save')
  };

  let state = (await ipcRenderer.invoke('viewer:ready')) as ViewerDocumentState | null;
  if (!state) return;
  let copy = getCopy(state.language).viewer;
  let modeCss: string | null = null;
  let hovered: Element | null = null;
  let drag: { x: number; y: number; box: DOMRect | null } | null = null;
  let fresh: NewTarget | null = null;
  let editing: CommentRecord | null = null;
  let busy = false;
  let fileChanged = false;
  let domChanged = true;
  let toastTimer = 0;
  const mountedAt = Date.now();
  const located = new Map<string, Element>();
  const pins = new Map<string, HTMLButtonElement>();

  const composing = () => !composer.hidden;
  const commenting = () => state!.mode === 'comment';

  /** A native modal dialog makes everything outside it inert, so the overlay has to live inside it. */
  function attach(): void {
    const parent = Array.from(document.querySelectorAll('dialog:modal')).pop() ?? document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
  }

  function pick(x: number, y: number): Element | null {
    const el = document.elementFromPoint(x, y);
    if (!el || el === host) return null;
    if (el instanceof SVGElement) return el.closest('text') ?? el.closest('svg') ?? el;
    return el;
  }

  function describe(el: Element): { kind: string; preview: string } {
    const tag = el.tagName.toLowerCase();
    const kinds: [RegExp, string][] = [
      [/^(html|body)$/, copy.kinds.page],
      [/^h[1-6]$/, copy.kinds.heading],
      [/^p$/, copy.kinds.paragraph],
      [/^button$/, copy.kinds.button],
      [/^a$/, copy.kinds.link],
      [/^(img|picture)$/, copy.kinds.image],
      [/^(svg|canvas)$/, copy.kinds.graphic],
      [/^table$/, copy.kinds.table],
      [/^(td|th)$/, copy.kinds.cell],
      [/^li$/, copy.kinds.listItem],
      [/^(input|textarea|select)$/, copy.kinds.input],
      [/^(span|strong|b|em|i|small|label|text|time|code)$/, copy.kinds.text]
    ];
    const kind = el.getAttribute('role') === 'button' ? copy.kinds.button : kinds.find(([re]) => re.test(tag))?.[1];
    const preview = tag === 'html' || tag === 'body'
      ? ''
      : normalizeWhitespace(el.textContent || el.getAttribute('alt') || el.getAttribute('aria-label') || '').slice(0, 60);
    return { kind: kind ?? copy.kinds.block, preview };
  }

  function place(box: HTMLElement, rect: Rect): void {
    box.style.left = `${rect.x}px`;
    box.style.top = `${rect.y}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    box.hidden = false;
  }

  function showHover(rect: DOMRect, text: string): void {
    place(hover, rect);
    hoverLabel.textContent = text;
    hoverLabel.classList.toggle('inside', rect.y < 28);
  }

  function showToast(message: string): void {
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 5000);
  }

  function locate(comment: CommentRecord): Element | null {
    const known = located.get(comment.id);
    if (known?.isConnected) return known;
    located.delete(comment.id);
    const anchor = comment.elementAnchor;
    if (!anchor) return null;
    const sameDocument = comment.documentHashAtCreation === state!.documentHash;
    let el = locateAnchoredElement({ sectionContext: comment.sectionContext ?? null, elementAnchor: anchor }, sameDocument);
    if (!el && comment.status === 'sent') {
      // The agent was asked to change this element, so its old path is the best place to look.
      try {
        const matches = document.querySelectorAll(anchor.cssPath);
        if (matches.length === 1) el = matches[0];
      } catch {
        // Paths stored by older versions may not be valid selectors.
      }
    }
    if (el) located.set(comment.id, el);
    // Pages that build their content with scripts need a moment before a missing element means anything.
    if (el || (!sameDocument && Date.now() - mountedAt > 1500)) {
      const status = el ? 'open' : 'needs_reconfirm';
      if (comment.status !== 'sent' && comment.status !== status) {
        void ipcRenderer.invoke('viewer:anchor-status', comment.id, status);
      }
    }
    return el;
  }

  function currentTarget(): Target | null {
    if (fresh) return fresh.el.isConnected ? fresh : null;
    const el = editing && located.get(editing.id);
    return editing && el?.isConnected ? storedTarget(editing, el) : null;
  }

  function drawPins(): void {
    const comments = state!.comments;
    const ids = new Set(comments.map((c) => c.id));
    for (const [id, pin] of pins) {
      if (ids.has(id)) continue;
      pin.remove();
      pins.delete(id);
      located.delete(id);
    }
    const taken: { x: number; y: number }[] = [];
    for (const comment of comments) {
      let pin = pins.get(comment.id);
      if (!pin) {
        pin = document.createElement('button');
        pin.type = 'button';
        pin.addEventListener('click', () => openExisting(comment.id));
        pins.set(comment.id, pin);
        $('pins').append(pin);
      }
      const el = located.get(comment.id)?.isConnected || domChanged ? locate(comment) : null;
      const target = el && storedTarget(comment, el);
      const rect = target && targetRect(target);
      pin.hidden = !el || !rect || !inViewport(rect) || !isShown(el, rect);
      if (pin.hidden || !rect) continue;
      let x = Math.min(innerWidth - 16, Math.max(16, pinEdge(target, rect)));
      const y = Math.min(innerHeight - 16, Math.max(16, rect.top));
      // Several comments on one element would otherwise hide each other.
      while (taken.some((t) => Math.abs(t.x - x) < 24 && Math.abs(t.y - y) < 24)) x -= 28;
      taken.push({ x, y });
      pin.style.left = `${x}px`;
      pin.style.top = `${y}px`;
      pin.textContent = String(comment.number);
      pin.className = `pin${comment.status === 'sent' ? ' sent' : ''}${editing?.id === comment.id ? ' active' : ''}`;
      pin.setAttribute('aria-label', copy.pinLabel(comment.number, comment.body));
      pin.title = comment.body;
    }
    domChanged = false;
  }

  function refresh(): void {
    attach();
    drawPins();
    const target = composing() ? currentTarget() : null;
    if (target) place(outline, targetRect(target));
    else outline.hidden = true;
  }

  function applyState(next: ViewerDocumentState): void {
    state = next;
    domChanged = true;
    copy = getCopy(next.language).viewer;
    root.classList.toggle('dark', next.theme === 'dark');
    buttons.remove.textContent = copy.remove;
    buttons.cancel.textContent = copy.cancel;
    buttons.resolve.textContent = copy.resolve;
    buttons.save.textContent = copy.save;
    $('waiting').textContent = copy.waitingBadge;
    $('close').title = copy.close;
    $('close').setAttribute('aria-label', copy.close);
    textarea.placeholder = copy.placeholder;
    composer.setAttribute('aria-label', copy.composerLabel);
    if (commenting() && modeCss === null) modeCss = webFrame.insertCSS(COMMENT_MODE_CSS);
    if (!commenting()) {
      if (modeCss !== null) webFrame.removeInsertedCSS(modeCss);
      modeCss = null;
      hover.hidden = true;
      hovered = null;
      drag = null;
    }
    if (editing) {
      editing = next.comments.find((c) => c.id === editing!.id) ?? null;
      if (!editing && !busy) closeComposer();
    }
    refresh();
  }

  function setHint(error?: string): void {
    hint.textContent = error ?? (state!.submitKey === 'enter' ? copy.submitHintEnter : copy.submitHintMod);
    hint.classList.toggle('error', Boolean(error));
  }

  function openComposer(rect: DOMRect, label: { kind: string; preview: string }, body: string): void {
    hover.hidden = true;
    composer.hidden = false;
    $('kind').textContent = label.kind;
    $('preview').textContent = label.preview;
    textarea.value = body;
    buttons.save.className = 'primary';
    // Verifying only makes sense after a comment was sent. Earlier it reads like "confirm this comment".
    const verifying = editing?.status === 'sent';
    $('waiting').hidden = buttons.resolve.hidden = !verifying;
    buttons.remove.hidden = !editing;
    buttons.cancel.hidden = Boolean(editing);
    buttons.save.hidden = verifying;
    buttons.resolve.className = verifying ? 'primary' : '';
    setHint();
    const height = composer.offsetHeight;
    const gap = 12;
    const right = rect.right + gap + COMPOSER_WIDTH <= innerWidth - gap;
    const left = rect.left - gap - COMPOSER_WIDTH >= gap;
    const x = right ? rect.right + gap : left ? rect.left - gap - COMPOSER_WIDTH : rect.left;
    // Beside the target when there is room, otherwise below it, otherwise above it.
    const y = right || left ? rect.top : rect.bottom + gap + height <= innerHeight ? rect.bottom + gap : rect.top - gap - height;
    composer.style.left = `${Math.max(gap, Math.min(x, innerWidth - COMPOSER_WIDTH - gap))}px`;
    composer.style.top = `${Math.max(gap, Math.min(y, innerHeight - height - gap))}px`;
    refresh();
    textarea.focus();
    textarea.setSelectionRange(body.length, body.length);
  }

  function closeComposer(): void {
    composer.hidden = true;
    fresh = null;
    editing = null;
    refresh();
    if (fileChanged) void ipcRenderer.invoke('viewer:reload');
  }

  function openNew(target: Target): void {
    editing = null;
    fresh = { ...target, anchor: buildElementAnchor(target.el), section: inferSectionFromElement(target.el) };
    const label = describe(target.el);
    openComposer(targetRect(target), target.type === 'area' ? { kind: copy.kinds.area, preview: label.preview } : label, '');
  }

  function openExisting(id: string): void {
    const comment = state!.comments.find((c) => c.id === id);
    const el = located.get(id);
    if (!comment || !el || busy) return;
    if (hasUnsavedText()) {
      textarea.focus();
      return;
    }
    fresh = null;
    editing = comment;
    const label = describe(el);
    const target = storedTarget(comment, el);
    openComposer(targetRect(target), target.type === 'area' ? { kind: copy.kinds.area, preview: label.preview } : label, comment.body);
  }

  function hasUnsavedText(): boolean {
    return composing() && textarea.value.trim() !== (editing?.body ?? '').trim();
  }

  async function nextFrame(): Promise<void> {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      setTimeout(resolve, 150);
    });
  }

  async function saveNew(target: NewTarget, body: string): Promise<boolean> {
    if (!inViewport(targetRect(target))) target.el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = targetRect(target);
    const base = target.el.getBoundingClientRect();
    const draft: ViewerCommentDraft = {
      targetType: target.type,
      body,
      sectionContext: target.section,
      elementAnchor: target.anchor,
      domGeometry: {
        documentRect: { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height },
        sectionRelativeRect: target.offset && {
          x: rect.x - base.x,
          y: rect.y - base.y,
          width: rect.width,
          height: rect.height,
          normX: target.offset.normX,
          normY: (rect.y - base.y) / (base.height || 1),
          normW: target.offset.normW,
          normH: rect.height / (base.height || 1)
        },
        viewport: {
          width: innerWidth, height: innerHeight, scrollX, scrollY,
          zoomFactor: webFrame.getZoomFactor(),
          devicePixelRatio
        }
      },
      viewportRect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    };
    // The screenshot keeps the outline, so the reader can tell which part the comment is about.
    root.classList.add('capturing');
    try {
      refresh();
      await nextFrame();
      return Boolean((await ipcRenderer.invoke('viewer:save-comment', draft))?.ok);
    } finally {
      root.classList.remove('capturing');
    }
  }

  async function submit(action: 'save' | 'resolve' | 'delete'): Promise<void> {
    const body = textarea.value.trim();
    if (busy) return;
    if (action === 'save' && !body) {
      textarea.focus();
      return;
    }
    if (action === 'save' && !hasUnsavedText()) {
      closeComposer();
      return;
    }
    busy = true;
    for (const button of Object.values(buttons)) button.disabled = true;
    let ok = false;
    try {
      if (fresh) ok = await saveNew(fresh, body);
      else if (editing) {
        const { id } = editing;
        ok = Boolean((action === 'save'
          ? await ipcRenderer.invoke('viewer:edit-comment', id, body)
          : await ipcRenderer.invoke('viewer:close-comment', id, action))?.ok);
      }
    } catch {
      ok = false;
    }
    busy = false;
    for (const button of Object.values(buttons)) button.disabled = false;
    if (ok) closeComposer();
    else setHint(copy.saveFailed);
  }

  /** Smallest element under the middle of the box that contains all of it. */
  function containerOf(area: DOMRect): Element {
    let el = pick(area.x + area.width / 2, area.y + area.height / 2) ?? document.body;
    while (el.parentElement && el !== document.body) {
      const r = el.getBoundingClientRect();
      if (r.left <= area.left + 2 && r.right >= area.right - 2 && r.top <= area.top + 2 && r.bottom >= area.bottom - 2) break;
      el = el.parentElement;
    }
    return el;
  }

  async function goTo(id: string): Promise<void> {
    const comment = state!.comments.find((c) => c.id === id);
    if (!comment) return;
    const section = comment.sectionContext;
    const previousHash = location.hash;
    if (section?.urlHash && section.urlHash !== previousHash) location.hash = section.urlHash;
    // Slides and scripted pages can take a moment to show the target.
    for (let tries = 0; tries < 6; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      domChanged = true;
      const el = locate(comment);
      if (!el) continue;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      refresh();
      if (isShown(el, targetRect(storedTarget(comment, el)))) {
        openExisting(id);
        return;
      }
    }
    // Not every page follows its hash, so put it back and say where the target is.
    if (location.hash !== previousHash) location.hash = previousHash;
    const place = section && section.kind !== 'document' ? section.title : null;
    showToast(comment.status === 'needs_reconfirm' ? copy.targetLost : copy.targetHidden(place));
  }

  function onPointer(e: PointerEvent): void {
    if (!commenting() || e.target === host && !drag) {
      hover.hidden = true;
      return;
    }
    if (e.type === 'pointermove') {
      if (drag) {
        const box = new DOMRect(Math.min(drag.x, e.clientX), Math.min(drag.y, e.clientY), Math.abs(e.clientX - drag.x), Math.abs(e.clientY - drag.y));
        drag.box = drag.box || Math.hypot(box.width, box.height) > DRAG_THRESHOLD ? box : null;
        if (drag.box) showHover(box, copy.kinds.area);
        return;
      }
      if (composing()) return;
      hovered = pick(e.clientX, e.clientY);
      if (!hovered) {
        hover.hidden = true;
        return;
      }
      const { kind, preview } = describe(hovered);
      showHover(hovered.getBoundingClientRect(), preview ? `${kind}: ${preview}` : kind);
      return;
    }
    if (e.type === 'pointerdown' && e.button === 0) {
      if (busy) return;
      if (hasUnsavedText()) {
        // A stray click must not throw away a comment that is being written.
        setTimeout(() => textarea.focus());
        return;
      }
      if (composing()) closeComposer();
      drag = { x: e.clientX, y: e.clientY, box: null };
      return;
    }
    if (e.type === 'pointerup' && drag) {
      const { box } = drag;
      drag = null;
      hover.hidden = true;
      if (box) {
        const area = new DOMRect(box.x, box.y, Math.max(12, box.width), Math.max(12, box.height));
        openNew(areaTarget(containerOf(area), area));
        return;
      }
      const el = pick(e.clientX, e.clientY);
      if (el) openNew({ type: 'element', el, offset: null });
    }
  }

  function onKey(e: KeyboardEvent): void {
    if (composing() && e.target === host) {
      // Slides and shortcuts on the page must not react while a comment is being typed.
      e.stopImmediatePropagation();
      if (e.type !== 'keydown' || e.isComposing) return;
      const mod = e.metaKey || e.ctrlKey;
      const submits = e.key === 'Enter' && (state!.submitKey === 'enter' ? !e.shiftKey && !mod : mod);
      if (submits && shadow.activeElement === textarea) {
        e.preventDefault();
        void submit('save');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeComposer();
      }
      return;
    }
    if (e.type === 'keydown' && e.key === 'Escape' && commenting()) {
      e.stopImmediatePropagation();
      if (composing()) closeComposer();
      else void ipcRenderer.invoke('viewer:set-mode', 'browse');
    }
  }

  for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const) {
    window.addEventListener(type, onPointer, true);
  }
  window.addEventListener('pointercancel', () => { drag = null; hover.hidden = true; }, true);
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'touchstart', 'touchend'] as const) {
    window.addEventListener(type, (e) => {
      if (!commenting() || e.target === host) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, passive: false });
    // Clicks on pins and the composer are not clicks "outside" the page's own popups.
    root.addEventListener(type, (e) => e.stopPropagation());
  }
  for (const type of ['keydown', 'keypress', 'keyup'] as const) window.addEventListener(type, onKey, true);
  window.addEventListener('blur', () => { hover.hidden = true; });
  window.addEventListener('scroll', () => { hover.hidden = true; refresh(); }, { capture: true, passive: true });
  window.addEventListener('resize', refresh);
  document.documentElement.addEventListener('pointerleave', () => { if (!drag) hover.hidden = true; });

  // A sent comment offers saving only once its text was changed.
  textarea.addEventListener('input', () => {
    if (editing?.status !== 'sent') return;
    buttons.save.hidden = !hasUnsavedText();
    buttons.save.className = buttons.save.hidden ? '' : 'primary';
    buttons.resolve.className = buttons.save.hidden ? 'primary' : '';
  });
  $('close').addEventListener('click', closeComposer);
  buttons.cancel.addEventListener('click', closeComposer);
  buttons.save.addEventListener('click', () => void submit('save'));
  buttons.resolve.addEventListener('click', () => void submit('resolve'));
  buttons.remove.addEventListener('click', () => void submit('delete'));

  ipcRenderer.on('viewer:state', (_event, next: ViewerDocumentState) => applyState(next));
  ipcRenderer.on('viewer:file-changed', () => {
    fileChanged = true;
    if (composing() || busy) void ipcRenderer.invoke('viewer:reload-pending');
    else void ipcRenderer.invoke('viewer:reload');
  });
  ipcRenderer.on('viewer:locate', (_event, id: string) => void goTo(id));

  new MutationObserver(() => { domChanged = true; }).observe(document.documentElement, { childList: true, subtree: true });
  // Tabs, accordions and slides move targets without a scroll or resize event.
  setInterval(refresh, 400);
  setTimeout(() => { domChanged = true; }, 1600);
  applyState(state);
}

window.addEventListener('DOMContentLoaded', () => void mount());
