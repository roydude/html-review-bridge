import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Crosshair,
  FolderOpen,
  Globe,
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
import type { AppLanguage, CommentTag, ExportBundle, Rect } from '@html-review-bridge/core';
import type { DesktopState, SnapshotPayload } from './global.d.js';
import { getCopy, type RendererCopy } from './i18n.js';

const TAG_ORDER: CommentTag[] = ['copy', 'layout', 'data', 'question'];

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

function OverlayView() {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [lang, setLang] = useState<AppLanguage>('en');
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [body, setBody] = useState('');
  const [tag, setTag] = useState<CommentTag>('layout');
  const [saving, setSaving] = useState(false);

  const t = getCopy(lang);

  useEffect(() => {
    void window.hrb.getSnapshot().then(setSnapshot);
    const syncState = () => {
      void window.hrb.getState().then((s) => {
        setLang(s.settings.language ?? 'en');
        document.documentElement.lang = s.settings.language ?? 'en';
        document.documentElement.setAttribute('data-hud-theme', s.settings.theme);
      });
    };
    syncState();
    const unsub = window.hrb.onStateUpdated(syncState);
    return unsub;
  }, []);

  useEffect(() => {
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
      {snapshot?.dataUrl && <img className="overlay-bg" src={snapshot.dataUrl} alt={t.overlay.snapshotAlt} draggable={false} />}

      <div className="overlay-capsule glass-surface">
        <span className="badge badge-coral">{t.overlay.modeBadge}</span>
        <span>{t.overlay.guide}</span>
        {snapshot && !snapshot.dataUrl && (
          <button
            type="button"
            className="btn btn-cobalt"
            style={{ padding: '3px 9px', fontSize: 11 }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => void window.hrb.openScreenPermissionSettings()}
          >
            {t.overlay.grantPermissionBtn}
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
            <span className="badge badge-coral">{t.overlay.areaCommentBadge}</span>
            <span style={{ color: 'var(--hud-text-3)' }}>{t.overlay.ocrHint}</span>
          </div>
          <textarea
            autoFocus
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t.overlay.placeholder}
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
            {TAG_ORDER.map((tagKey) => (
              <button
                key={tagKey}
                type="button"
                className={`btn ${tag === tagKey ? 'btn-cobalt' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => setTag(tagKey)}
              >
                {t.tags[tagKey]}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <button type="button" className="btn" onClick={() => { setComposerOpen(false); setSelection(null); }}>
              {t.overlay.cancel}
            </button>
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

  const lang: AppLanguage = state?.settings.language ?? 'en';
  const t = getCopy(lang);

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
    document.documentElement.lang = next.settings.language ?? 'en';
    document.documentElement.setAttribute('data-hud-theme', next.settings.theme);
  };

  useEffect(() => {
    void window.hrb.setHubExpanded(false);
    void reload();
    return window.hrb.onStateUpdated(() => void reload());
  }, []);

  useEffect(() => {
    if (!exportPreview) return;
    void window.hrb.previewExport({ excludeAbsolutePaths: excludeAbs }).then((next) => {
      if (next) setExportPreview(next);
    });
  }, [lang]);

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
              <strong style={{ fontSize: 13.5 }}>{t.hub.title}</strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {state?.extensionConnected && (
                  <span className="badge badge-cobalt">{t.hub.domConnectedBadge}</span>
                )}
                <button
                  type="button"
                  className="icon-btn sm"
                  data-tooltip={t.hub.settingsTooltip}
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
                {state?.activeSession?.relativePath || state?.activeSession?.title || t.hub.noLinkedFile}
              </span>
              <button
                type="button"
                className="btn btn-inline-icon"
                style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
                title={t.hub.linkFileTooltip}
                onClick={() => void window.hrb.pickLocalFile()}
              >
                <FolderOpen size={12} />
                <span>{t.hub.linkFileBtn}</span>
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
                    {t.hub.filters[f]}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`icon-btn sm ${textNoteOpen ? 'cobalt' : ''}`}
                  data-tooltip={t.hub.addNoteTooltip}
                  data-tooltip-pos="bottom"
                  aria-label={t.hub.addNoteAria}
                  onClick={() => setTextNoteOpen((v) => !v)}
                >
                  <MessageSquarePlus size={14} />
                </button>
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
                  className="icon-btn sm"
                  data-tooltip={t.hub.newSessionTooltip}
                  data-tooltip-pos="bottom"
                  data-tooltip-align="right"
                  aria-label={t.hub.newSessionAria}
                  onClick={async () => {
                    await window.hrb.newSession();
                    flash(t.hub.newSessionFlash);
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
                  {t.hub.tabs.orca}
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
                  {t.hub.tabs.claude}
                </button>
                <button
                  type="button"
                  className={`btn ${exportTab === 'bundle' ? 'btn-cobalt' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => setExportTab('bundle')}
                >
                  {t.hub.tabs.bundle}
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
                  {t.hub.excludeAbsPaths}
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
                  {t.hub.autoResolveOnSend}
                </label>
              </div>

              {exportTab === 'bundle' && (
                <>
                  <div style={{ fontSize: 11, color: 'var(--hud-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.hub.exportRootLabel}: {state?.settings.exportRootDir}
                  </div>
                  <pre className="preview-pre">{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      {t.hub.back}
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
                          flash(t.hub.copyAllFlash);
                          setExportPreview(null);
                        }}
                      >
                        <Copy size={12} />
                        <span>{t.hub.copyAllBtn}</span>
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
                            flash(t.hub.saveFolderFlash);
                            setExportPreview(null);
                          }
                        }}
                      >
                        {t.hub.saveFolderBtn}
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
                            flash(t.hub.zipFlash);
                            setExportPreview(null);
                          }
                        }}
                      >
                        {t.hub.zipBtn}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {exportTab === 'orca' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ color: 'var(--hud-text-2)' }}>{t.hub.orcaSelectLabel}</span>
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
                          [{a.kind === 'chat' ? t.hub.orcaKindChat : t.hub.orcaKindTerminal} · {a.agent}] {a.repo ? `${a.repo} — ` : ''}{a.title.slice(0, 36)}
                        </option>
                      ))}
                    </select>
                  )}
                  <pre className="preview-pre" style={{ maxHeight: 140 }}>{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      {t.hub.back}
                    </button>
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
                        placeholder={t.hub.claudeProjectPlaceholder}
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
                        {t.hub.pickFolderBtn}
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        value={claudeSessionId}
                        onChange={(e) => setClaudeSessionId(e.target.value)}
                        placeholder={t.hub.claudeSessionPlaceholder}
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
                        {claudeSessionId.trim() ? t.hub.claudeResumeBadge : t.hub.claudeNewBadge}
                      </span>
                    </div>
                  </div>
                  <pre className="preview-pre" style={{ maxHeight: 130 }}>{exportPreview.reviewMd}</pre>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
                    <button type="button" className="btn" onClick={() => setExportPreview(null)}>
                      {t.hub.back}
                    </button>
                    <button
                      type="button"
                      className="icon-btn accent"
                      data-tooltip={t.hub.sendToClaudeTooltip}
                      data-tooltip-align="right"
                      aria-label={t.hub.sendToClaudeTooltip}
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
                    placeholder={t.hub.inlineNotePlaceholder}
                    onKeyDown={async (e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && textNoteBody.trim()) {
                        e.preventDefault();
                        await window.hrb.addTextComment({ body: textNoteBody, tag: textNoteTag });
                        setTextNoteBody('');
                        setTextNoteOpen(false);
                        flash(t.hub.inlineNoteAddedFlash);
                      } else if (e.key === 'Escape') {
                        setTextNoteOpen(false);
                      }
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {TAG_ORDER.map((tagKey) => (
                        <button
                          key={tagKey}
                          type="button"
                          className={`btn ${textNoteTag === tagKey ? 'btn-cobalt' : ''}`}
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => setTextNoteTag(tagKey)}
                        >
                          {t.tags[tagKey]}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button type="button" className="btn" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setTextNoteOpen(false)}>
                        {t.hub.cancel}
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
                    {t.hub.emptyState(
                      state?.settings.shortcut
                        ? formatShortcutLabel(state.settings.shortcut)
                        : IS_MAC
                        ? '⌘ Command + ⇧ Shift + A'
                        : 'Ctrl + Shift + A'
                    )}
                  </div>
                ) : (
                  filtered.map((c) => (
                    <div key={c.id} className={`comment-card ${c.status === 'needs_reconfirm' ? 'reconfirm' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 11.5 }}>
                        <strong>
                          #{c.number} · {c.sectionContext?.title || (c.captureSource === 'screen_overlay' ? t.hub.sourceScreenCapture : t.hub.sourceDocument)}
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
                          {c.status === 'needs_reconfirm'
                            ? t.hub.statusNeedsReconfirm
                            : c.status === 'resolved'
                            ? t.hub.statusResolved
                            : t.hub.statusOpen}
                        </span>
                      </div>
                      <p style={{ margin: '0 0 7px', fontSize: 12.5, lineHeight: 1.45 }}>{c.body}</p>
                      {c.screenContext?.ocr?.text && (
                        <div style={{ fontSize: 11, color: 'var(--hud-text-2)', marginBottom: 7 }}>
                          {t.hub.localOcrPrefix}: {c.screenContext.ocr.text}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="icon-btn sm"
                          data-tooltip={t.hub.copyTooltip}
                          data-tooltip-align="left"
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
                          className="icon-btn sm"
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
                    </div>
                  ))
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
                    onClick={async () => {
                      const preview = await window.hrb.previewExport({ excludeAbsolutePaths: excludeAbs });
                      setExportPreview(preview);
                      setExportTab('orca');
                      void loadOrcaAgents();
                    }}
                  >
                    <Send size={14} />
                    <span>{t.hub.deliverBtn}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      <div className="pill-bar glass-surface" title={t.hub.pillDragTitle}>
        <span className="pill-grip" aria-hidden="true">
          <GripVertical size={13} />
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
  );
}

function OnboardingView() {
  const [state, setState] = useState<DesktopState | null>(null);
  const [shortcut, setShortcut] = useState('CommandOrControl+Shift+A');
  const [recording, setRecording] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [extOpened, setExtOpened] = useState(false);

  const loadState = () => {
    void window.hrb.getState().then((s) => {
      setState(s);
      setShortcut(s.settings.shortcut);
      document.documentElement.lang = s.settings.language ?? 'en';
      document.documentElement.setAttribute('data-hud-theme', s.settings.theme);
    });
  };

  useEffect(() => {
    loadState();
    return window.hrb.onStateUpdated(loadState);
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

      <div className="onboard-card">
        <div>
          <strong style={{ fontSize: 13 }}>{t.settings.permissionTitle}</strong>
          <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--hud-text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>{t.settings.permissionStatusPrefix}:</span>
            <span className={`badge ${permInfo.cls}`}>{permInfo.label}</span>
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void window.hrb.openScreenPermissionSettings()}>
          {t.settings.openSystemSettingsBtn}
        </button>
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

      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', paddingTop: 4 }}>
        <button type="button" className="btn btn-coral" onClick={() => void window.hrb.hideOnboarding()}>
          {t.settings.doneBtn}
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
