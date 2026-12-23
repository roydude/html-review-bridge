import type {
  AppLanguage,
  CommentRecord,
  CommentStatus,
  ExportBundle,
  ExportOptions,
  Rect,
  ReviewSession
} from '@html-review-bridge/core';
import type { ScreenCommentInput } from '../main/screen-comment.js';
import type { OpenHtmlResult, ViewerMode, ViewerToolbarState } from '../main/viewer.js';

export type HubMode = 'floating' | 'docked-right';
export type SubmitKeyMode = 'enter' | 'mod_enter';

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  downloadUrl: string;
  checkedAt: string;
}

export interface LaunchAtLoginState {
  supported: boolean;
  enabled: boolean;
  blockedByOs: boolean;
}

export interface DesktopState {
  activeSession: ReviewSession | null;
  sessions: ReviewSession[];
  comments: CommentRecord[];
  settings: {
    shortcut: string;
    theme: 'light' | 'dark';
    language: AppLanguage;
    hubMode: HubMode;
    submitKey: SubmitKeyMode;
    lastOrcaSessionId?: string | null;
    ocrEnabled: boolean;
    exportRootDir: string;
    autoCleanupExports: boolean;
  };
  shortcutRegistered: boolean;
  extensionConnected: boolean;
  viewerOpen: boolean;
  screenPermission: 'granted' | 'denied' | 'not-determined' | 'unknown';
  permissionPromptReason?: 'updated' | 'first_launch' | null;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  exportedBundleCount: number;
}

export interface SnapshotPayload {
  displayId: number;
  displayBounds: Rect;
  scaleFactor: number;
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
  windowTitleHint?: string | null;
  windowBounds?: Rect | null;
}

export interface CapturePreviewResult {
  primaryDataUrl: string | null;
  attachmentDataUrls: string[];
}

declare global {
  interface Window {
    hrb: {
      getState: () => Promise<DesktopState>;
      getSnapshot: () => Promise<SnapshotPayload | null>;
      closeOverlay: () => Promise<void>;
      saveScreenComment: (payload: ScreenCommentInput) => Promise<{ ok: boolean; comment?: CommentRecord }>;
      addTextComment: (payload: {
        body: string;
        referenceImageDataUrls?: string[];
      }) => Promise<{ ok: boolean; comment?: CommentRecord }>;
      updateComment: (
        commentId: string,
        patch: {
          body?: string;
          referenceImageDataUrls?: string[];
          removeCapture?: boolean;
          clearAttachments?: boolean;
        }
      ) => Promise<CommentRecord | null>;
      getCaptureDataUrl: (commentId: string) => Promise<CapturePreviewResult>;
      openSettings: () => Promise<boolean>;
      openDroppedHtml: (file: File) => Promise<OpenHtmlResult>;
      pickHtmlFile: () => Promise<OpenHtmlResult | null>;
      openSessionFile: () => Promise<OpenHtmlResult>;
      locateComment: (commentId: string) => Promise<OpenHtmlResult>;
      getViewerState: () => Promise<ViewerToolbarState>;
      setViewerMode: (mode: ViewerMode) => Promise<void>;
      reloadViewer: () => Promise<void>;
      openViewerInBrowser: () => Promise<string>;
      showDrawer: (view: 'list' | 'send') => Promise<void>;
      updateStatus: (commentId: string, status: CommentStatus) => Promise<CommentRecord | null>;
      resolveAllOpen: () => Promise<{ count: number }>;
      newSession: () => Promise<ReviewSession | null>;
      deleteComment: (commentId: string) => Promise<boolean>;
      copyAllMarkdown: (options?: ExportOptions) => Promise<{ ok: boolean; count?: number; outputDir?: string }>;
      copySingleComment: (commentId: string) => Promise<{ ok: boolean; hasImage?: boolean; outputDir?: string }>;
      copySingleImage: (commentId: string) => Promise<{ ok: boolean }>;
      previewExport: (options?: ExportOptions) => Promise<ExportBundle | null>;
      exportFolder: (options?: ExportOptions) => Promise<{ outputDir: string } | null>;
      pickExportRoot: () => Promise<DesktopState['settings'] | null>;
      cleanupExportsNow: () => Promise<{ removedCount: number }>;
      listOrcaAgents: () => Promise<{
        available: boolean;
        executable: string | null;
        agents: Array<{
          orcaSessionId: string;
          kind: 'chat' | 'terminal';
          terminalHandle?: string | null;
          agent: string;
          state: string;
          repo: string;
          workspace: string;
          title: string;
          updatedAt: number;
        }>;
        reason?: string;
      }>;
      sendToOrca: (payload: {
        orcaSessionId: string;
        kind: 'chat' | 'terminal';
        terminalHandle?: string | null;
        customNote?: string;
      }) => Promise<{ ok: boolean; message: string; bundleDir: string }>;
      getMcpConfig: () => Promise<{ scriptPath: string; configJson: string }>;
      copyText: (text: string) => Promise<boolean>;
      getLaunchAtLogin: () => Promise<LaunchAtLoginState>;
      setLaunchAtLogin: (enabled: boolean) => Promise<LaunchAtLoginState>;
      updateSettings: (patch: Record<string, unknown>) => Promise<{ settings: DesktopState['settings']; shortcutRegistered: boolean }>;
      openScreenPermissionSettings: () => Promise<boolean>;
      resetScreenPermission: (payload?: { fromOverlay?: boolean }) => Promise<{ ok: boolean; resetOk: boolean }>;
      relaunchApp: () => Promise<boolean>;
      checkForUpdates: () => Promise<UpdateInfo | null>;
      openUpdateDownload: (url?: string) => Promise<boolean>;
      openExtensionFolder: () => Promise<{ ok: boolean; path?: string }>;
      triggerAnnotate: () => Promise<void>;
      setHubExpanded: (expanded: boolean) => Promise<boolean>;
      setHubMode: (mode: HubMode, expanded?: boolean) => Promise<boolean>;
      setIgnoreMouseEvents: (ignore: boolean) => Promise<boolean>;
      setDropZoneOpen: (open: boolean) => Promise<void>;
      dragHubStart: () => Promise<boolean>;
      dragHubMove: () => Promise<{ mode: HubMode }>;
      dragHubEnd: () => Promise<boolean>;
      minimizeHubToTray: () => Promise<boolean>;
      hideOnboarding: () => Promise<void>;
      onDrawerRequest: (cb: (view: 'list' | 'send' | 'close') => void) => () => void;
      onDropLeft: (cb: () => void) => () => void;
      onStateUpdated: (cb: () => void) => () => void;
    };
  }
}
