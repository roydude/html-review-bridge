import type { App } from 'electron';
import type { ReviewStore } from './store.js';

/** Passed by the Windows Run entry so a sign-in launch can be told apart from a manual one. */
export const LAUNCHED_AT_LOGIN_ARG = '--launched-at-login';

export type LoginItemApp = Pick<App, 'isPackaged' | 'getLoginItemSettings' | 'setLoginItemSettings'>;

export interface LoginItemHost {
  app: LoginItemApp;
  platform: NodeJS.Platform;
  execPath: string;
}

export interface LaunchAtLoginState {
  /** False for dev runs, unsupported platforms, and copies running straight from a macOS disk image. */
  supported: boolean;
  enabled: boolean;
  /** Registered by the app but switched off in macOS Login Items or Windows Startup Apps. */
  blockedByOs: boolean;
}

function isSupported({ app, platform, execPath }: LoginItemHost): boolean {
  if (!app.isPackaged) return false;
  if (platform === 'win32') return true;
  // A path inside a mounted DMG or a Gatekeeper-translocated copy is gone after reboot.
  return platform === 'darwin' && !execPath.startsWith('/Volumes/') && !execPath.includes('/AppTranslocation/');
}

/** Electron writes the Windows path verbatim, so it must be quoted to survive spaces. */
function windowsLaunchCommand({ platform, execPath }: LoginItemHost): { path?: string; args?: string[] } {
  return platform === 'win32' ? { path: `"${execPath}"`, args: [LAUNCHED_AT_LOGIN_ARG] } : {};
}

export function readLaunchAtLogin(host: LoginItemHost): LaunchAtLoginState {
  if (!isSupported(host)) return { supported: false, enabled: false, blockedByOs: false };
  const current = host.app.getLoginItemSettings(windowsLaunchCommand(host));
  if (host.platform === 'win32') {
    return {
      supported: true,
      enabled: current.openAtLogin && current.executableWillLaunchAtLogin,
      blockedByOs: current.openAtLogin && !current.executableWillLaunchAtLogin
    };
  }
  return {
    supported: true,
    enabled: current.openAtLogin,
    blockedByOs: current.status === 'requires-approval'
  };
}

function applyLaunchAtLogin(host: LoginItemHost, enabled: boolean): LaunchAtLoginState {
  host.app.setLoginItemSettings({ openAtLogin: enabled, ...windowsLaunchCommand(host) });
  return readLaunchAtLogin(host);
}

export function setLaunchAtLogin(host: LoginItemHost, store: ReviewStore, enabled: boolean): LaunchAtLoginState {
  if (!isSupported(host)) return readLaunchAtLogin(host);
  store.updateSettings({ launchAtLogin: enabled });
  return applyLaunchAtLogin(host, enabled);
}

/**
 * Runs once per app start. A new build registers itself when the saved preference is on, because
 * replacing the app can drop the OS registration. Within the same build the OS state wins, so
 * turning the item off in System Settings or Task Manager is never undone by the app.
 */
export function reconcileLaunchAtLogin(host: LoginItemHost, store: ReviewStore, buildFingerprint: string): void {
  const state = readLaunchAtLogin(host);
  if (!state.supported) return;
  const { launchAtLogin, launchAtLoginBuild } = store.getSettings();
  if (launchAtLoginBuild !== buildFingerprint) {
    if (launchAtLogin && !state.enabled && !state.blockedByOs) applyLaunchAtLogin(host, true);
    store.updateSettings({ launchAtLoginBuild: buildFingerprint });
  } else if (launchAtLogin !== state.enabled) {
    store.updateSettings({ launchAtLogin: state.enabled });
  }
}

export function wasLaunchedAtLogin(host: LoginItemHost, argv: string[]): boolean {
  if (host.platform === 'win32') return argv.includes(LAUNCHED_AT_LOGIN_ARG);
  return host.platform === 'darwin' && host.app.getLoginItemSettings().wasOpenedAtLogin;
}
