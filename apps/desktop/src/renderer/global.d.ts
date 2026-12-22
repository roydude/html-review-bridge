import type {
  AppLanguage,
  CommentRecord,
  CommentStatus,
  CommentTag,
  ExportBundle,
  ExportOptions,
  Rect,
  ReviewSession
} from '@html-review-bridge/core';
import type { ScreenCommentInput } from '../main/screen-comment.js';

export type HubMode = 'floating' | 'docked-right';
export type PostSendAction = 'verify' | 'resolve' | 'keep';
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
    postSendAction: PostSendAction;
    submitKey: SubmitKeyMode;
    lastOrcaSessionId?: string | null;
    ocrEnabled: boolean;
    excludeAbsolutePaths: boolean;
    exportRootDir: string;
    autoCleanupExports: boolean;
    autoResolveOnSend: boolean;
  };
  shortcutRegistered: boolean;
  extensionConnected: boolean;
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
        tag: CommentTag;
        referenceImageDataUrls?: string[];
      }) => Promise<{ ok: boolean; comment?: CommentRecord }>;
      updateComment: (
        commentId: string,
        patch: {
          body?: string;
          tag?: CommentTag;
          referenceImageDataUrls?: string[];
          removeCapture?: boolean;
          clearAttachments?: boolean;
        }
      ) => Promise<CommentRecord | null>;
      getCaptureDataUrl: (commentId: string) => Promise<CapturePreviewResult>;
      openSettings: () => Promise<boolean>;
      attachFile: (filePath: string) => Promise<ReviewSession | null>;
      pickLocalFile: () => Promise<ReviewSession | null>;
      updateStatus: (commentId: string, status: CommentStatus) => Promise<CommentRecord | null>;
      resolveAllOpen: () => Promise<{ count: number }>;
      newSession: () => Promise<ReviewSession>;
      deleteComment: (commentId: string) => Promise<boolean>;
      copyAllMarkdown: (payload?: { options?: ExportOptions; postSendAction?: PostSendAction; autoResolve?: boolean } | ExportOptions) =>
        Promise<{ ok: boolean; count?: number; outputDir?: string }>;
      copySingleComment: (commentId: string) => Promise<{ ok: boolean; hasImage?: boolean; outputDir?: string }>;
      copySingleImage: (commentId: string) => Promise<{ ok: boolean }>;
      previewExport: (options?: ExportOptions) => Promise<ExportBundle | null>;
      exportFolder: (payload?: { options?: ExportOptions; pickCustomDir?: boolean; postSendAction?: PostSendAction; autoResolve?: boolean }) => Promise<{ outputDir: string } | null>;
      exportZip: (payload?: { options?: ExportOptions; postSendAction?: PostSendAction; autoResolve?: boolean }) => Promise<{ zipPath: string } | null>;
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
      pickProjectDir: () => Promise<string | null>;
      sendToOrca: (payload: {
        orcaSessionId: string;
        kind: 'chat' | 'terminal';
        terminalHandle?: string | null;
        options?: ExportOptions;
        customNote?: string;
        postSendAction?: PostSendAction;
        autoResolve?: boolean;
      }) => Promise<{ ok: boolean; message: string; bundleDir: string }>;
      sendToClaude: (payload: {
        projectPath: string;
        sessionId?: string;
        options?: ExportOptions;
        customNote?: string;
        postSendAction?: PostSendAction;
        autoResolve?: boolean;
      }) => Promise<{ ok: boolean; message: string; bundleDir: string; isNewConversation?: boolean }>;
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
      dragHubStart: () => Promise<boolean>;
      dragHubMove: () => Promise<{ mode: HubMode }>;
      dragHubEnd: () => Promise<boolean>;
      minimizeHubToTray: () => Promise<boolean>;
      hideOnboarding: () => Promise<void>;
      onStateUpdated: (cb: () => void) => () => void;
    };
  }
}
