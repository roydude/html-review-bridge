import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  deriveRelativePath, normalizeLocalPath, sanitizePageUrl, sanitizeWindowTitle,
  type Rect, type ReviewSession
} from '@html-review-bridge/core';
import { inferProjectRoot, type ReviewStore } from './store.js';

const execFileAsync = promisify(execFile);

// Use the frontmost application, never a background browser's last active tab.
// If the floating HUD took focus, use the visible window beneath it instead.
const ACTIVE_TAB_SCRIPT = String.raw`
ObjC.import('AppKit')
function run(args) {
  const workspace = $.NSWorkspace.sharedWorkspace
  let target = workspace.frontmostApplication
  if (ObjC.unwrap(target.bundleIdentifier) === 'com.htmlreviewbridge.app') {
    target = ObjC.unwrap(workspace.runningApplications).find(function(app) {
      return ObjC.unwrap(app.localizedName) === args[0]
    })
  }
  if (!target) return ''
  const id = ObjC.unwrap(target.bundleIdentifier)
  const safari = /^com\.apple\.Safari(TechnologyPreview)?$/i.test(id)
  const chromium = [
    'com.google.Chrome', 'org.chromium.Chromium', 'com.brave.Browser', 'com.microsoft.edgemac',
    'company.thebrowser.Browser', 'at.studio.AsideBrowser', 'ai.perplexity.comet', 'com.vivaldi.Vivaldi'
  ]
  if (!id) return ''
  if (!safari && !chromium.some(base => id === base || id.startsWith(base + '.'))) return ''
  const browser = Application(id)
  if (!browser.running()) return ''
  const win = browser.windows[0]
  const tab = safari ? win.currentTab : win.activeTab
  const url = tab.url()
  let title = null, bounds = null
  try { title = safari ? tab.name() : tab.title() } catch (_) {}
  try { bounds = win.bounds() } catch (_) {}
  return JSON.stringify({url, title, bounds})
}`;

export interface CapturedPage {
  pageUrl?: string | null;
  localFilePath?: string | null;
  title?: string | null;
  bounds?: Rect | null;
}

export function parseCapturedPage(raw: string): CapturedPage {
  const { url, title, bounds } = JSON.parse(raw);
  const page: CapturedPage = {
    title: sanitizeWindowTitle(title),
    pageUrl: sanitizePageUrl(url)
  };
  if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)
      && bounds.width > 0 && bounds.height > 0) {
    page.bounds = bounds;
  }
  if (typeof url === 'string' && /^file:\/\/\//i.test(url)) {
    try {
      const local = normalizeLocalPath(fileURLToPath(url));
      if (/\.html?$/i.test(local) && statSync(local).isFile()) page.localFilePath = local;
    } catch {
      // A missing, malformed or inaccessible file must not prevent a screen comment.
    }
  }
  return page;
}

export async function readActiveTab(owner = '', elapsedMs = 0): Promise<CapturedPage> {
  const timeout = 230 - elapsedMs;
  if (process.platform !== 'darwin' || timeout <= 0) return {};
  try {
    const { stdout } = await execFileAsync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', ACTIVE_TAB_SCRIPT, owner], {
      timeout, killSignal: 'SIGKILL', maxBuffer: 64 * 1024
    });
    return stdout.trim() ? parseCapturedPage(stdout) : {};
  } catch {
    // Automation unavailable, denied or slow. CoreGraphics still supplies window metadata.
    return {};
  }
}

export function layoutHint(bounds: Rect): string {
  const width = Math.round(bounds.width);
  const kind = width < 600 ? 'Mobile' : width < 1024 ? 'Tablet' : 'Desktop';
  return `${width}x${Math.round(bounds.height)} · ${kind}`;
}

export function linkCapturedFile(store: ReviewStore, session: ReviewSession, localPath: string): string {
  if (!session.canonicalPath) {
    store.attachLocalFileToSession(session.id, localPath);
  }
  if (session.canonicalPath === localPath && session.relativePath) return session.relativePath;
  // A later capture can come from another page. Keep the session's original link intact.
  return deriveRelativePath(localPath, inferProjectRoot(localPath), path.basename(localPath));
}
