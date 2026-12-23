import { useEffect, useState } from 'react';
import { Globe, MessageSquareText, RefreshCw, Send } from 'lucide-react';
import type { ViewerToolbarState } from '../main/viewer.js';
import type { DesktopState } from './global.d.js';
import { getCopy } from './i18n.js';
import { formatShortcutSymbols } from './shortcut.js';

const NOTICE_MS = 5000;

/** Toolbar of the review window. The HTML file itself runs in a separate view below it. */
export function ViewerBar() {
  const [app, setApp] = useState<DesktopState | null>(null);
  const [viewer, setViewer] = useState<ViewerToolbarState | null>(null);
  const [, redraw] = useState(0);

  useEffect(() => {
    const load = async () => {
      const [nextApp, nextViewer] = await Promise.all([window.hrb.getState(), window.hrb.getViewerState()]);
      setApp(nextApp);
      setViewer(nextViewer);
      document.documentElement.lang = nextApp.settings.language;
      document.documentElement.setAttribute('data-hud-theme', nextApp.settings.theme);
    };
    void load();
    return window.hrb.onStateUpdated(() => void load());
  }, []);

  const reloadedAt = viewer?.reloadedAt ?? null;
  useEffect(() => {
    if (!reloadedAt) return;
    const timer = setTimeout(() => redraw((n) => n + 1), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [reloadedAt]);

  if (!app || !viewer) return <div className="viewer-bar" />;
  const t = getCopy(app.settings.language).viewer;
  const shortcut = formatShortcutSymbols(app.settings.shortcut);
  const notice = viewer.reloadPending
    ? t.reloadPendingNotice
    : reloadedAt && Date.now() - reloadedAt < NOTICE_MS
      ? t.reloadedNotice
      : null;

  return (
    <div className="viewer-bar">
      <div className="lang-switch" role="group" aria-label={t.modeLabel}>
        {(['comment', 'browse'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={`lang-switch-btn ${viewer.mode === mode ? 'active' : ''}`}
            aria-pressed={viewer.mode === mode}
            onClick={() => void window.hrb.setViewerMode(mode)}
          >
            {mode === 'comment' ? t.commentMode : t.browseMode}
          </button>
        ))}
      </div>
      <span className={`viewer-hint ${notice ? 'notice' : ''}`} role="status">
        {notice ?? (viewer.mode === 'comment' ? t.commentHint(shortcut) : t.browseHint(shortcut))}
      </span>
      <button type="button" className="icon-btn sm" title={t.reload} aria-label={t.reload} onClick={() => void window.hrb.reloadViewer()}>
        <RefreshCw size={14} />
      </button>
      <button type="button" className="icon-btn sm" title={t.openInBrowser} aria-label={t.openInBrowser} onClick={() => void window.hrb.openViewerInBrowser()}>
        <Globe size={14} />
      </button>
      <button type="button" className="btn btn-inline-icon" onClick={() => void window.hrb.showDrawer('list')}>
        <MessageSquareText size={13} />
        <span>{t.comments}{viewer.activeCount > 0 ? ` (${viewer.activeCount})` : ''}</span>
      </button>
      {viewer.openCount > 0 && (
        <button type="button" className="btn btn-coral btn-inline-icon" onClick={() => void window.hrb.showDrawer('send')}>
          <Send size={13} />
          <span>{t.send} ({viewer.openCount})</span>
        </button>
      )}
    </div>
  );
}
