import {
  buildElementAnchor,
  buildExportBundle,
  generateSingleCommentMarkdown,
  inferSectionFromElement,
  isStableId,
  normalizeWhitespace,
  resolveReanchor,
  type AppLanguage,
  type CommentRecord,
  type CommentTag,
  type ReanchorCandidate,
  type ReviewSession
} from '@html-review-bridge/core';

(() => {
  if ((window as unknown as { __hrbMounted?: boolean }).__hrbMounted) return;
  (window as unknown as { __hrbMounted?: boolean }).__hrbMounted = true;

  const STORAGE_KEY = `hrb_doc_comments::${location.origin}${location.pathname}`;
  const LANG: AppLanguage = 'en';
  const EXT_COPY = {
    en: {
      domMode: 'DOM Precision Mode',
      guide: 'Click = element · Drag = area · Hold Alt = interact · [/] depth',
      passthrough: 'Page Interact (Passthrough)',
      passthroughGuide: 'Release Alt/Option to return to comment mode',
      placeholder: 'Describe what should change...',
      tags: { copy: 'Copy', layout: 'Layout', data: 'Data', question: 'Question' },
      copySingle: 'Copy Element',
      cancel: 'Cancel',
      save: 'Save',
      commentsLabel: 'Comments',
      copyAll: 'Copy All',
      toggleBtn: 'Comment',
      mediaHint: 'drag to select area',
      docFallback: 'Document',
      areaLabel: (w: number, h: number) => `Area Comment (${w}x${h})`
    },
    ko: {
      domMode: 'DOM 정밀 모드',
      guide: '클릭=요소 · 드래그=영역 · Alt 홀드=페이지 조작 · [/] 깊이 조절',
      passthrough: '페이지 조작 (패스스루)',
      passthroughGuide: 'Alt/Option을 놓으면 코멘트 모드로 복귀합니다',
      placeholder: '수정할 내용을 입력해 주세요...',
      tags: { copy: '문구', layout: '레이아웃', data: '데이터', question: '질문' },
      copySingle: '이 요소만 복사',
      cancel: '취소',
      save: '저장',
      commentsLabel: '코멘트',
      copyAll: '전체 복사',
      toggleBtn: '코멘트',
      mediaHint: '드래그로 영역 지정 권장',
      docFallback: '문서',
      areaLabel: (w: number, h: number) => `영역 코멘트 (${w}x${h})`
    }
  }[LANG];

  const host = document.createElement('div');
  host.setAttribute('data-hrb-host', 'true');
  document.documentElement.appendChild(host);

  // Closed Shadow DOM keeps page scripts from inspecting or mutating the HUD
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      font-family: "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    }
    * { box-sizing: border-box; }
    .capsule {
      position: fixed; top: 14px; left: 50%; transform: translateX(-50%);
      z-index: 2147483646; display: none; align-items: center; gap: 10px;
      padding: 7px 14px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.84);
      backdrop-filter: blur(22px) saturate(180%);
      border: 1px solid rgba(15, 23, 42, 0.12);
      box-shadow: 0 14px 34px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85);
      color: #0f172a; font-size: 12.5px; font-weight: 500;
    }
    .capsule.open { display: flex; }
    .badge {
      padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 650;
      background: rgba(37, 99, 235, 0.12); color: #2563eb;
    }
    .badge.passthrough { background: rgba(217, 119, 6, 0.14); color: #d97706; }
    .badge.area { background: rgba(244, 63, 94, 0.13); color: #f43f5e; }
    .hover-box {
      position: fixed; z-index: 2147483644; pointer-events: none; display: none;
      border: 2px solid #2563eb; background: rgba(37, 99, 235, 0.08); border-radius: 6px;
    }
    .hover-label {
      position: absolute; bottom: calc(100% + 6px); left: 0;
      background: #0f172a; color: #fff; font-family: ui-monospace, Menlo, monospace;
      font-size: 11px; padding: 3px 8px; border-radius: 6px; white-space: nowrap;
    }
    .drag-box {
      position: fixed; z-index: 2147483645; pointer-events: none; display: none;
      border: 2px solid #f43f5e; background: rgba(244, 63, 94, 0.12); border-radius: 6px;
    }
    .drag-size {
      position: absolute; right: 0; bottom: calc(100% + 6px);
      background: #f43f5e; color: #fff; font-family: ui-monospace, Menlo, monospace;
      font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 5px;
    }
    .composer {
      position: fixed; z-index: 2147483647; width: 328px; display: none;
      padding: 14px; border-radius: 16px;
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(26px) saturate(180%);
      border: 1px solid rgba(15, 23, 42, 0.12);
      box-shadow: 0 18px 42px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      color: #0f172a;
    }
    .composer.open { display: block; }
    .composer-target { font-size: 11.5px; color: #475569; margin-bottom: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .composer textarea {
      width: 100%; min-height: 72px; resize: none; border-radius: 10px;
      border: 1px solid rgba(15, 23, 42, 0.14); padding: 9px 10px;
      font-family: inherit; font-size: 13px; color: #0f172a; outline: none; background: rgba(255, 255, 255, 0.9);
    }
    .composer textarea:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14); }
    .tags { display: flex; gap: 5px; margin: 8px 0 10px; }
    .tag-btn {
      border: 1px solid rgba(15, 23, 42, 0.12); background: rgba(15, 23, 42, 0.05);
      color: #475569; font-size: 11px; padding: 3px 8px; border-radius: 999px; cursor: pointer;
    }
    .tag-btn.active { border-color: #2563eb; background: rgba(37, 99, 235, 0.12); color: #2563eb; font-weight: 600; }
    .actions { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .btn {
      border: 1px solid rgba(15, 23, 42, 0.12); background: rgba(15, 23, 42, 0.05);
      color: #0f172a; font-size: 12px; font-weight: 550; padding: 5px 10px; border-radius: 999px; cursor: pointer;
    }
    .btn.primary { background: #2563eb; border-color: transparent; color: #fff; }
    .btn.coral { background: #f43f5e; border-color: transparent; color: #fff; }
    .pill {
      position: fixed; right: 20px; bottom: 20px; z-index: 2147483645;
      display: none; align-items: center; gap: 8px; padding: 6px 9px 6px 12px;
      border-radius: 999px; background: rgba(255, 255, 255, 0.84);
      backdrop-filter: blur(22px) saturate(180%);
      border: 1px solid rgba(15, 23, 42, 0.12);
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
      color: #0f172a; font-size: 12px;
    }
    .pill.visible { display: flex; }
    .pill-count {
      min-width: 21px; height: 21px; padding: 0 6px; border-radius: 999px;
      background: #f43f5e; color: #fff; font-weight: 700; display: inline-flex;
      align-items: center; justify-content: center; font-size: 11px;
    }
    .pin {
      position: fixed; z-index: 2147483643; width: 24px; height: 24px;
      border-radius: 999px; background: #2563eb; color: #fff; border: 2px solid #fff;
      font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25); transform: translate(-50%, -50%); pointer-events: none;
    }
    .pin.area { background: #f43f5e; }
    .pin.reconfirm { background: #d97706; }
  `;
  shadow.appendChild(style);

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="capsule" id="capsule">
      <span class="badge" id="capsuleBadge">${EXT_COPY.domMode}</span>
      <span id="capsuleGuide">${EXT_COPY.guide}</span>
    </div>
    <div class="hover-box" id="hoverBox"><div class="hover-label" id="hoverLabel"></div></div>
    <div class="drag-box" id="dragBox"><div class="drag-size" id="dragSize"></div></div>
    <div class="composer" id="composer">
      <div class="composer-target" id="composerTarget"></div>
      <textarea id="composerInput" placeholder="${EXT_COPY.placeholder}"></textarea>
      <div class="tags" id="tags">
        <button class="tag-btn active" data-tag="copy" type="button">${EXT_COPY.tags.copy}</button>
        <button class="tag-btn" data-tag="layout" type="button">${EXT_COPY.tags.layout}</button>
        <button class="tag-btn" data-tag="data" type="button">${EXT_COPY.tags.data}</button>
        <button class="tag-btn" data-tag="question" type="button">${EXT_COPY.tags.question}</button>
      </div>
      <div class="actions">
        <button class="btn" id="copySingleBtn" type="button">${EXT_COPY.copySingle}</button>
        <div style="display:flex; gap:6px;">
          <button class="btn" id="cancelBtn" type="button">${EXT_COPY.cancel}</button>
          <button class="btn primary" id="saveBtn" type="button">${EXT_COPY.save}</button>
        </div>
      </div>
    </div>
    <div id="pins"></div>
    <div class="pill" id="pill">
      <span class="pill-count" id="pillCount">0</span>
      <span id="pillLabel">${EXT_COPY.commentsLabel}</span>
      <button class="btn" id="pillCopyBtn" type="button">${EXT_COPY.copyAll}</button>
      <button class="btn coral" id="pillToggleBtn" type="button">${EXT_COPY.toggleBtn}</button>
    </div>
  `;
  shadow.appendChild(root);

  const capsule = shadow.getElementById('capsule') as HTMLDivElement;
  const capsuleBadge = shadow.getElementById('capsuleBadge') as HTMLSpanElement;
  const capsuleGuide = shadow.getElementById('capsuleGuide') as HTMLSpanElement;
  const hoverBox = shadow.getElementById('hoverBox') as HTMLDivElement;
  const hoverLabel = shadow.getElementById('hoverLabel') as HTMLDivElement;
  const dragBox = shadow.getElementById('dragBox') as HTMLDivElement;
  const dragSize = shadow.getElementById('dragSize') as HTMLDivElement;
  const composer = shadow.getElementById('composer') as HTMLDivElement;
  const composerTarget = shadow.getElementById('composerTarget') as HTMLDivElement;
  const composerInput = shadow.getElementById('composerInput') as HTMLTextAreaElement;
  const pinsContainer = shadow.getElementById('pins') as HTMLDivElement;
  const pill = shadow.getElementById('pill') as HTMLDivElement;
  const pillCount = shadow.getElementById('pillCount') as HTMLSpanElement;

  let annotating = false;
  let passthrough = false;
  let hoveredEl: Element | null = null;
  let dragging = false;
  let dragStart: { x: number; y: number } | null = null;
  let selectedTag: CommentTag = 'copy';
  let pendingDraft: {
    targetType: 'element' | 'area';
    element: Element | null;
    rect: DOMRect;
  } | null = null;

  let comments: CommentRecord[] = loadStoredComments();

  function getSessionMeta(): ReviewSession {
    const fileName = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || document.title || 'document.html');
    return {
      id: STORAGE_KEY,
      title: document.title || fileName,
      targetKind: location.protocol === 'file:' ? 'local_html' : 'web_url',
      canonicalPath: location.protocol === 'file:' ? decodeURIComponent(location.pathname) : null,
      fileName,
      projectRootPath: null,
      relativePath: fileName,
      pageUrl: location.href,
      contentHash: null,
      linkedAgentSession: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function loadStoredComments(): CommentRecord[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CommentRecord[]) : [];
    } catch {
      return [];
    }
  }

  function persistComments(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(comments));
    } catch {
      // Ignore storage quota errors
    }
  }

  function updateCapsule(): void {
    capsule.classList.toggle('open', annotating);
    if (passthrough) {
      capsuleBadge.className = 'badge passthrough';
      capsuleBadge.textContent = EXT_COPY.passthrough;
      capsuleGuide.textContent = EXT_COPY.passthroughGuide;
    } else {
      capsuleBadge.className = 'badge';
      capsuleBadge.textContent = EXT_COPY.domMode;
      capsuleGuide.textContent = EXT_COPY.guide;
    }
  }

  function setAnnotating(next: boolean): void {
    annotating = next;
    if (!next) {
      passthrough = false;
      hoverBox.style.display = 'none';
      dragBox.style.display = 'none';
      closeComposer();
    }
    updateCapsule();
    renderPins();
  }

  function closeComposer(): void {
    composer.classList.remove('open');
    pendingDraft = null;
  }

  function openComposer(anchorX: number, anchorY: number, label: string): void {
    composerTarget.textContent = label;
    const left = Math.min(Math.max(12, anchorX + 10), window.innerWidth - 344);
    const top = Math.min(Math.max(52, anchorY), window.innerHeight - 230);
    composer.style.left = `${left}px`;
    composer.style.top = `${top}px`;
    composer.classList.add('open');
    composerInput.value = '';
    setTimeout(() => composerInput.focus(), 10);
  }

  function collectReanchorCandidates(tagName: string): { candidate: ReanchorCandidate; el: Element }[] {
    const els = Array.from(document.querySelectorAll(tagName || '*')).slice(0, 400);
    return els.map((el, idx) => {
      const anchor = buildElementAnchor(el);
      return {
        el,
        candidate: {
          candidateId: `cand_${idx}`,
          sectionContext: inferSectionFromElement(el),
          stableId: anchor.stableId,
          stableAttributes: anchor.stableAttributes,
          cssPath: anchor.cssPath,
          sectionRelativeCssPath: anchor.sectionRelativeCssPath,
          tagName: anchor.tagName,
          textQuote: anchor.textQuote,
          sectionRelativeRect: null
        }
      };
    });
  }

  function reanchorAllComments(): void {
    let changed = false;
    comments = comments.map((c) => {
      if (c.captureSource !== 'dom_booster' || !c.elementAnchor || c.status === 'resolved') return c;
      const pool = collectReanchorCandidates(c.elementAnchor.tagName);
      const res = resolveReanchor(
        { sectionContext: c.sectionContext ?? null, elementAnchor: c.elementAnchor },
        pool.map((p) => p.candidate)
      );
      const nextStatus = res.status === 'anchored' ? 'open' : 'needs_reconfirm';
      if (nextStatus !== c.status) changed = true;
      return { ...c, status: nextStatus };
    });
    if (changed) persistComments();
    renderPins();
  }

  function renderPins(): void {
    pinsContainer.innerHTML = '';
    const active = comments.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    pillCount.textContent = String(active.length);
    pill.classList.toggle('visible', active.length > 0 || annotating);

    for (const c of active) {
      if (c.status === 'needs_reconfirm') continue;
      let targetEl: Element | null = null;
      if (c.elementAnchor?.stableId && isStableId(c.elementAnchor.stableId)) {
        targetEl = document.getElementById(c.elementAnchor.stableId);
      }
      if (!targetEl && c.elementAnchor?.cssPath) {
        try {
          targetEl = document.querySelector(c.elementAnchor.cssPath);
        } catch {
          targetEl = null;
        }
      }
      if (!targetEl) continue;
      const r = targetEl.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;

      const pin = document.createElement('div');
      pin.className = `pin ${c.targetType === 'area' ? 'area' : ''}`;
      pin.style.left = `${r.right - 4}px`;
      pin.style.top = `${r.top + 4}px`;
      pin.textContent = String(c.number);
      pinsContainer.appendChild(pin);
    }
  }

  function buildDraftComment(body: string): CommentRecord | null {
    if (!pendingDraft) return null;
    const now = new Date().toISOString();
    const num = comments.reduce((m, c) => Math.max(m, c.number), 0) + 1;
    const el = pendingDraft.element;
    const r = pendingDraft.rect;
    return {
      id: `c_${Date.now()}`,
      sessionId: STORAGE_KEY,
      number: num,
      captureSource: 'dom_booster',
      targetType: pendingDraft.targetType,
      status: 'open',
      tag: selectedTag,
      body,
      documentHashAtCreation: null,
      sectionContext: el ? inferSectionFromElement(el) : null,
      elementAnchor: el ? buildElementAnchor(el) : null,
      domGeometry: {
        documentRect: {
          x: r.left + window.scrollX,
          y: r.top + window.scrollY,
          width: r.width,
          height: r.height
        },
        sectionRelativeRect: null,
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          scrollX: window.scrollX,
          scrollY: window.scrollY,
          zoomFactor: 1,
          devicePixelRatio: window.devicePixelRatio || 1
        }
      },
      capture: null,
      createdAt: now,
      updatedAt: now
    };
  }

  async function saveDraft(): Promise<void> {
    const body = composerInput.value.trim();
    if (!body) {
      composerInput.focus();
      return;
    }
    const comment = buildDraftComment(body);
    if (!comment) return;

    // Hide HUD briefly so captureVisibleTab gets a clean frame
    host.style.visibility = 'hidden';
    const captureDataUrl = await new Promise<string | null>((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: 'hrb_capture_visible_tab' }, (res) => {
          resolve(res?.ok ? res.dataUrl : null);
        });
      } else {
        resolve(null);
      }
    });
    host.style.visibility = 'visible';

    if (captureDataUrl) {
      comment.capture = {
        contextPngPath: `${comment.id}-context.png`,
        width: window.innerWidth,
        height: window.innerHeight
      };
    }

    comments.push(comment);
    persistComments();
    closeComposer();
    renderPins();

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'hrb_sync_comment',
        comment,
        captureDataUrl
      });
    }
  }

  /* Shadow DOM Events */
  shadow.getElementById('tags')?.querySelectorAll('.tag-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      shadow.getElementById('tags')?.querySelectorAll('.tag-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedTag = (btn as HTMLButtonElement).dataset.tag as CommentTag;
    });
  });

  shadow.getElementById('cancelBtn')?.addEventListener('click', closeComposer);
  shadow.getElementById('saveBtn')?.addEventListener('click', () => void saveDraft());
  shadow.getElementById('copySingleBtn')?.addEventListener('click', () => {
    const comment = buildDraftComment(composerInput.value.trim());
    if (!comment) return;
    const md = generateSingleCommentMarkdown(getSessionMeta(), comment, true, null, LANG);
    navigator.clipboard?.writeText(md).catch(() => {});
    closeComposer();
  });

  shadow.getElementById('pillCopyBtn')?.addEventListener('click', () => {
    const bundle = buildExportBundle(getSessionMeta(), comments, { excludeAbsolutePaths: true, language: LANG });
    navigator.clipboard?.writeText(bundle.reviewMd).catch(() => {});
  });

  shadow.getElementById('pillToggleBtn')?.addEventListener('click', () => {
    setAnnotating(!annotating);
  });

  /* Page Pointer & Keyboard Handlers */
  document.addEventListener('mousemove', (e) => {
    if (!annotating || passthrough || composer.classList.contains('open')) return;
    if (dragging && dragStart) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 6) {
        hoverBox.style.display = 'none';
        const left = Math.min(dragStart.x, e.clientX);
        const top = Math.min(dragStart.y, e.clientY);
        const w = Math.abs(dx);
        const h = Math.abs(dy);
        dragBox.style.display = 'block';
        dragBox.style.left = `${left}px`;
        dragBox.style.top = `${top}px`;
        dragBox.style.width = `${w}px`;
        dragBox.style.height = `${h}px`;
        dragSize.textContent = `${Math.round(w)} x ${Math.round(h)}`;
      }
      return;
    }

    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === host) {
      hoverBox.style.display = 'none';
      hoveredEl = null;
      return;
    }
    hoveredEl = el;
    const r = el.getBoundingClientRect();
    hoverBox.style.display = 'block';
    hoverBox.style.left = `${r.left}px`;
    hoverBox.style.top = `${r.top}px`;
    hoverBox.style.width = `${r.width}px`;
    hoverBox.style.height = `${r.height}px`;
    const tag = el.tagName.toLowerCase();
    const isMedia = tag === 'canvas' || tag === 'svg' || tag === 'iframe' || tag === 'video';
    hoverLabel.textContent = isMedia ? `${tag} · ${EXT_COPY.mediaHint}` : `${tag} · ${inferSectionFromElement(el).title || EXT_COPY.docFallback}`;
  }, true);

  document.addEventListener('mousedown', (e) => {
    if (!annotating || passthrough || composer.classList.contains('open')) return;
    if (e.button !== 0 || e.target === host) return;
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY };
  }, true);

  document.addEventListener('mouseup', (e) => {
    if (!dragging || !dragStart) return;
    dragging = false;
    const start = dragStart;
    dragStart = null;
    dragBox.style.display = 'none';

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 6) {
      const rect = new DOMRect(
        Math.min(start.x, e.clientX),
        Math.min(start.y, e.clientY),
        Math.max(12, Math.abs(dx)),
        Math.max(12, Math.abs(dy))
      );
      pendingDraft = { targetType: 'area', element: hoveredEl, rect };
      openComposer(rect.right, rect.top, EXT_COPY.areaLabel(Math.round(rect.width), Math.round(rect.height)));
    } else if (hoveredEl) {
      const rect = hoveredEl.getBoundingClientRect();
      const preview = normalizeWhitespace(hoveredEl.textContent || '').slice(0, 40);
      pendingDraft = { targetType: 'element', element: hoveredEl, rect };
      openComposer(rect.right, rect.top, `${hoveredEl.tagName.toLowerCase()}${preview ? ` · "${preview}"` : ''}`);
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setAnnotating(!annotating);
      return;
    }
    if (!annotating) return;

    if (e.key === 'Alt' && !composer.classList.contains('open')) {
      passthrough = true;
      hoverBox.style.display = 'none';
      updateCapsule();
      return;
    }
    if (e.key === 'Escape') {
      if (composer.classList.contains('open')) {
        closeComposer();
      } else {
        setAnnotating(false);
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && composer.classList.contains('open')) {
      e.preventDefault();
      void saveDraft();
      return;
    }
    // Depth stepping with [ and ]
    if (!composer.classList.contains('open') && hoveredEl) {
      if (e.key === '[' && hoveredEl.parentElement && hoveredEl.parentElement !== document.documentElement) {
        hoveredEl = hoveredEl.parentElement;
        const r = hoveredEl.getBoundingClientRect();
        hoverBox.style.left = `${r.left}px`;
        hoverBox.style.top = `${r.top}px`;
        hoverBox.style.width = `${r.width}px`;
        hoverBox.style.height = `${r.height}px`;
      } else if (e.key === ']' && hoveredEl.firstElementChild) {
        hoveredEl = hoveredEl.firstElementChild;
        const r = hoveredEl.getBoundingClientRect();
        hoverBox.style.left = `${r.left}px`;
        hoverBox.style.top = `${r.top}px`;
        hoverBox.style.width = `${r.width}px`;
        hoverBox.style.height = `${r.height}px`;
      }
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Alt' && passthrough) {
      passthrough = false;
      updateCapsule();
    }
  });

  window.addEventListener('scroll', renderPins, { passive: true });
  window.addEventListener('resize', renderPins);

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === 'hrb_toggle_annotate') {
        setAnnotating(!annotating);
      } else if (msg?.type === 'hrb_document_changed') {
        reanchorAllComments();
      }
    });
  }

  reanchorAllComments();
})();
