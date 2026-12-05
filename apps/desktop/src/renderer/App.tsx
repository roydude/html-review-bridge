import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Crosshair,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  MessageSquarePlus,
  MessageSquareText,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sun,
  Trash2
} from 'lucide-react';
import type { CommentTag, ExportBundle, Rect } from '@html-review-bridge/core';
import type { DesktopState, SnapshotPayload } from './global.d.js';

const TAGS: Array<{ value: CommentTag; label: string }> = [
  { value: 'copy', label: '문구' },
  { value: 'layout', label: '레이아웃' },
  { value: 'data', label: '데이터' },
  { value: 'question', label: '질문' }
];

const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);

function parseShortcutTokens(accelerator: string): string[] {
  return accelerator
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === 'commandorcontrol' || lower === 'cmdorctrl') return IS_MAC ? '⌘ Command' : 'Ctrl';
      if (lower === 'command' || lower === 'cmd' || lower === 'meta') return '⌘ Command';
      if (lower === 'control' || lower === 'ctrl') return 'Ctrl';
      if (lower === 'shift') return IS_MAC ? '⇧ Shift' : 'Shift';
      if (lower === 'alt' || lower === 'option') return IS_MAC ? '⌥ Option' : 'Alt';
      if (lower === 'space') return 'Space';
      return part.length === 1 ? part.toUpperCase() : part;
    });
}

function formatShortcutLabel(accelerator: string): string {
  return parseShortcutTokens(accelerator).join(' + ');
}

