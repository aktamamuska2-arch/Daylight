import { WindowMode } from '../../types';
import { isTauriRuntime } from './runtime';

export interface PlatformCapabilities {
  runtime: 'browser' | 'tauri';
  supportsAlwaysOnTop: boolean;
  supportsSystemTray: boolean;
  supportsGlobalShortcut: boolean;
  supportsNativeNotifications: boolean;
  supportsAutostart: boolean;
  supportsCredentialVault: boolean;
}

export interface GlobalShortcutConfig {
  toggleWindow: string;
  quickNote: string;
  quickTask: string;
}

export interface GlobalShortcutResult {
  registered: Record<keyof GlobalShortcutConfig, boolean>;
  errors: Partial<Record<keyof GlobalShortcutConfig, string>>;
}

export interface DesktopEventCallbacks {
  onTrayAction: (action: string) => void;
  onWindowMoved: (pos: { x: number; y: number }) => void;
  onWindowResized: (size: { width: number; height: number }) => void;
  onReminderFired: (payload: { id: string; title: string; message: string }) => void;
}

export interface PlatformAdapter {
  getCapabilities(): PlatformCapabilities;
  applyWindowMode(
    mode: WindowMode,
    width: number,
    height: number,
    alwaysOnTop: boolean,
    x?: number | null,
    y?: number | null
  ): Promise<void>;
  setAlwaysOnTop(enabled: boolean): Promise<boolean>;
  setCloseToTray(enabled: boolean): Promise<void>;
  syncAutostart(enabled: boolean): Promise<boolean>;
  isAutostartEnabled(): Promise<boolean>;
  registerGlobalShortcuts(
    config: GlobalShortcutConfig,
    handlers: {
      onToggleWindow: () => void;
      onQuickNote: () => void;
      onQuickTask: () => void;
    }
  ): Promise<GlobalShortcutResult>;
  showMainWindow(): Promise<void>;
  toggleMainWindowVisibility(): Promise<void>;
  subscribeDesktopEvents(callbacks: DesktopEventCallbacks): Promise<() => void>;
}

class BrowserPlatformAdapter implements PlatformAdapter {
  getCapabilities(): PlatformCapabilities {
    return {
      runtime: 'browser',
      supportsAlwaysOnTop: false,
      supportsSystemTray: false,
      supportsGlobalShortcut: false,
      supportsNativeNotifications:
        typeof window !== 'undefined' && 'Notification' in window,
      supportsAutostart: false,
      supportsCredentialVault: false,
    };
  }

  async applyWindowMode(
    _mode: WindowMode,
    _width: number,
    _height: number,
    _alwaysOnTop: boolean,
    _x?: number | null,
    _y?: number | null
  ): Promise<void> {
    // Handled via WindowShell CSS dimensions in browser preview.
  }

  async setAlwaysOnTop(_enabled: boolean): Promise<boolean> {
    return false;
  }

  async setCloseToTray(_enabled: boolean): Promise<void> {}

  async syncAutostart(_enabled: boolean): Promise<boolean> {
    return false;
  }

  async isAutostartEnabled(): Promise<boolean> {
    return false;
  }

  async registerGlobalShortcuts(): Promise<GlobalShortcutResult> {
    return {
      registered: { toggleWindow: false, quickNote: false, quickTask: false },
      errors: {},
    };
  }

  async showMainWindow(): Promise<void> {}

  async toggleMainWindowVisibility(): Promise<void> {}

  async subscribeDesktopEvents(): Promise<() => void> {
    return () => {};
  }
}

class TauriPlatformAdapter implements PlatformAdapter {
  getCapabilities(): PlatformCapabilities {
    return {
      runtime: 'tauri',
      supportsAlwaysOnTop: true,
      supportsSystemTray: true,
      supportsGlobalShortcut: true,
      supportsNativeNotifications: true,
      supportsAutostart: true,
      supportsCredentialVault: true,
    };
  }

