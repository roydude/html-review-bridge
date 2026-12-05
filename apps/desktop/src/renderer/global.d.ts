import type {
  CommentRecord,
  CommentStatus,
  CommentTag,
  ExportBundle,
  ExportOptions,
  Rect,
  ReviewSession
} from '@html-review-bridge/core';

export interface DesktopState {
  activeSession: ReviewSession | null;
  sessions: ReviewSession[];
  comments: CommentRecord[];
  settings: {
    shortcut: string;
    theme: 'light' | 'dark';
    ocrEnabled: boolean;
    excludeAbsolutePaths: boolean;
  };
  shortcutRegistered: boolean;
  extensionConnected: boolean;
  screenPermission: 'granted' | 'denied' | 'not-determined' | 'unknown';
}

export interface SnapshotPayload {
  displayId: number;
  displayBounds: Rect;
  scaleFactor: number;
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
}

declare global {
  interface Window {
    hrb: {
      getState: () => Promise<DesktopState>;
      getSnapshot: () => Promise<SnapshotPayload | null>;
      closeOverlay: () => Promise<void>;
      saveScreenComment: (payload: {
        selectionRect: Rect;
        body: string;
        tag: CommentTag;
        continueAnnotating: boolean;
      }) => Promise<{ ok: boolean; comment?: CommentRecord }>;
      attachFile: (filePath: string) => Promise<ReviewSession | null>;
      pickLocalFile: () => Promise<ReviewSession | null>;
      updateStatus: (commentId: string, status: CommentStatus) => Promise<CommentRecord | null>;
      deleteComment: (commentId: string) => Promise<boolean>;
      copyAllMarkdown: (options?: ExportOptions) => Promise<{ ok: boolean; count?: number }>;
      copySingleComment: (commentId: string) => Promise<{ ok: boolean }>;
      previewExport: (options?: ExportOptions) => Promise<ExportBundle | null>;
      exportFolder: (options?: ExportOptions) => Promise<{ outputDir: string } | null>;
      exportZip: (options?: ExportOptions) => Promise<{ zipPath: string } | null>;
      listOrcaAgents: () => Promise<{
        available: boolean;
        executable: string | null;
        agents: Array<{
          orcaSessionId: string;
          kind: 'chat' | 'terminal';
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
        options?: ExportOptions;
        customNote?: string;
      }) => Promise<{ ok: boolean; message: string; bundleDir: string }>;
      sendToClaude: (payload: {
        projectPath: string;
        sessionId?: string;
        options?: ExportOptions;
        customNote?: string;
      }) => Promise<{ ok: boolean; message: string; bundleDir: string; isNewConversation?: boolean }>;
      getMcpConfig: () => Promise<{ scriptPath: string; configJson: string }>;
      copyText: (text: string) => Promise<boolean>;
      updateSettings: (patch: Record<string, unknown>) => Promise<{ settings: DesktopState['settings']; shortcutRegistered: boolean }>;
      openScreenPermissionSettings: () => Promise<boolean>;
      triggerAnnotate: () => Promise<void>;
      setHubExpanded: (expanded: boolean) => Promise<boolean>;
      hideOnboarding: () => Promise<void>;
      onStateUpdated: (cb: () => void) => () => void;
    };
  }
}
