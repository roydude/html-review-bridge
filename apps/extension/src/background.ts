import type { NativeBridgeMessage } from '@html-review-bridge/core';

const NATIVE_HOST_NAME = 'com.htmlreviewbridge.host';

let nativePort: chrome.runtime.Port | null = null;
let desktopConnected = false;

function connectNative(): chrome.runtime.Port | null {
  if (nativePort) return nativePort;
  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
    nativePort = port;
    desktopConnected = true;

    port.onMessage.addListener((msg: NativeBridgeMessage) => {
      if (msg.type === 'command_toggle_annotate') {
        void toggleActiveTabAnnotate();
      } else if (msg.type === 'document_changed') {
        void broadcastToTabs({ ...msg, type: 'hrb_document_changed' });
      }
    });

    port.onDisconnect.addListener(() => {
      nativePort = null;
      desktopConnected = false;
    });

    port.postMessage({ type: 'ping', timestamp: Date.now() } satisfies NativeBridgeMessage);
    return port;
  } catch {
    nativePort = null;
    desktopConnected = false;
    return null;
  }
}

function sendToDesktop(msg: NativeBridgeMessage): boolean {
  const port = connectNative();
  if (!port) return false;
  try {
    port.postMessage(msg);
    return true;
  } catch {
    nativePort = null;
    desktopConnected = false;
    return false;
  }
}

async function broadcastToTabs(payload: Record<string, unknown>): Promise<void> {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
    }
  }
}

async function reportActiveTabFocus(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const fileUrlAllowed = await chrome.extension.isAllowedFileSchemeAccess();
    sendToDesktop({
      type: 'tab_focus_state',
      active: Boolean(tab && tab.url),
      url: tab?.url ?? null,
      title: tab?.title ?? null,
      fileUrlAllowed
    });
  } catch {
    // Ignore when no active window
  }
}

async function toggleActiveTabAnnotate(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'hrb_toggle_annotate' });
  } catch {
    // Content script not injected (e.g., restricted chrome:// page or file:// access disabled)
  }
}

chrome.action.onClicked.addListener(() => {
  void toggleActiveTabAnnotate();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-annotate') {
    void toggleActiveTabAnnotate();
  }
});

chrome.tabs.onActivated.addListener(() => {
  void reportActiveTabFocus();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.status === 'complete') {
    void reportActiveTabFocus();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'hrb_capture_visible_tab') {
    const windowId = sender.tab?.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
    chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ ok: false, dataUrl: null });
      } else {
        sendResponse({ ok: true, dataUrl });
      }
    });
    return true;
  }

  if (message?.type === 'hrb_sync_comment') {
    const synced = sendToDesktop({
      type: 'comment_created',
      sessionHint: {
        url: sender.tab?.url ?? null,
        title: sender.tab?.title ?? null
      },
      comment: message.comment,
      captureDataUrl: message.captureDataUrl ?? null
    });
    sendResponse({ ok: true, desktopConnected: synced });
    return false;
  }

  if (message?.type === 'hrb_get_bridge_status') {
    chrome.extension.isAllowedFileSchemeAccess().then((fileUrlAllowed) => {
      sendResponse({ desktopConnected, fileUrlAllowed });
    });
    return true;
  }

  return false;
});

connectNative();