function formatPermissionKo(status?: DesktopState['screenPermission']): { label: string; cls: string } {
  if (status === 'granted') return { label: '허용', cls: 'badge-emerald' };
  if (status === 'denied') return { label: '거부', cls: 'badge-coral' };
  if (status === 'not-determined') return { label: '미설정', cls: 'badge-amber' };
  return { label: '확인 중', cls: 'badge-cobalt' };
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

function OverlayView() {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [body, setBody] = useState('');
  const [tag, setTag] = useState<CommentTag>('layout');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void window.hrb.getSnapshot().then(setSnapshot);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (composerOpen) {
          setComposerOpen(false);
          setSelection(null);
        } else {
          void window.hrb.closeOverlay();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composerOpen]);

  const handleSave = async (continueAnnotating: boolean) => {
    if (!selection || !body.trim() || saving) return;
    setSaving(true);
    await window.hrb.saveScreenComment({
      selectionRect: selection,
      body: body.trim(),
      tag,
      continueAnnotating
    });
    setSaving(false);
    setBody('');
    setSelection(null);
    setComposerOpen(false);
  };

  return (
    <div
      className="overlay-root"
      onMouseDown={(e) => {
        if (composerOpen || e.button !== 0) return;
        setDragStart({ x: e.clientX, y: e.clientY });
        setSelection({ x: e.clientX, y: e.clientY, width: 0, height: 0 });
      }}
      onMouseMove={(e) => {
        if (!dragStart || composerOpen) return;
        const x = Math.min(dragStart.x, e.clientX);
        const y = Math.min(dragStart.y, e.clientY);
        const width = Math.abs(e.clientX - dragStart.x);
        const height = Math.abs(e.clientY - dragStart.y);
        setSelection({ x, y, width, height });
      }}
      onMouseUp={(e) => {
        if (!dragStart || composerOpen) return;
        const dx = Math.abs(e.clientX - dragStart.x);
        const dy = Math.abs(e.clientY - dragStart.y);
        const finalRect: Rect =
          Math.hypot(dx, dy) > 6
            ? {
                x: Math.min(dragStart.x, e.clientX),
                y: Math.min(dragStart.y, e.clientY),
                width: Math.max(16, dx),
                height: Math.max(16, dy)
              }
            : { x: Math.max(0, e.clientX - 60), y: Math.max(0, e.clientY - 30), width: 120, height: 60 };
        setDragStart(null);
        setSelection(finalRect);
        setComposerOpen(true);
      }}
    >
      {snapshot?.dataUrl && <img className="overlay-bg" src={snapshot.dataUrl} alt="화면 스냅샷" draggable={false} />}

      <div className="overlay-capsule glass-surface">
        <span className="badge badge-coral">화면 캡처 모드</span>
        <span>영역을 드래그하거나 클릭해 코멘트를 남기세요 (Esc 종료)</span>
        {snapshot && !snapshot.dataUrl && (
          <button
            type="button"
            className="btn btn-cobalt"
            style={{ padding: '3px 9px', fontSize: 11 }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => void window.hrb.openScreenPermissionSettings()}
          >
            화면 녹화 권한 허용
          </button>
        )}
      </div>

      {selection && (
        <div
          className="selection-rect"
          style={{ left: selection.x, top: selection.y, width: selection.width, height: selection.height }}
        >
          <span className="selection-size">
            {Math.round(selection.width)} x {Math.round(selection.height)}
          </span>
        </div>
      )}

      {composerOpen && selection && (
        <div
          className="composer-card glass-surface"
          style={{
            left: Math.min(Math.max(16, selection.x + selection.width + 12), window.innerWidth - 356),
            top: Math.min(Math.max(112, selection.y), window.innerHeight - 230)
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 11.5 }}>
            <span className="badge badge-coral">영역 코멘트</span>
            <span style={{ color: 'var(--hud-text-3)' }}>저장 시 로컬 OCR 자동 추출</span>
          </div>
          <textarea
            autoFocus
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="수정할 내용을 입력해 주세요..."
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSave(false);
              } else if (e.shiftKey && e.key === 'Enter') {
                e.preventDefault();
                void handleSave(true);
              }
            }}
          />
          <div style={{ display: 'flex', gap: 5, margin: '8px 0 10px' }}>
            {TAGS.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`btn ${tag === t.value ? 'btn-cobalt' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => setTag(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <button type="button" className="btn" onClick={() => { setComposerOpen(false); setSelection(null); }}>
              취소
            </button>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn" disabled={saving} onClick={() => void handleSave(true)}>
                저장 후 계속
              </button>
              <button type="button" className="btn btn-coral" disabled={saving} onClick={() => void handleSave(false)}>
                {saving ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FloatingHub() {
  const [state, setState] = useState<DesktopState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'open' | 'needs_reconfirm' | 'resolved'>('all');
  const [exportPreview, setExportPreview] = useState<ExportBundle | null>(null);
  const [exportTab, setExportTab] = useState<'orca' | 'claude' | 'bundle'>('orca');
  const [orcaAgents, setOrcaAgents] = useState<Array<{ orcaSessionId: string; kind: 'chat' | 'terminal'; terminalHandle?: string | null; agent: string; state: string; repo: string; workspace: string; title: string }>>([]);
  const [orcaAvailable, setOrcaAvailable] = useState<boolean | null>(null);
  const [selectedOrcaId, setSelectedOrcaId] = useState('');
  const [claudeProjectPath, setClaudeProjectPath] = useState('');
  const [claudeSessionId, setClaudeSessionId] = useState('');
  const [sending, setSending] = useState(false);
  const [excludeAbs, setExcludeAbs] = useState(true);
  const [autoResolveOnSend, setAutoResolveOnSend] = useState(true);
  const [textNoteOpen, setTextNoteOpen] = useState(false);
  const [textNoteBody, setTextNoteBody] = useState('');
  const [textNoteTag, setTextNoteTag] = useState<CommentTag>('copy');
  const [notice, setNotice] = useState<string | null>(null);

  const loadOrcaAgents = async () => {
    const res = await window.hrb.listOrcaAgents();
    setOrcaAvailable(res.available);
    setOrcaAgents(res.agents);
    if (res.agents.length > 0 && !selectedOrcaId) {
      setSelectedOrcaId(res.agents[0].orcaSessionId);
    }
  };

  const toggleDrawer = (next: boolean) => {
    setDrawerOpen(next);
    void window.hrb.setHubExpanded(next);
  };

  const reload = async () => {
    const next = await window.hrb.getState();
    setState(next);
    setExcludeAbs(next.settings.excludeAbsolutePaths);
    setAutoResolveOnSend(next.settings.autoResolveOnSend);
    document.documentElement.setAttribute('data-hud-theme', next.settings.theme);
  };

  useEffect(() => {
    void window.hrb.setHubExpanded(false);
    void reload();
    return window.hrb.onStateUpdated(() => void reload());
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const comments = state?.comments ?? [];
  const filtered = comments.filter((c) => (filter === 'all' ? true : c.status === filter));
  const activeCount = comments.filter((c) => c.status === 'open' || c.status === 'needs_reconfirm').length;

  return (
    <div className="hub-root">
      {notice && (
        <div className="glass-surface" style={{ padding: '6px 12px', borderRadius: 999, fontSize: 12 }}>
          {notice}
        </div>
      )}

      {drawerOpen && (
        <section className="drawer-shell glass-surface">
          <div className="drawer-head">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5 }}>검토 코멘트</strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {state?.extensionConnected && (
                  <span className="badge badge-cobalt">DOM 연결됨</span>
                )}
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip="설정"
                  data-tooltip-pos="bottom"
                  aria-label="설정"
                  onClick={() => void window.hrb.openSettings()}
                >
                  <Settings size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip={state?.settings.theme === 'dark' ? '라이트 모드' : '다크 모드'}
                  data-tooltip-pos="bottom"
                  aria-label="테마 전환"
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
                  data-tooltip="목록 접기"
                  data-tooltip-pos="bottom"
                  data-tooltip-align="right"
                  aria-label="코멘트 목록 접기"
                  onClick={() => toggleDrawer(false)}
                >
                  <ChevronDown size={15} />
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
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {state?.activeSession?.relativePath || state?.activeSession?.title || '연결된 HTML 파일 없음'}
              </span>
              <button
                type="button"
                className="btn btn-inline-icon"
                style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
                title="검토 중인 로컬 HTML 파일을 연결하면 내보낼 때 파일 경로가 함께 기록되고 변경 감지가 활성화됩니다"
                onClick={() => void window.hrb.pickLocalFile()}
              >
                <FolderOpen size={12} />
                <span>파일 연결</span>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5 }}>
              <div style={{ display: 'flex', gap: 5 }}>
                {(['all', 'open', 'needs_reconfirm', 'resolved'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn ${filter === f ? 'btn-cobalt' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    onClick={() => setFilter(f)}
                  >
                    {f === 'all' ? '전체' : f === 'open' ? '열림' : f === 'needs_reconfirm' ? '재확인' : '해결'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`icon-btn sm ${textNoteOpen ? 'cobalt' : ''}`}
                  data-tooltip="메모 추가"
                  data-tooltip-pos="bottom"
                  aria-label="캡처 없이 메모 추가"
                  onClick={() => setTextNoteOpen((v) => !v)}
                >
                  <MessageSquarePlus size={14} />
                </button>
                {activeCount > 0 && (
                  <button
                    type="button"
                    className="icon-btn sm"
                    data-tooltip="모두 해결"
                    data-tooltip-pos="bottom"
                    aria-label="모두 해결"
                    onClick={async () => {
                      const res = await window.hrb.resolveAllOpen();
                      flash(`${res.count}건을 일괄 해결 처리했습니다`);
                    }}
                  >
                    <CheckCheck size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip="새 검토"
                  data-tooltip-pos="bottom"
                  data-tooltip-align="right"
                  aria-label="새 검토 시작"
                  onClick={async () => {
                    await window.hrb.newSession();
                    flash('새 검토 세션을 시작했습니다');
                  }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </div>

          {exportPreview ? (
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className={`btn ${exportTab === 'orca' ? 'btn-cobalt' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setExportTab('orca');
                    void loadOrcaAgents();
                  }}
                >
                  Orca 전송
                </button>
                <button
                  type="button"
                  className={`btn ${exportTab === 'claude' ? 'btn-cobalt' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setExportTab('claude');
                    if (!claudeProjectPath && state?.activeSession?.projectRootPath) {
                      setClaudeProjectPath(state.activeSession.projectRootPath);
                    }
                  }}
                >
                  Claude Code
                </button>
                <button
                  type="button"
                  className={`btn ${exportTab === 'bundle' ? 'btn-cobalt' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => setExportTab('bundle')}
                >
                  복사 · 저장
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={excludeAbs}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      setExcludeAbs(checked);
                      const next = await window.hrb.previewExport({ excludeAbsolutePaths: checked });
                      setExportPreview(next);
                    }}
                  />
                  절대 경로 제외 (파일명·상대 경로만 포함)
                </label>
                <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={autoResolveOnSend}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAutoResolveOnSend(checked);
                      void window.hrb.updateSettings({ autoResolveOnSend: checked });
                    }}
                  />
                  전달 완료 시 포함된 코멘트 자동 해결 처리
                </label>
              </div>

              {exportTab === 'bundle' && (
                <>
                  <div style={{ fontSize: 11, color: 'var(--hud-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    저장 루트: {state?.settings.exportRootDir}
                  </div>
                  <pre className="preview-pre">{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      뒤로
                    </button>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-inline-icon"
                        onClick={async () => {
                          await window.hrb.copyAllMarkdown({
                            options: { excludeAbsolutePaths: excludeAbs },
                            autoResolve: autoResolveOnSend
                          });
                          flash('Markdown + 캡처 폴더 경로 복사 완료');
                          setExportPreview(null);
                        }}
                      >
                        <Copy size={12} />
                        <span>전체 복사</span>
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={async () => {
                          const res = await window.hrb.exportFolder({
                            options: { excludeAbsolutePaths: excludeAbs },
                            pickCustomDir: false,
                            autoResolve: autoResolveOnSend
                          });
                          if (res) {
                            await window.hrb.copyText(res.outputDir);
                            flash('시점별 폴더 저장 및 경로 복사 완료');
                            setExportPreview(null);
                          }
                        }}
                      >
                        폴더 저장
                      </button>
                      <button
                        type="button"
                        className="btn btn-coral"
                        onClick={async () => {
                          const res = await window.hrb.exportZip({
                            options: { excludeAbsolutePaths: excludeAbs },
                            autoResolve: autoResolveOnSend
                          });
                          if (res) {
                            flash('ZIP 묶음 저장 완료');
                            setExportPreview(null);
                          }
                        }}
                      >
                        ZIP
                      </button>
                    </div>
                  </div>
                </>
              )}

              {exportTab === 'orca' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ color: 'var(--hud-text-2)' }}>전송할 Orca 에이전트 선택</span>
                    <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => void loadOrcaAgents()}>
                      새로고침
                    </button>
                  </div>
                  {orcaAvailable === false ? (
                    <div style={{ fontSize: 12, color: 'var(--hud-text-2)', padding: 10, borderRadius: 10, background: 'var(--hud-chip-bg)' }}>
                      실행 중인 Orca CLI에 연결하지 못했습니다. 폴더 저장 후 경로를 붙여 넣어 전달해 주세요.
                    </div>
                  ) : orcaAgents.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--hud-text-2)', padding: 10, borderRadius: 10, background: 'var(--hud-chip-bg)' }}>
                      감지된 Orca 세션이 없습니다.
                    </div>
                  ) : (
                    <select
                      value={selectedOrcaId}
                      onChange={(e) => setSelectedOrcaId(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--hud-border)',
                        background: 'var(--hud-input-bg)',
                        color: 'var(--hud-text)',
                        fontSize: 12
                      }}
                    >
                      {orcaAgents.slice(0, 20).map((a) => (
                        <option key={a.orcaSessionId} value={a.orcaSessionId}>
                          [{a.kind === 'chat' ? '채팅' : '터미널'} · {a.agent}] {a.repo ? `${a.repo} — ` : ''}{a.title.slice(0, 36)}
                        </option>
                      ))}
                    </select>
                  )}
                  <pre className="preview-pre" style={{ maxHeight: 140 }}>{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      뒤로
                    </button>
                    <button
                      type="button"
                      className="icon-btn accent"
                      data-tooltip="Orca로 보내기"
                      data-tooltip-align="right"
                      aria-label="Orca로 보내기"
                      disabled={sending || !selectedOrcaId}
                      onClick={async () => {
                        const target = orcaAgents.find((a) => a.orcaSessionId === selectedOrcaId);
                        if (!target) return;
                        setSending(true);
                        const res = await window.hrb.sendToOrca({
                          orcaSessionId: target.orcaSessionId,
                          kind: target.kind,
                          terminalHandle: target.terminalHandle,
                          options: { excludeAbsolutePaths: excludeAbs },
                          autoResolve: autoResolveOnSend
                        });
                        setSending(false);
                        flash(res.message);
                        if (res.ok) setExportPreview(null);
                      }}
                    >
                      <Send size={15} />
                    </button>
                  </div>
                </>
              )}

              {exportTab === 'claude' && (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        value={claudeProjectPath}
                        onChange={(e) => setClaudeProjectPath(e.target.value)}
                        placeholder="프로젝트 폴더 경로"
                        style={{
                          flex: 1,
                          padding: '7px 9px',
                          borderRadius: 9,
                          border: '1px solid var(--hud-border)',
                          background: 'var(--hud-input-bg)',
                          color: 'var(--hud-text)',
                          fontSize: 12
                        }}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={async () => {
                          const dir = await window.hrb.pickProjectDir();
                          if (dir) setClaudeProjectPath(dir);
                        }}
                      >
                        폴더 선택
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        value={claudeSessionId}
                        onChange={(e) => setClaudeSessionId(e.target.value)}
                        placeholder="Claude Code 세션 ID (비워두면 새 대화)"
                        style={{
                          flex: 1,
                          padding: '7px 9px',
                          borderRadius: 9,
                          border: '1px solid var(--hud-border)',
                          background: 'var(--hud-input-bg)',
                          color: 'var(--hud-text)',
                          fontSize: 12
                        }}
                      />
                      <span className={`badge ${claudeSessionId.trim() ? 'badge-emerald' : 'badge-amber'}`}>
                        {claudeSessionId.trim() ? '세션 재개' : '새 대화'}
                      </span>
                    </div>
                  </div>
                  <pre className="preview-pre" style={{ maxHeight: 130 }}>{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      뒤로
                    </button>
                    <button
                      type="button"
                      className="icon-btn accent"
                      data-tooltip="Claude Code로 보내기"
                      data-tooltip-align="right"
                      aria-label="Claude Code로 보내기"
                      disabled={sending}
                      onClick={async () => {
                        setSending(true);
                        const res = await window.hrb.sendToClaude({
                          projectPath: claudeProjectPath,
                          sessionId: claudeSessionId,
                          options: { excludeAbsolutePaths: excludeAbs },
                          autoResolve: autoResolveOnSend
                        });
                        setSending(false);
                        flash(res.message);
                        if (res.ok) setExportPreview(null);
                      }}
                    >
                      <Send size={15} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {textNoteOpen && (
                <div className="inline-note-composer">
                  <textarea
                    autoFocus
                    value={textNoteBody}
                    onChange={(e) => setTextNoteBody(e.target.value)}
                    placeholder="캡처 없이 남길 코멘트를 입력해 주세요..."
                    onKeyDown={async (e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && textNoteBody.trim()) {
                        e.preventDefault();
                        await window.hrb.addTextComment({ body: textNoteBody, tag: textNoteTag });
                        setTextNoteBody('');
                        setTextNoteOpen(false);
                        flash('텍스트 코멘트를 추가했습니다');
                      } else if (e.key === 'Escape') {
                        setTextNoteOpen(false);
                      }
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {TAGS.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          className={`btn ${textNoteTag === t.value ? 'btn-cobalt' : ''}`}
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => setTextNoteTag(t.value)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button type="button" className="btn" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setTextNoteOpen(false)}>
                        취소
                      </button>
                      <button
                        type="button"
                        className="btn btn-coral"
                        style={{ padding: '3px 9px', fontSize: 11 }}
                        disabled={!textNoteBody.trim()}
                        onClick={async () => {
                          if (!textNoteBody.trim()) return;
                          await window.hrb.addTextComment({ body: textNoteBody, tag: textNoteTag });
                          setTextNoteBody('');
                          setTextNoteOpen(false);
                          flash('텍스트 코멘트를 추가했습니다');
                        }}
                      >
                        추가
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="drawer-list">
                {filtered.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--hud-text-3)', fontSize: 12 }}>
                    코멘트가 없습니다. 단축키({state?.settings.shortcut ? formatShortcutLabel(state.settings.shortcut) : '⌘ Command + ⇧ Shift + A'})로 코멘트를 남겨보세요.
                  </div>
                ) : (
                  filtered.map((c) => (
                    <div key={c.id} className={`comment-card ${c.status === 'needs_reconfirm' ? 'reconfirm' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 11.5 }}>
                        <strong>
                          #{c.number} · {c.sectionContext?.title || (c.captureSource === 'screen_overlay' ? '화면 캡처' : '문서')}
                        </strong>
                        <span
                          className={`badge ${
                            c.status === 'needs_reconfirm'
                              ? 'badge-amber'
                              : c.status === 'resolved'
                              ? 'badge-emerald'
                              : 'badge-cobalt'
                          }`}
                        >
                          {c.status === 'needs_reconfirm' ? '재확인 필요' : c.status === 'resolved' ? '해결됨' : '열림'}
                        </span>
                      </div>
                      <p style={{ margin: '0 0 7px', fontSize: 12.5, lineHeight: 1.45 }}>{c.body}</p>
                      {c.screenContext?.ocr?.text && (
                        <div style={{ fontSize: 11, color: 'var(--hud-text-2)', marginBottom: 7 }}>
                          로컬 OCR: {c.screenContext.ocr.text}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="icon-btn sm"
                          data-tooltip="복사"
                          data-tooltip-align="left"
                          aria-label="복사"
                          onClick={async () => {
                            const res = await window.hrb.copySingleComment(c.id);
                            flash(
                              res.hasImage
                                ? `#${c.number} 텍스트+사진 경로 복사 완료`
                                : `#${c.number} 텍스트 복사 완료`
                            );
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        {c.capture && (
                          <button
                            type="button"
                            className="icon-btn sm"
                            data-tooltip="이미지 복사"
                            aria-label="이미지 복사"
                            onClick={async () => {
                              const res = await window.hrb.copySingleImage(c.id);
                              flash(res.ok ? `#${c.number} 캡처 이미지 복사 완료` : '캡처 이미지를 찾을 수 없습니다');
                            }}
                          >
                            <ImageIcon size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn sm"
                          data-tooltip={c.status === 'resolved' ? '다시 열기' : '해결'}
                          aria-label={c.status === 'resolved' ? '다시 열기' : '해결'}
                          onClick={() =>
                            void window.hrb.updateStatus(c.id, c.status === 'resolved' ? 'open' : 'resolved')
                          }
                        >
                          {c.status === 'resolved' ? <RotateCcw size={13} /> : <Check size={13} />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn sm"
                          data-tooltip="삭제"
                          aria-label="삭제"
                          onClick={() => void window.hrb.deleteComment(c.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ padding: '10px 12px', borderTop: '1px solid var(--hud-divider)', display: 'flex' }}>
                <div className="tooltip-wrap">
                  <span className="tooltip-bubble" role="tooltip">
                    Orca, Claude에게 코멘트를 바로 전달하거나, 내용을 복사/저장해서 직접 전달할 수도 있어요.
                  </span>
                  <button
                    type="button"
                    className="btn btn-coral btn-inline-icon"
                    style={{ flex: 1, borderRadius: 11, justifyContent: 'center', padding: '9px 12px', fontSize: 12.5 }}
                    title="Orca, Claude에게 코멘트를 바로 전달하거나, 내용을 복사/저장해서 직접 전달할 수도 있어요."
                    onClick={async () => {
                      const preview = await window.hrb.previewExport({ excludeAbsolutePaths: excludeAbs });
                      setExportPreview(preview);
                      setExportTab('orca');
                      void loadOrcaAgents();
                    }}
                  >
                    <Send size={14} />
                    <span>전달하기</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      <div className="pill-bar glass-surface" title="드래그해서 위치를 이동할 수 있습니다">
        <span className="pill-grip" aria-hidden="true">
          <GripVertical size={13} />
        </span>
        <button
          type="button"
          className="icon-btn cobalt"
          data-tooltip="화면 코멘트"
          aria-label="화면 코멘트"
          onClick={() => void window.hrb.triggerAnnotate()}
        >
          <Crosshair size={15} />
        </button>
        <button
          type="button"
          className={`icon-btn ${drawerOpen ? 'accent' : ''}`}
          data-tooltip="코멘트 목록"
          aria-label={`코멘트 목록 (${activeCount}건)`}
          onClick={() => toggleDrawer(!drawerOpen)}
        >
          <MessageSquareText size={15} />
          {activeCount > 0 && <span className="icon-badge">{activeCount}</span>}
        </button>
        <button
          type="button"
          className="icon-btn"
          data-tooltip="최소화"
          data-tooltip-align="right"
          aria-label="최소화"
          onClick={() => {
            if (drawerOpen) toggleDrawer(false);
            void window.hrb.minimizeHubToTray();
          }}
        >
          <Minus size={15} />
        </button>
      </div>
    </div>
  );
}

function OnboardingView() {
  const [state, setState] = useState<DesktopState | null>(null);
  const [shortcut, setShortcut] = useState('CommandOrControl+Shift+A');
  const [recording, setRecording] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [extOpened, setExtOpened] = useState(false);

  useEffect(() => {
    void window.hrb.getState().then((s) => {
      setState(s);
      setShortcut(s.settings.shortcut);
      document.documentElement.setAttribute('data-hud-theme', s.settings.theme);
    });
  }, []);

  const permInfo = formatPermissionKo(state?.screenPermission);
  const tokens = parseShortcutTokens(shortcut);

  return (
    <div className="onboard-root">
      <p style={{ margin: 0, fontSize: 13, color: 'var(--hud-text-2)', lineHeight: 1.55 }}>
        HTML 기본 실행 앱을 바꿀 필요가 없습니다. 평소 쓰던 브라우저에서 문서를 보다가 단축키로 바로 코멘트를 남기세요.
      </p>

      <div className="onboard-card">
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13 }}>1. 코멘트 호출 단축키</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            상태: {state?.shortcutRegistered ? '등록됨' : '등록 실패 — 다른 조합을 지정하세요'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <div
            role="button"
            tabIndex={0}
            className={`shortcut-box ${recording ? 'recording' : ''}`}
            title="클릭한 뒤 원하는 단축키 조합을 누르세요"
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
                원하는 키 조합을 누르세요...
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
            적용
          </button>
        </div>
      </div>

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>2. 화면 캡처 권한 (최초 1회)</strong>
          <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--hud-text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>현재 상태:</span>
            <span className={`badge ${permInfo.cls}`}>{permInfo.label}</span>
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void window.hrb.openScreenPermissionSettings()}>
          시스템 설정 열기
        </button>
      </div>

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>3. 브라우저 정밀 선택 연결 (Chrome · Edge)</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)', lineHeight: 1.45 }}>
            지금처럼 화면 캡처만 써도 충분해요. Chrome/Edge에서 버튼·문구 위치까지 정밀하게 잡으려면 확장 프로그램을 불러와 연결할 수 있어요.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {state?.extensionConnected && <span className="badge badge-emerald">연결됨</span>}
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
            {extOpened ? '폴더 열림 (경로 복사됨)' : '확장 폴더 열기'}
          </button>
        </div>
      </div>

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>4. [선택] 로컬 MCP 연결 (stdio)</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--hud-text-2)' }}>
            외부 포트 없이 로컬 파이프로 연결됩니다. Antigravity·Claude Code·Codex에서 코멘트와 캡처를 바로 조회합니다.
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
          {mcpCopied ? '설정 JSON 복사됨' : 'MCP 설정 복사'}
        </button>
      </div>

      <div className="onboard-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <strong style={{ fontSize: 13 }}>5. 스크린샷·내보내기 루트 폴더</strong>
            <p style={{ margin: '4px 0 0', fontSize: 11.5, color: 'var(--hud-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {state?.settings.exportRootDir || '기본 앱 저장 경로'}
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
            폴더 지정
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
            활용 완료(해결) 시 생성된 시점별 폴더 자동 삭제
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
            보관 폴더 정리 ({state?.exportedBundleCount ?? 0})
          </button>
        </div>
      </div>

      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
        <button type="button" className="btn btn-coral" onClick={() => void window.hrb.hideOnboarding()}>
          완료
        </button>
      </div>
    </div>
  );
}

export function App() {
  const hash = window.location.hash;
  if (hash === '#overlay') return <OverlayView />;
  if (hash === '#onboarding') return <OnboardingView />;
  return <FloatingHub />;
}
