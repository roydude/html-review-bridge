import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { CommentStatus, ExportOptions } from '@html-review-bridge/core';
import type { ScreenCommentInput } from '../main/screen-comment.js';
import type { ViewerMode } from '../main/viewer.js';

contextBridge.exposeInMainWorld('hrb', {
  getState: () => ipcRenderer.invoke('hrb:get-state'),
  getSnapshot: () => ipcRenderer.invoke('hrb:get-snapshot'),
  closeOverlay: () => ipcRenderer.invoke('hrb:close-overlay'),
  saveScreenComment: (payload: ScreenCommentInput) => ipcRenderer.invoke('hrb:save-screen-comment', payload),
  addTextComment: (payload: {
    body: string;
    referenceImageDataUrls?: string[];
  }) => ipcRenderer.invoke('hrb:add-text-comment', payload),
  updateComment: (
    commentId: string,
    patch: {
      body?: string;
      referenceImageDataUrls?: string[];
      removeCapture?: boolean;
      clearAttachments?: boolean;
    }
  ) => ipcRenderer.invoke('hrb:update-comment', commentId, patch),
  getCaptureDataUrl: (commentId: string) => ipcRenderer.invoke('hrb:get-capture-data-url', commentId),
  openSettings: () => ipcRenderer.invoke('hrb:open-settings'),
  openDroppedHtml: (file: File) => ipcRenderer.invoke('hrb:open-html-file', webUtils.getPathForFile(file)),
  pickHtmlFile: () => ipcRenderer.invoke('hrb:pick-html-file'),
  openSessionFile: () => ipcRenderer.invoke('hrb:open-session-file'),
  locateComment: (commentId: string) => ipcRenderer.invoke('hrb:locate-comment', commentId),
  getViewerState: () => ipcRenderer.invoke('hrb:viewer-state'),
  setViewerMode: (mode: ViewerMode) => ipcRenderer.invoke('hrb:viewer-set-mode', mode),
  reloadViewer: () => ipcRenderer.invoke('hrb:viewer-reload'),
  openViewerInBrowser: () => ipcRenderer.invoke('hrb:viewer-open-in-browser'),
  showDrawer: (view: 'list' | 'send') => ipcRenderer.invoke('hrb:viewer-show-drawer', view),
  updateStatus: (commentId: string, status: CommentStatus) =>
    ipcRenderer.invoke('hrb:update-status', commentId, status),
  resolveAllOpen: () => ipcRenderer.invoke('hrb:resolve-all-open'),
  newSession: () => ipcRenderer.invoke('hrb:new-session'),
  deleteComment: (commentId: string) => ipcRenderer.invoke('hrb:delete-comment', commentId),
  copyAllMarkdown: (options?: ExportOptions) => ipcRenderer.invoke('hrb:copy-all-markdown', options),
  copySingleComment: (commentId: string) => ipcRenderer.invoke('hrb:copy-single-comment', commentId),
  copySingleImage: (commentId: string) => ipcRenderer.invoke('hrb:copy-single-image', commentId),
  previewExport: (options?: ExportOptions) => ipcRenderer.invoke('hrb:preview-export', options),
  exportFolder: (options?: ExportOptions) => ipcRenderer.invoke('hrb:export-folder', options),
  pickExportRoot: () => ipcRenderer.invoke('hrb:pick-export-root'),
  cleanupExportsNow: () => ipcRenderer.invoke('hrb:cleanup-exports-now'),
  listOrcaAgents: () => ipcRenderer.invoke('hrb:list-orca-agents'),
  sendToOrca: (payload: {
    orcaSessionId: string;
    kind: 'chat' | 'terminal';
    terminalHandle?: string | null;
    customNote?: string;
  }) => ipcRenderer.invoke('hrb:send-to-orca', payload),
  getMcpConfig: () => ipcRenderer.invoke('hrb:get-mcp-config'),
  copyText: (text: string) => ipcRenderer.invoke('hrb:copy-text', text),
  getLaunchAtLogin: () => ipcRenderer.invoke('hrb:get-launch-at-login'),
  setLaunchAtLogin: (enabled: boolean) => ipcRenderer.invoke('hrb:set-launch-at-login', enabled),
  updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('hrb:update-settings', patch),
  openScreenPermissionSettings: () => ipcRenderer.invoke('hrb:open-screen-permission-settings'),
  resetScreenPermission: (payload?: { fromOverlay?: boolean }) =>
    ipcRenderer.invoke('hrb:reset-screen-permission', payload),
  relaunchApp: () => ipcRenderer.invoke('hrb:relaunch-app'),
  checkForUpdates: () => ipcRenderer.invoke('hrb:check-for-updates'),
  openUpdateDownload: (url?: string) => ipcRenderer.invoke('hrb:open-update-download', url),
  openExtensionFolder: () => ipcRenderer.invoke('hrb:open-extension-folder'),
  triggerAnnotate: () => ipcRenderer.invoke('hrb:trigger-annotate'),
  setHubExpanded: (expanded: boolean) => ipcRenderer.invoke('hrb:set-hub-expanded', expanded),
  setHubMode: (mode: 'floating' | 'docked-right', expanded?: boolean) =>
    ipcRenderer.invoke('hrb:set-hub-mode', mode, expanded),
  setIgnoreMouseEvents: (ignore: boolean) => ipcRenderer.invoke('hrb:set-ignore-mouse-events', ignore),
  setDropZoneOpen: (open: boolean) => ipcRenderer.invoke('hrb:set-drop-zone-open', open),
  dragHubStart: () => ipcRenderer.invoke('hrb:drag-hub-start'),
  dragHubMove: () => ipcRenderer.invoke('hrb:drag-hub-move'),
  dragHubEnd: () => ipcRenderer.invoke('hrb:drag-hub-end'),
  minimizeHubToTray: () => ipcRenderer.invoke('hrb:minimize-hub-to-tray'),
  hideOnboarding: () => ipcRenderer.invoke('hrb:hide-onboarding'),
  onDrawerRequest: (cb: (view: 'list' | 'send' | 'close') => void) => {
    const listener = (_event: unknown, view: 'list' | 'send' | 'close') => cb(view);
    ipcRenderer.on('hrb:drawer-request', listener);
    return () => ipcRenderer.removeListener('hrb:drawer-request', listener);
  },
  onDropLeft: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('hrb:drop-left', listener);
    return () => ipcRenderer.removeListener('hrb:drop-left', listener);
  },
  onStateUpdated: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('hrb:state-updated', listener);
    return () => ipcRenderer.removeListener('hrb:state-updated', listener);
  }
});