  async applyWindowMode(
    mode: WindowMode,
    width: number,
    height: number,
    alwaysOnTop: boolean,
    x?: number | null,
    y?: number | null
  ): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('apply_native_window_geometry', {
      mode,
      width,
      height,
      alwaysOnTop,
      x: x ?? null,
      y: y ?? null,
    });
  }

  async setAlwaysOnTop(enabled: boolean): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_native_always_on_top', { enabled });
    return enabled;
  }

  async setCloseToTray(enabled: boolean): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_close_to_tray_flag', { enabled });
  }

  async syncAutostart(enabled: boolean): Promise<boolean> {
    const autostart = await import('@tauri-apps/plugin-autostart');
    if (enabled) {
      await autostart.enable();
    } else {
      await autostart.disable();
    }
    return autostart.isEnabled();
  }

  async isAutostartEnabled(): Promise<boolean> {
    const autostart = await import('@tauri-apps/plugin-autostart');
    return autostart.isEnabled();
  }

  async registerGlobalShortcuts(
    config: GlobalShortcutConfig,
    handlers: {
      onToggleWindow: () => void;
      onQuickNote: () => void;
      onQuickTask: () => void;
    }
  ): Promise<GlobalShortcutResult> {
    const gs = await import('@tauri-apps/plugin-global-shortcut');
    try {
      await gs.unregisterAll();
    } catch {
      // Ignore cleanup errors if nothing was registered
    }

    const registered: Record<keyof GlobalShortcutConfig, boolean> = {
      toggleWindow: false,
      quickNote: false,
      quickTask: false,
    };
    const errors: Partial<Record<keyof GlobalShortcutConfig, string>> = {};

    const entries: Array<{
      key: keyof GlobalShortcutConfig;
      shortcut: string;
      callback: () => void;
    }> = [
      { key: 'toggleWindow', shortcut: config.toggleWindow.trim(), callback: handlers.onToggleWindow },
      { key: 'quickNote', shortcut: config.quickNote.trim(), callback: handlers.onQuickNote },
      { key: 'quickTask', shortcut: config.quickTask.trim(), callback: handlers.onQuickTask },
    ];

    const seen = new Set<string>();
    for (const item of entries) {
      if (!item.shortcut) continue;
      const normalized = item.shortcut.toLowerCase();
      if (seen.has(normalized)) {
        errors[item.key] = `Shortcut "${item.shortcut}" duplicates another Daylight shortcut.`;
        continue;
      }
      seen.add(normalized);

      try {
        await gs.register(item.shortcut, (event) => {
          if (event.state === 'Pressed') {
            item.callback();
          }
        });
        registered[item.key] = true;
      } catch (err) {
        errors[item.key] =
          err instanceof Error
            ? `Failed to register "${item.shortcut}": ${err.message}`
            : `Failed to register "${item.shortcut}" (may already be claimed by another app).`;
      }
    }

    return { registered, errors };
  }

  async showMainWindow(): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('show_main_window');
  }

  async toggleMainWindowVisibility(): Promise<void> {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    const visible = await win.isVisible();
    const minimized = await win.isMinimized();
    if (visible && !minimized) {
      await win.hide();
    } else {
      await this.showMainWindow();
    }
  }

  async subscribeDesktopEvents(callbacks: DesktopEventCallbacks): Promise<() => void> {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisteners = await Promise.all([
      listen<string>('daylight://tray-action', (event) => {
        callbacks.onTrayAction(event.payload);
      }),
      listen<{ x: number; y: number }>('daylight://window-moved', (event) => {
        callbacks.onWindowMoved(event.payload);
      }),
      listen<{ width: number; height: number }>('daylight://window-resized', (event) => {
        callbacks.onWindowResized(event.payload);
      }),
      listen<{ id: string; title: string; message: string }>(
        'daylight://reminder-fired',
        (event) => {
          callbacks.onReminderFired(event.payload);
        }
      ),
    ]);

    return () => {
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }
}

export const platformAdapter: PlatformAdapter = isTauriRuntime()
  ? new TauriPlatformAdapter()
  : new BrowserPlatformAdapter();
