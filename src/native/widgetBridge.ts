import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

export type NativeShortcutAction = 'add' | 'today' | 'totais';

export const WIDGET_SNAPSHOT_STORAGE_KEY = 'horizonte_widget_snapshot';

interface WidgetBridgePlugin {
  updateSnapshot(options: { snapshotJson: string }): Promise<void>;
  consumePendingAction(): Promise<{ action?: string | null }>;
  addListener(
    eventName: 'shortcutAction',
    listenerFunc: (data: { action: string }) => void
  ): Promise<PluginListenerHandle>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Pure parser that normalizes action strings or URLs sent by
 * Android AppWidgets, App Shortcuts, or PWA shortcuts.
 */
export function parseShortcutAction(raw: string | null | undefined): NativeShortcutAction | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  if (trimmed === 'add' || trimmed === 'lancar' || trimmed === 'lançar') {
    return 'add';
  }
  if (trimmed === 'today' || trimmed === 'hoje' || trimmed === 'saldos') {
    return 'today';
  }
  if (trimmed === 'totais' || trimmed === 'totals') {
    return 'totais';
  }

  try {
    const parsed = new URL(trimmed, 'https://horizontedesaldos.local');
    const actionParam = parsed.searchParams.get('action');
    const tabParam = parsed.searchParams.get('tab');
    const hostOrPath = `${parsed.hostname}${parsed.pathname}`.replace(/\/+/g, '/');

    if (actionParam === 'add' || hostOrPath.endsWith('/add') || hostOrPath === 'add') {
      return 'add';
    }
    if (actionParam === 'today' || hostOrPath.endsWith('/today') || hostOrPath === 'today') {
      return 'today';
    }
    if (tabParam === 'totais' || hostOrPath.endsWith('/totais') || hostOrPath === 'totais') {
      return 'totais';
    }
  } catch {
    // Fallback string matching below
  }

  if (trimmed.includes('action=add')) return 'add';
  if (trimmed.includes('action=today')) return 'today';
  if (trimmed.includes('tab=totais')) return 'totais';

  return null;
}

/**
 * Sends the latest Horizonte widget snapshot JSON to native Android SharedPreferences
 * and triggers an immediate AppWidget update. Safely no-ops on web/PWA.
 */
export async function syncWidgetSnapshotToNative(snapshotJson?: string): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const payload = snapshotJson ?? window.localStorage.getItem(WIDGET_SNAPSHOT_STORAGE_KEY);
    if (!payload) return;
    await WidgetBridge.updateSnapshot({ snapshotJson: payload });
  } catch {
    // Never break web or native UI if plugin bridge is unavailable
  }
}

/**
 * Keeps the Android StatusBar matched to the active app theme (dark by default).
 * Safely no-ops on web/PWA.
 */
export async function configureNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    if (theme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#111315' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
    }
  } catch {
    // Ignore on platforms where StatusBar API is restricted
  }
}

/**
 * Subscribes to native commands from the Android Home Screen Widget and App Shortcuts
 * (both cold-start and warm onNewIntent), and syncs the widget snapshot on resume.
 */
export function registerNativeBridgeListeners(
  onAction: (action: NativeShortcutAction) => void
): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const handleRawAction = (raw?: string | null) => {
    if (disposed) return;
    const action = parseShortcutAction(raw);
    if (action) onAction(action);
  };

  // Sync current snapshot immediately on app launch
  void syncWidgetSnapshotToNative();

  // Consume any pending action sent while the WebView was booting (cold start)
  void WidgetBridge.consumePendingAction()
    .then((result) => handleRawAction(result?.action))
    .catch(() => {});

  // Listen to live shortcut/widget intents while WebView is already running (onNewIntent)
  void WidgetBridge.addListener('shortcutAction', (data) => {
    handleRawAction(data?.action);
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  // Handle deep-link URIs (e.g. horizonte://add, horizonte://today, horizonte://totais)
  void CapApp.addListener('appUrlOpen', (data) => {
    handleRawAction(data?.url);
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  // Re-sync widget snapshot whenever the app returns to foreground
  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive && !disposed) {
      void syncWidgetSnapshotToNative();
    }
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  return () => {
    disposed = true;
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
  };
}

/**
 * Intercepts the Android hardware/gesture Back button.
 * Returning `true` from `onBackPress` indicates the app handled navigation internally;
 * returning `false` exits the app cleanly.
 */
export function registerAndroidBackButton(onBackPress: () => boolean): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  void CapApp.addListener('backButton', () => {
    const handled = onBackPress();
    if (!handled) {
      void CapApp.exitApp().catch(() => {});
    }
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handle = h;
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove().catch(() => {});
    }
  };
}
