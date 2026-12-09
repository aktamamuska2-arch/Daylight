import { WindowMode } from '../../types';

export interface PlatformCapabilities {
  runtime: 'browser' | 'tauri';
  supportsAlwaysOnTop: boolean;
  supportsSystemTray: boolean;
  supportsGlobalShortcut: boolean;
  supportsNativeNotifications: boolean;
}

export interface PlatformAdapter {
  getCapabilities(): PlatformCapabilities;
  setWindowModePreference(mode: WindowMode, width: number, height: number): Promise<void>;
  setAlwaysOnTop(enabled: boolean): Promise<boolean>;
  registerGlobalShortcut(accelerator: string): Promise<boolean>;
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
    };
  }

  async setWindowModePreference(
    _mode: WindowMode,
    _width: number,
    _height: number
  ): Promise<void> {
    // In browser preview, WindowShell handles CSS frame dimensions.
    // In Tauri 2, this method invokes `getCurrentWindow().setSize(...)`.
  }

  async setAlwaysOnTop(_enabled: boolean): Promise<boolean> {
    // Not supported in standard browser windows; reserved for Tauri 2 desktop integration.
    return false;
  }

  async registerGlobalShortcut(_accelerator: string): Promise<boolean> {
    // Not supported in standard browser windows; reserved for Tauri 2 global-shortcut plugin.
    return false;
  }
}

export const platformAdapter: PlatformAdapter = new BrowserPlatformAdapter();
