import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAgentHandoffPrompt,
  buildMcpConfigSnippet,
  buildOrcaTerminalSendArgs,
  formatOrcaSendError,
  mergeLiveOrcaTargets,
  parseOrcaAgentListJson,
  sendBundleToOrca
} from '../src/main/agent-bridge.js';
import { describeAgent } from '../src/renderer/AgentIcon.js';
import { getCopy } from '../src/renderer/i18n.js';
import { clipboardPath, exportBundleToFolder, exportSingleCommentForCopy } from '../src/main/exporter.js';
import { decodeNativeMessages, encodeNativeMessage, generateNativeManifest } from '../src/main/native-bridge.js';
import { parseCapturedPage } from '../src/main/capture-context.js';
import * as ocr from '../src/main/ocr.js';
import { rendererSnapshot, type ActiveSnapshot } from '../src/main/overlay.js';
import { saveScreenComment } from '../src/main/screen-comment.js';
import { hashFileSha256, ReviewStore } from '../src/main/store.js';
import { compareSemver, isAllowedReleaseUrl, pickInstallerDownloadUrl } from '../src/main/updater.js';
import { findHtmlArgument, isHtmlPath } from '../src/main/viewer.js';

vi.mock('electron', () => ({}));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_REPORT = path.resolve(__dirname, '../../../fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html');

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const tempDirs: string[] = [];
function makeTempDir(prefix: string): string {
  const d = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe('ReviewStore & Exporter integration (Korean paths, persistence, immutability)', () => {
  it('persists Korean-path fixture sessions across restart without modifying original HTML', async () => {
    expect(existsSync(FIXTURE_REPORT)).toBe(true);
    const hashBefore = hashFileSha256(FIXTURE_REPORT);
    expect(hashBefore).toBeTruthy();

    const dataDir = makeTempDir('hrb-store-');
    const store1 = new ReviewStore(dataDir);
    const session = store1.createOrGetLocalFileSession(FIXTURE_REPORT);
    expect(session.fileName).toBe('2026 상반기 가상 운영 보고서.html');
    expect(session.relativePath).toContain('fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html');

    const png1 = store1.saveCapturePng(session.id, 'c1', TINY_PNG);
    const png2 = store1.saveCapturePng(session.id, 'c2', TINY_PNG);
    const png3 = store1.saveCapturePng(session.id, 'c3', TINY_PNG);

    store1.addComment(session.id, {
      id: 'c1',
      captureSource: 'dom_booster',
      targetType: 'element',
      status: 'open',
      body: "KPI 1번 카드의 '142명'을 '142팀'으로 수정해 주세요.",
      documentHashAtCreation: session.contentHash,
      sectionContext: { kind: 'section', identifier: '#section-summary', title: '1. 핵심 운영 지표', index: 0, urlHash: null },
      elementAnchor: {
        stableId: null,
        stableAttributes: { 'data-testid': 'kpi-active-teams' },
        cssPath: 'section#section-summary > div.kpi-grid > div:nth-of-type(1) > p.kpi-value',
        sectionRelativeCssPath: 'div.kpi-grid > div:nth-of-type(1) > p.kpi-value',
        tagName: 'p',
        classList: ['kpi-value'],
        textQuote: { exact: '142명', prefix: '활성 프로젝트 팀', suffix: '전년 대비 +12%' },
        outerHtmlSnippet: '<p class="kpi-value">142명</p>'
      },
      capture: { contextPngPath: png1, width: 400, height: 200 }
    });

    store1.addComment(session.id, {
      id: 'c2',
      captureSource: 'screen_overlay',
      targetType: 'area',
      status: 'open',
      body: 'Canvas 막대 차트 우측 상단 범례가 막대와 겹칩니다.',
      documentHashAtCreation: session.contentHash,
      screenContext: {
        displayId: 1,
        displayBounds: { x: 0, y: 0, width: 1440, height: 900 },
        scaleFactor: 2,
        selectionRect: { x: 300, y: 400, width: 220, height: 60 },
        contextCropRect: { x: 220, y: 320, width: 380, height: 220 },
        highlightNormalizedRect: { x: 0.21, y: 0.36, width: 0.58, height: 0.27 },
        ocr: { text: '목표 기준선 (범례 겹침)', engine: 'macos-vision', confidence: 0.92 }
      },
      capture: { contextPngPath: png2, width: 380, height: 220 }
    });

    store1.addComment(session.id, {
      id: 'c3',
      captureSource: 'dom_booster',
      targetType: 'element',
      status: 'open',
      body: '디자인 시스템 셀 증감률 수치 출처를 주석으로 추가해 주세요.',
      documentHashAtCreation: session.contentHash,
      sectionContext: { kind: 'section', identifier: '#section-teams', title: '3. 가상 팀별 세부 현황', index: 2, urlHash: null },
      elementAnchor: {
        stableId: null,
        stableAttributes: { 'data-testid': 'team-row-design' },
        cssPath: 'section#section-teams > table > tbody > tr:nth-of-type(1) > td:nth-of-type(3)',
        sectionRelativeCssPath: 'table > tbody > tr:nth-of-type(1) > td:nth-of-type(3)',
        tagName: 'td',
        classList: [],
        textQuote: { exact: '전년 대비 +12%', prefix: '64건', suffix: '세부 보기' },
        outerHtmlSnippet: '<td>전년 대비 +12%</td>'
      },
      capture: { contextPngPath: png3, width: 420, height: 180 }
    });

    // Simulate app restart with a fresh ReviewStore instance
    const store2 = new ReviewStore(dataDir);
    expect(store2.getSettings().language).toBe('en');
    const reloadedSession = store2.getActiveSession();
    expect(reloadedSession?.id).toBe(session.id);
    expect(store2.getComments(session.id)).toHaveLength(3);

    // Export folder bundle (default English) and verify zero absolute path leaks
    const exportRoot = makeTempDir('hrb-export-');
    const folderRes = exportBundleToFolder(store2, session.id, exportRoot);
    expect(existsSync(folderRes.reviewMdPath)).toBe(true);
    expect(existsSync(folderRes.reviewJsonPath)).toBe(true);
    expect(folderRes.imagePaths).toHaveLength(3);

    const mdContent = readFileSync(folderRes.reviewMdPath, 'utf8');
    const jsonContent = readFileSync(folderRes.reviewJsonPath, 'utf8');
    expect(mdContent).not.toContain(os.homedir());
    expect(jsonContent).not.toContain(os.homedir());
    expect(mdContent).toContain('#1 [DOM Element]');
    expect(mdContent).toContain('#2 [Screen Capture]');
    expect(mdContent).toContain('#3 [DOM Element]');

    // Switch language to Korean and verify localized export
    store2.updateSettings({ language: 'ko' });
    const koFolderRes = exportBundleToFolder(store2, session.id, exportRoot);
    const koMdContent = readFileSync(koFolderRes.reviewMdPath, 'utf8');
    expect(koMdContent).toContain('#1 [DOM 요소]');
    expect(koMdContent).toContain('#2 [화면 캡처]');
    expect(koMdContent).toContain('#3 [DOM 요소]');

    // Verify original HTML file remained 100% untouched
    const hashAfter = hashFileSha256(FIXTURE_REPORT);
    expect(hashAfter).toBe(hashBefore);
  });
});

describe('opening HTML files in the review window', () => {
  it('finds the HTML file among launch arguments and resolves it against the launch folder', () => {
    const cwd = path.resolve('/work/acme-web');
    expect(findHtmlArgument(['app', '--flag=a.html', '보고서 샘플/a b.HTML'], cwd)).toBe(path.join(cwd, '보고서 샘플/a b.HTML'));
    expect(findHtmlArgument(['app.html', 'notes.txt', '.'], cwd)).toBeNull();
    expect(isHtmlPath('/work/index.htm')).toBe(true);
    expect(isHtmlPath('/work/index.html.zip')).toBe(false);
  });

  it('continues the review in progress for a file and refreshes every review of it after an edit', () => {
    const dir = makeTempDir('hrb-viewer-');
    const file = path.join(dir, 'index.html');
    writeFileSync(file, '<h1>v1</h1>');
    const store = new ReviewStore(path.join(dir, 'data'));
    const first = store.createOrGetLocalFileSession(file);
    const second = store.attachLocalFileToSession(store.createScreenSession().id, file)!;
    store.setActiveSession(first.id);
    expect(store.createOrGetLocalFileSession(file).id).toBe(first.id);

    store.setActiveSession(second.id);
    expect(store.createOrGetLocalFileSession(file).id).toBe(second.id);

    writeFileSync(file, '<h1>v2</h1>');
    expect(store.handleDocumentModified(file)?.session.id).toBe(second.id);
    const hash = hashFileSha256(file);
    expect(store.listSessions().filter((s) => s.canonicalPath === second.canonicalPath).map((s) => s.contentHash)).toEqual([hash, hash]);
    expect(store.handleDocumentModified(file)).toBeNull();
  });
});

describe('Native Messaging protocol framing & manifest security', () => {
  it('encodes and decodes chunked length-prefixed JSON frames accurately', () => {
    const f1 = encodeNativeMessage({ type: 'ping', timestamp: 12345 });
    const f2 = encodeNativeMessage({ type: 'command_toggle_annotate', mode: 'auto' });
    const combined = Buffer.concat([f1, f2]);

    const partA = combined.subarray(0, 7);
    const partB = combined.subarray(7);

    const step1 = decodeNativeMessages(partA, Buffer.alloc(0));
    expect(step1.messages).toHaveLength(0);

    const step2 = decodeNativeMessages(partB, step1.rest);
    expect(step2.messages).toHaveLength(2);
    expect(step2.messages[0]).toEqual({ type: 'ping', timestamp: 12345 });
    expect(step2.messages[1]).toEqual({ type: 'command_toggle_annotate', mode: 'auto' });
    expect(step2.rest.length).toBe(0);
  });

  it('restricts Native Messaging manifest strictly to allowed extension origins', () => {
    const manifest = generateNativeManifest('/usr/local/bin/hrb-native-host', ['abcdefghijklmnopabcdefghijklmnop']);
    expect(manifest.type).toBe('stdio');
    expect(manifest.allowed_origins).toEqual(['chrome-extension://abcdefghijklmnopabcdefghijklmnop/']);
  });
});

describe('Agent Bridge (Orca discovery, handoff prompt, local stdio MCP config)', () => {
  it('parses orca agent list --json output sorted by updatedAt descending', () => {
    const sample = JSON.stringify({
      ok: true,
      result: {
        agents: [
          { orcaSessionId: 's-old', kind: 'terminal', agent: 'claude', state: 'done', repo: 'demo', workspace: 'main', title: 'Old task', updatedAt: 100 },
          { orcaSessionId: 's-new', kind: 'chat', agent: 'antigravity', state: 'waiting', repo: 'hrb', workspace: 'feat', title: 'Current chat', updatedAt: 200 }
        ]
      }
    });
    const list = parseOrcaAgentListJson(sample);
    expect(list).toHaveLength(2);
    expect(list[0].orcaSessionId).toBe('s-new');
    expect(list[0].kind).toBe('chat');
    expect(list[1].kind).toBe('terminal');
  });

  it('merges live Orca chats and connected terminals with real term_ handles while excluding dead sessions', () => {
    const agentStdout = JSON.stringify({
      ok: true,
      result: {
        agents: [
          { orcaSessionId: 'dead-term-1', kind: 'terminal', agent: 'claude', state: 'done', repo: 'old', paneKey: 'dead:pane', title: 'Asleep', updatedAt: 500 },
          { orcaSessionId: 'live-term-agent', kind: 'terminal', agent: 'claude', state: 'done', repo: 'acme-web', paneKey: 'tab1:leaf1', title: 'Live Terminal', updatedAt: 400 },
          { orcaSessionId: 'live-chat-1', kind: 'chat', agent: 'claude', state: 'done', workspace: 'acme-chat', title: 'Acme Chat', updatedAt: 300 }
        ]
      }
    });
    const termStdout = JSON.stringify({
      ok: true,
      result: {
        terminals: [
          { handle: 'term_abc123', tabId: 'tab1', leafId: 'leaf1', worktreePath: '/Users/dev/acme-web', branch: 'refs/heads/main', title: 'Live Terminal', connected: true, writable: true, lastOutputAt: 450, agentIdentity: 'claude' },
          { handle: 'term_closed', tabId: 'tab2', leafId: 'leaf2', worktreePath: '/Users/dev/closed', connected: false, writable: false, lastOutputAt: 999 }
        ]
      }
    });

    const targets = mergeLiveOrcaTargets(agentStdout, termStdout);
    expect(targets).toHaveLength(2);
    expect(targets[0].kind).toBe('terminal');
    expect(targets[0].terminalHandle).toBe('term_abc123');
    expect(targets[0].repo).toBe('acme-web');
    expect(targets[1].kind).toBe('chat');
    expect(targets[1].orcaSessionId).toBe('live-chat-1');
  });

  it('names Orca agents by logo, and keeps unknown agents and plain shells readable', () => {
    const t = getCopy('ko');
    for (const id of ['claude', 'claude-agent-teams', 'codex', 'antigravity', 'cursor', 'grok']) {
      const { name, brand } = describeAgent(id, t);
      expect(name).not.toBe(id);
      expect(brand?.light && brand.dark).toBeTruthy();
    }
    expect(describeAgent('rovo', t)).toEqual({ name: 'rovo', brand: null });
    expect(describeAgent('constructor', t).brand).toBeNull();
    expect(describeAgent('terminal', t)).toEqual({ name: '에이전트 확인 안 됨', brand: null });
  });

  it('generates clean handoff prompt (English default & Korean option) and stdio-only MCP config JSON', () => {
    const promptEn = buildAgentHandoffPrompt('/tmp/bundle-1', 4);
    expect(promptEn).toContain('4 comments');
    expect(promptEn).toContain('/tmp/bundle-1');

    const promptKo = buildAgentHandoffPrompt('/tmp/bundle-1', 4, undefined, 'ko');
    expect(promptKo).toContain('4건');
    expect(promptKo).toContain('/tmp/bundle-1');

    const cfg = JSON.parse(buildMcpConfigSnippet('/Applications/HTML Review Bridge.app/Contents/Resources/app/dist/mcp/server.cjs')) as {
      mcpServers: { 'html-review-bridge': { command: string; args: string[] } };
    };
    expect(cfg.mcpServers['html-review-bridge'].command).toBe('node');
    expect(cfg.mcpServers['html-review-bridge'].args[0]).toContain('dist/mcp/server.cjs');
  });

  it('sends terminal bundles via `orca terminal send --enter --json` without requiring ORCA_TERMINAL_HANDLE', async () => {
    const calls: Array<{ file: string; args: string[] }> = [];
    const res = await sendBundleToOrca({
      orcaSessionId: 'session-1',
      kind: 'terminal',
      terminalHandle: 'term_abc123',
      bundleDir: '/tmp/review-bundle-1',
      reviewMdPath: '/tmp/review-bundle-1/review.md',
      commentCount: 2,
      customNote: 'Check mobile layout',
      language: 'en',
      execRunner: async (file, args) => {
        calls.push({ file, args });
        return { stdout: JSON.stringify({ ok: true, result: { accepted: true } }), stderr: '' };
      }
    });

    expect(res.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(0, 5)).toEqual(['terminal', 'send', '--terminal', 'term_abc123', '--text']);
    expect(calls[0].args).toContain('--enter');
    expect(calls[0].args).toContain('--json');
    expect(calls[0].args).not.toContain('orchestration');
    expect(calls[0].args[5]).toContain('/tmp/review-bundle-1');
    expect(calls[0].args[5]).toContain('Check mobile layout');
    expect(buildOrcaTerminalSendArgs('term_xyz', 'hello')).toEqual([
      'terminal',
      'send',
      '--terminal',
      'term_xyz',
      '--text',
      'hello',
      '--enter',
      '--json'
    ]);
  });

  it('maps Orca terminal send JSON error codes cleanly in English and Korean', async () => {
    const blockedStdout = JSON.stringify({
      ok: false,
      error: { code: 'agent_prompt_blocked', message: 'permission prompt active' }
    });
    const staleStdout = JSON.stringify({
      ok: false,
      error: { code: 'terminal_handle_stale', message: 'terminal_handle_stale' }
    });

    const blockedEn = await sendBundleToOrca({
      orcaSessionId: 'term_abc123',
      kind: 'terminal',
      terminalHandle: 'term_abc123',
      bundleDir: '/tmp/review-bundle-2',
      reviewMdPath: '/tmp/review-bundle-2/review.md',
      commentCount: 1,
      language: 'en',
      execRunner: async () => {
        const err = new Error('Command failed') as Error & { stdout?: string; stderr?: string };
        err.stdout = blockedStdout;
        err.stderr = '';
        throw err;
      }
    });
    expect(blockedEn.ok).toBe(false);
    expect(blockedEn.message).toContain('permission or confirmation prompt');

    const staleKo = formatOrcaSendError({ stdout: staleStdout }, 'ko');
    expect(staleKo).toContain('종료되었거나 핸들이 만료');
  });
});

describe('Single-item image copy, configured exportRootDir, and safe auto-cleanup', () => {
  it('keeps image and bundle locations usable without copying absolute home prefixes', () => {
    const local = path.join(os.homedir(), 'acme-web', 'review-item', 'comment.png');
    expect(clipboardPath(local)).toBe('~/acme-web/review-item/comment.png');
    expect(clipboardPath(path.resolve(os.homedir(), '..', 'acme-other', 'item.png'))).toBe('item.png');
  });

  it('creates timestamped review-item folder inside exportRootDir with PNG path and safely auto-cleans only managed dirs when resolved', () => {
    const dataDir = makeTempDir('hrb-store-');
    const customExportRoot = makeTempDir('hrb-custom-exports-');
    const unrelatedFile = path.join(customExportRoot, 'keep-me.txt');
    writeFileSync(unrelatedFile, 'do not delete', 'utf8');

    const store = new ReviewStore(dataDir);
    store.updateSettings({ exportRootDir: customExportRoot, autoCleanupExports: true });
    const session = store.createScreenSession('테스트 세션');
    const pngName = store.saveCapturePng(session.id, 'c_single', TINY_PNG);
    const comment = store.addComment(session.id, {
      id: 'c_single',
      captureSource: 'screen_overlay',
      targetType: 'area',
      status: 'open',
      body: '단일 복사에도 사진 경로 포함',
      documentHashAtCreation: null,
      capture: { contextPngPath: pngName, width: 100, height: 80 }
    });

    const single = exportSingleCommentForCopy(store, session.id, comment, 0);
    expect(path.dirname(single.outputDir)).toBe(path.resolve(customExportRoot));
    expect(path.basename(single.outputDir)).toMatch(/^review-item-01-/);
    expect(single.imagePath && existsSync(single.imagePath)).toBe(true);
    expect(single.markdown).toContain('Screenshot:');
    expect(single.markdown).toContain('comment-01.png');

    // While still open, auto-cleanup must NOT delete the folder
    expect(store.cleanupExportedBundles({ ignoreGrace: true })).toHaveLength(0);
    expect(existsSync(single.outputDir)).toBe(true);

    // When marked as sent (Verify queue), auto-cleanup must STILL keep the folder until human resolves it
    store.markCommentsSent([comment.id]);
    expect(store.getComments(session.id)[0].status).toBe('sent');
    expect(store.cleanupExportedBundles({ ignoreGrace: true })).toHaveLength(0);
    expect(existsSync(single.outputDir)).toBe(true);

    // Inline editing updates the body cleanly
    const edited = store.updateComment(comment.id, { body: '수정된 코멘트 내용' });
    expect(edited?.body).toBe('수정된 코멘트 내용');

    // When autoCleanupExports is OFF, even resolved folders stay intact
    store.updateSettings({ autoCleanupExports: false });
    store.resolveAllOpenInSession(session.id);
    expect(store.cleanupExportedBundles({ ignoreGrace: true })).toHaveLength(0);
    expect(existsSync(single.outputDir)).toBe(true);

    // When autoCleanupExports is ON and resolved, managed folder is deleted safely while unrelated file stays untouched
    store.updateSettings({ autoCleanupExports: true });
    const removed = store.cleanupExportedBundles({ ignoreGrace: true });
    expect(removed).toEqual([single.outputDir]);
    expect(existsSync(single.outputDir)).toBe(false);
    expect(existsSync(unrelatedFile)).toBe(true);
  });
});

describe('Update checker (semver comparison, allowlisted GitHub URLs, OS installer picker)', () => {
  it('compares semantic versions accurately with or without v-prefix', () => {
    expect(compareSemver('v1.2.0', '1.1.1')).toBe(1);
    expect(compareSemver('1.1.2', 'v1.1.1')).toBe(1);
    expect(compareSemver('v1.1.1', '1.1.1')).toBe(0);
    expect(compareSemver('1.0.9', '1.1.0')).toBe(-1);
  });

  it('picks matching OS installer asset and rejects non-repo URLs', () => {
    const fallback = 'https://github.com/roydude/html-review-bridge/releases/tag/v1.2.0';
    const assets = [
      {
        name: 'HTML-Review-Bridge-v1.2.0-mac-arm64.dmg',
        browser_download_url: 'https://github.com/roydude/html-review-bridge/releases/download/v1.2.0/HTML-Review-Bridge-v1.2.0-mac-arm64.dmg'
      },
      {
        name: 'HTML-Review-Bridge-Setup-1.2.0-win-x64.exe',
        browser_download_url: 'https://github.com/roydude/html-review-bridge/releases/download/v1.2.0/HTML-Review-Bridge-Setup-1.2.0-win-x64.exe'
      },
      {
        name: 'HTML-Review-Bridge-Chrome-Extension-v1.2.0.zip',
        browser_download_url: 'https://github.com/roydude/html-review-bridge/releases/download/v1.2.0/HTML-Review-Bridge-Chrome-Extension-v1.2.0.zip'
      }
    ];

    expect(pickInstallerDownloadUrl(assets, 'darwin', fallback)).toContain('mac-arm64.dmg');
    expect(pickInstallerDownloadUrl(assets, 'win32', fallback)).toContain('win-x64.exe');
    expect(pickInstallerDownloadUrl(assets, 'linux', fallback)).toBe(fallback);

    expect(isAllowedReleaseUrl(fallback)).toBe(true);
    expect(isAllowedReleaseUrl('https://evil.example.com/payload.dmg')).toBe(false);
    expect(
      pickInstallerDownloadUrl(
        [{ name: 'fake.dmg', browser_download_url: 'https://evil.example.com/fake.dmg' }],
        'darwin',
        fallback
      )
    ).toBe(fallback);
  });
});

describe('screen capture save and enrichment', () => {
  const selectionRect = { x: 100, y: 120, width: 60, height: 24 };
  const input = { selectionRect, body: 'Align labels', continueAnnotating: false };
  const actions = () => ({
    saveAttachments: () => [],
    watchSessionFile: vi.fn(),
    closeOverlay: vi.fn(),
    notifyHubUpdated: vi.fn()
  });
  const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));
  function snapshot(url?: string): ActiveSnapshot {
    return {
      displayId: 1, displayBounds: { x: 0, y: 0, width: 1440, height: 900 }, scaleFactor: 2,
      imageWidth: 2880, imageHeight: 1800, dataUrl: 'data:image/png;base64,synthetic',
      thumbnail: {
        getSize: () => ({ width: 2880, height: 1800 }),
        crop: (size: Electron.Rectangle) => ({ getSize: () => size, toPNG: () => TINY_PNG })
      } as unknown as Electron.NativeImage,
      page: parseCapturedPage(JSON.stringify({ url, title: 'Acme checkout' }))
    };
  }

  it('auto-links a decoded HTML path with its hash, keeping each later page and the original link distinct', () => {
    const store = new ReviewStore(makeTempDir('hrb-capture-'));
    store.updateSettings({ ocrEnabled: false });
    const callbacks = actions();
    const source = snapshot(pathToFileURL(FIXTURE_REPORT).href + '?secret=yes#section');
    const payload = rendererSnapshot(source);
    expect(payload).not.toHaveProperty('thumbnail');
    expect(payload).not.toHaveProperty('page');
    expect(payload.dataUrl).toBe(source.dataUrl);
    const first = saveScreenComment(store, source, input, callbacks);
    const session = store.getActiveSession()!;
    expect(session.canonicalPath).toBe(FIXTURE_REPORT);
    expect(session.relativePath).toBe('fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html');
    expect(first.screenContext?.relativePathHint).toBe(session.relativePath);
    expect(first.documentHashAtCreation).toBe(hashFileSha256(FIXTURE_REPORT));
    expect(first.documentHashAtCreation).toMatch(/^[a-f0-9]{64}$/);
    expect(callbacks.watchSessionFile).toHaveBeenCalledWith(FIXTURE_REPORT);
    const other = path.join(makeTempDir('acme-web-'), 'second page.htm');
    writeFileSync(other, '<title>Acme</title>');
    const second = saveScreenComment(store, snapshot(pathToFileURL(other).href), input, callbacks);
    expect(second.screenContext?.relativePathHint).toBe('second page.htm');
    expect(store.getActiveSession()?.canonicalPath).toBe(FIXTURE_REPORT);
    expect(callbacks.watchSessionFile).toHaveBeenCalledTimes(1);
    const bundle = exportBundleToFolder(store, session.id);
    for (const file of [bundle.reviewMdPath, bundle.reviewJsonPath]) {
      const content = readFileSync(file, 'utf8');
      expect(content).toContain(session.relativePath);
      expect(content).toContain('second page.htm');
      expect(content).not.toContain(path.dirname(other));
      expect(content).not.toContain(session.projectRootPath);
      expect(content).not.toMatch(/file:\/\/|secret|untitled\.html/);
    }
  });

  it('ignores inaccessible, remote or non-HTML files and preserves explicit links', () => {
    const store = new ReviewStore(makeTempDir('hrb-capture-'));
    const linked = path.join(makeTempDir('acme-web-'), 'index.html');
    writeFileSync(linked, '<title>Acme</title>');
    store.createOrGetLocalFileSession(linked);
    for (const url of ['file:///missing/acme.html', 'file://remote/acme.html', 'file:///bad%00file.htm', pathToFileURL(store.getDbFilePath()).href]) {
      expect(snapshot(url).page.localFilePath).toBeUndefined();
    }
    const source = snapshot(pathToFileURL(FIXTURE_REPORT).href);
    const comment = saveScreenComment(store, { ...source, thumbnail: null }, input, actions());
    expect(comment.screenContext?.relativePathHint).toContain('fixtures/');
    expect(store.getActiveSession()?.canonicalPath).toBe(linked);
    expect(comment.capture).toBeNull();
  });

  it('saves and closes before OCR starts, then enriches only the original capture without losing edits', async () => {
    const store = new ReviewStore(makeTempDir('hrb-capture-'));
    const callbacks = actions();
    let finish!: (result: ocr.LocalOcrResult) => void;
    const recognize = vi.spyOn(ocr, 'runLocalOcr').mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const source = snapshot('http://user:secret@localhost:5173/cart?key=secret#details');
    source.page.bounds = { x: 30, y: 10, width: 768, height: 1024 };
    const record = saveScreenComment(store, source, {
      ...input, selectionRects: [selectionRect, { ...selectionRect, x: 780 }]
    }, callbacks);
    expect(callbacks.closeOverlay).toHaveBeenCalledOnce();
    expect(recognize).not.toHaveBeenCalled();
    const saved = new ReviewStore(path.dirname(store.getDbFilePath())).getComments(record.sessionId)[0];
    expect(saved.screenContext).toMatchObject({
      selectionRect, pageUrl: 'http://localhost:5173/cart', layoutHint: '768x1024 · Tablet', ocr: null
    });
    expect(saved.screenContext?.highlightNormalizedRects).toHaveLength(2);
    expect(saved.screenContext?.contextCropRect).toEqual({ x: 0, y: 0, width: 1020, height: 324 });
    const pending = exportSingleCommentForCopy(store, record.sessionId, saved);
    expect(pending.markdown).toContain('#2 (780, 120, 60x24)');
    expect(pending.markdown).not.toMatch(/secret|untitled\.html|OCR/);
    expect(readFileSync(store.getDbFilePath(), 'utf8')).not.toContain('secret');
    await nextTurn();
    expect(recognize).toHaveBeenCalledWith(store.resolveCapturePath(record.sessionId, record.capture!.contextPngPath));
    store.updateComment(record.id, { body: 'Edited' });
    store.createScreenSession('Next');
    const external = new ReviewStore(path.dirname(store.getDbFilePath()));
    external.updateCommentStatus(record.id, 'resolved');
    finish({ text: 'Acme total', engine: 'macos-vision', confidence: 0.9 });
    await nextTurn();
    const ready = new ReviewStore(path.dirname(store.getDbFilePath())).getComments(record.sessionId)[0];
    expect(ready).toMatchObject({ body: 'Edited', status: 'resolved', screenContext: { ocr: { text: 'Acme total' } } });
    expect(exportSingleCommentForCopy(store, record.sessionId, ready).markdown).toContain('Acme total');
    expect(callbacks.notifyHubUpdated).toHaveBeenCalledOnce();
  });

  it('keeps drawing on continue, ignores stale OCR and skips OCR when disabled', async () => {
    const store = new ReviewStore(makeTempDir('hrb-capture-'));
    const callbacks = actions();
    const recognize = vi.spyOn(ocr, 'runLocalOcr').mockResolvedValue({ text: 'Stale', engine: 'macos-vision', confidence: 1 });
    const source = snapshot();
    const keepDrawing = { ...input, continueAnnotating: true };
    const removed = saveScreenComment(store, source, keepDrawing, callbacks);
    const replaced = saveScreenComment(store, source, keepDrawing, callbacks);
    store.deleteComment(removed.id);
    store.updateComment(replaced.id, { capture: null });
    store.updateSettings({ ocrEnabled: false });
    const last = saveScreenComment(store, source, keepDrawing, callbacks);
    await nextTurn();
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(callbacks.closeOverlay).not.toHaveBeenCalled();
    expect(callbacks.notifyHubUpdated).not.toHaveBeenCalled();
    expect(last.screenContext?.selectionRects).toBeUndefined();
    expect(last.screenContext?.layoutHint).toBe('1440x900 · Desktop');
    const comments = store.getComments(last.sessionId);
    expect(comments).toHaveLength(2);
    expect(comments.every((item) => !item.screenContext?.ocr)).toBe(true);
  });
});
