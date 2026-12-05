import { contextBridge, ipcRenderer } from 'electron';
import type { CommentStatus, CommentTag, ExportOptions, Rect } from '@html-review-bridge/core';

contextBridge.exposeInMainWorld('hrb', {
  getState: () => ipcRenderer.invoke('hrb:get-state'),
  getSnapshot: () => ipcRenderer.invoke('hrb:get-snapshot'),
  closeOverlay: () => ipcRenderer.invoke('hrb:close-overlay'),
  saveScreenComment: (payload: {
    selectionRect: Rect;
    body: string;
    tag: CommentTag;
    continueAnnotating: boolean;
  }) => ipcRenderer.invoke('hrb:save-screen-comment', payload),
  attachFile: (filePath: string) => ipcRenderer.invoke('hrb:attach-file', filePath),
  pickLocalFile: () => ipcRenderer.invoke('hrb:pick-local-file'),
  updateStatus: (commentId: string, status: CommentStatus) =>
    ipcRenderer.invoke('hrb:update-status', commentId, status),
  deleteComment: (commentId: string) => ipcRenderer.invoke('hrb:delete-comment', commentId),
  copyAllMarkdown: (options?: ExportOptions) => ipcRenderer.invoke('hrb:copy-all-markdown', options),
  copySingleComment: (commentId: string) => ipcRenderer.invoke('hrb:copy-single-comment', commentId),
  previewExport: (options?: ExportOptions) => ipcRenderer.invoke('hrb:preview-export', options),
  exportFolder: (options?: ExportOptions) => ipcRenderer.invoke('hrb:export-folder', options),
  exportZip: (options?: ExportOptions) => ipcRenderer.invoke('hrb:export-zip', options),
  copyText: (text: string) => ipcRenderer.invoke('hrb:copy-text', text),
  updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('hrb:update-settings', patch),
  openScreenPermissionSettings: () => ipcRenderer.invoke('hrb:open-screen-permission-settings'),
  triggerAnnotate: () => ipcRenderer.invoke('hrb:trigger-annotate'),
  setHubExpanded: (expanded: boolean) => ipcRenderer.invoke('hrb:set-hub-expanded', expanded),
  hideOnboarding: () => ipcRenderer.invoke('hrb:hide-onboarding'),
  onStateUpdated: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('hrb:state-updated', listener);
    return () => ipcRenderer.removeListener('hrb:state-updated', listener);
  }
});
