import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LAUNCHED_AT_LOGIN_ARG,
  readLaunchAtLogin,
  reconcileLaunchAtLogin,
  setLaunchAtLogin,
  wasLaunchedAtLogin,
  type LoginItemHost
} from '../src/main/login-item.js';
import { ReviewStore } from '../src/main/store.js';

const MAC_EXEC = '/Applications/HTML Review Bridge.app/Contents/MacOS/HTML Review Bridge';
const WIN_EXEC = 'C:\\Programs\\HTML Review Bridge\\HTML Review Bridge.exe';

interface FakeOs {
  openAtLogin: boolean;
  status: string;
  executableWillLaunchAtLogin: boolean;
  wasOpenedAtLogin: boolean;
}

function fakeHost(platform: NodeJS.Platform, initial: Partial<FakeOs> = {}, overrides: Partial<LoginItemHost> = {}) {
  const osState: FakeOs = {
    openAtLogin: false,
    status: 'not-found',
    executableWillLaunchAtLogin: false,
    wasOpenedAtLogin: false,
    ...initial
  };
  const setLoginItemSettings = vi.fn(({ openAtLogin }: { openAtLogin?: boolean }) => {
    // macOS refuses to re-enable an item the user switched off in System Settings.
    if (platform === 'darwin' && openAtLogin && osState.status === 'requires-approval') return;
    osState.openAtLogin = Boolean(openAtLogin);
    osState.executableWillLaunchAtLogin = Boolean(openAtLogin);
    osState.status = openAtLogin ? 'enabled' : 'not-registered';
  });
  const getLoginItemSettings = vi.fn(() => ({ ...osState }));
  const host = {
    app: { isPackaged: true, getLoginItemSettings, setLoginItemSettings },
    platform,
    execPath: platform === 'win32' ? WIN_EXEC : MAC_EXEC,
    ...overrides
  } as unknown as LoginItemHost;
  return { host, osState, setLoginItemSettings, getLoginItemSettings };
}

describe('Launch at login', () => {
  let dir: string;
  let store: ReviewStore;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'hrb-login-item-'));
    store = new ReviewStore(dir);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('registers by default on the first run of a build and only once', () => {
    const { host, setLoginItemSettings } = fakeHost('darwin');
    reconcileLaunchAtLogin(host, store, 'build-1');
    reconcileLaunchAtLogin(host, store, 'build-1');
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
    expect(readLaunchAtLogin(host)).toEqual({ supported: true, enabled: true, blockedByOs: false });
  });

  it('restores a registration lost by an app update, but keeps an opt-out across updates', () => {
    const { host, osState, setLoginItemSettings } = fakeHost('darwin');
    reconcileLaunchAtLogin(host, store, 'build-1');
    Object.assign(osState, { openAtLogin: false, status: 'not-registered' });
    reconcileLaunchAtLogin(host, store, 'build-2');
    expect(osState.openAtLogin).toBe(true);

    setLaunchAtLogin(host, store, false);
    setLoginItemSettings.mockClear();
    reconcileLaunchAtLogin(host, new ReviewStore(dir), 'build-3');
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(osState.openAtLogin).toBe(false);
  });

  it('never undoes an item removed or switched off in macOS System Settings', () => {
    for (const status of ['not-registered', 'requires-approval']) {
      const { host, osState, setLoginItemSettings } = fakeHost('darwin');
      store.updateSettings({ launchAtLogin: true, launchAtLoginBuild: null });
      reconcileLaunchAtLogin(host, store, 'build-1');
      Object.assign(osState, { openAtLogin: false, status });
      setLoginItemSettings.mockClear();
      reconcileLaunchAtLogin(host, store, 'build-1');
      reconcileLaunchAtLogin(host, store, 'build-2');
      expect(setLoginItemSettings).not.toHaveBeenCalled();
      expect(store.getSettings().launchAtLogin).toBe(false);
    }
  });

  it('reports a macOS item that still needs approval after turning it on', () => {
    const { host } = fakeHost('darwin', { status: 'requires-approval' });
    expect(setLaunchAtLogin(host, store, true)).toEqual({ supported: true, enabled: false, blockedByOs: true });
  });

  it('quotes the Windows path, reads it back identically, and detects Startup Apps opt-out', () => {
    const { host, osState, setLoginItemSettings, getLoginItemSettings } = fakeHost('win32');
    setLaunchAtLogin(host, store, true);
    const command = { path: `"${WIN_EXEC}"`, args: [LAUNCHED_AT_LOGIN_ARG] };
    expect(setLoginItemSettings).toHaveBeenCalledWith({ openAtLogin: true, ...command });
    expect(getLoginItemSettings).toHaveBeenLastCalledWith(command);
    osState.executableWillLaunchAtLogin = false;
    expect(readLaunchAtLogin(host)).toEqual({ supported: true, enabled: false, blockedByOs: true });
  });

  it('leaves the OS and saved preference alone for dev runs and disk image copies', () => {
    const dev = fakeHost('darwin');
    dev.host.app = { ...dev.host.app, isPackaged: false };
    const dmg = fakeHost('darwin', {}, { execPath: `/Volumes/HTML Review Bridge${MAC_EXEC}` });
    const translocated = fakeHost('darwin', {}, { execPath: `/private/var/folders/x/AppTranslocation/1/d${MAC_EXEC}` });
    for (const { host, setLoginItemSettings } of [dev, dmg, translocated]) {
      reconcileLaunchAtLogin(host, store, 'build-1');
      expect(setLaunchAtLogin(host, store, false).supported).toBe(false);
      expect(setLoginItemSettings).not.toHaveBeenCalled();
    }
    expect(store.getSettings()).toMatchObject({ launchAtLogin: true, launchAtLoginBuild: null });
  });

  it('detects sign-in launches on both platforms', () => {
    expect(wasLaunchedAtLogin(fakeHost('darwin', { wasOpenedAtLogin: true }).host, [])).toBe(true);
    expect(wasLaunchedAtLogin(fakeHost('darwin').host, [])).toBe(false);
    expect(wasLaunchedAtLogin(fakeHost('win32').host, [WIN_EXEC, LAUNCHED_AT_LOGIN_ARG])).toBe(true);
    expect(wasLaunchedAtLogin(fakeHost('win32').host, [WIN_EXEC])).toBe(false);
  });
});
