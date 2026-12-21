import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

import type { ScheduledNotificationItem } from '../types/finance';

export type NativeShortcutAction =
  | 'add'
  | 'today'
  | 'hoje'
  | 'ver_dia'
  | 'diario'
  | 'totais'
  | 'lancar_entrada'
  | 'lancar_saida'
  | 'lancar_diario'
  | 'lancar_extra'
  | 'lancar_cartao'
  | 'lancar_principal';

export interface WidgetActionPayload {
  action: NativeShortcutAction;
  date?: string; // Optional YYYY-MM-DD when tapping a day strip in Saldos widget or a notification
}

export interface NativeNotificationPermissionResult {
  granted: boolean;
  systemEnabled: boolean;
  status: 'granted' | 'denied' | 'prompt' | 'unsupported';
}

export type NativeHapticStyle = 'light' | 'medium' | 'success' | 'warning';

export const WIDGET_SNAPSHOT_STORAGE_KEY = 'horizonte_widget_snapshot';

export interface NativeSaveFileOptions {
  fileName: string;
  mimeType: string;
  contentText?: string;
  contentBase64?: string;
}

export interface NativeSaveFileResult {
  saved: boolean;
  cancelled: boolean;
  fileName?: string;
}

export interface NativeShareFileOptions {
  fileName: string;
  mimeType: string;
  title?: string;
  contentText?: string;
  contentBase64?: string;
}

export interface NativeShareFileResult {
  shared: boolean;
  fallbackText?: boolean;
  fileName?: string;
}

interface WidgetBridgePlugin {
  updateSnapshot(options: { snapshotJson: string }): Promise<void>;
  consumePendingAction(): Promise<{ action?: string | null; date?: string | null }>;
  saveFile(options: NativeSaveFileOptions): Promise<NativeSaveFileResult>;
  shareFile(options: NativeShareFileOptions): Promise<NativeShareFileResult>;
  checkNotificationPermission(): Promise<NativeNotificationPermissionResult>;
  requestNotificationPermission(): Promise<NativeNotificationPermissionResult>;
  scheduleNotifications(options: { itemsJson: string }): Promise<{ scheduled: number }>;
  cancelAllNotifications(): Promise<{ cancelled: boolean }>;
  sendTestNotification(): Promise<{ sent: boolean }>;
  triggerHaptic(options: { style: NativeHapticStyle }): Promise<void>;
  addListener(
    eventName: 'shortcutAction',
    listenerFunc: (data: { action: string; date?: string | null }) => void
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

function normalizeIsoDate(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

function mapActionToken(token: string): NativeShortcutAction | null {
  switch (token) {
    case 'add':
    case 'lancar':
    case 'lançar':
      return 'add';
    case 'lancar_principal':
    case 'principal':
      return 'lancar_principal';
    case 'lancar_entrada':
    case 'entrada':
      return 'lancar_entrada';
    case 'lancar_saida':
    case 'saida':
      return 'lancar_saida';
    case 'lancar_diario':
      return 'lancar_diario';
    case 'lancar_extra':
    case 'lancar_economia':
    case 'extra':
    case 'economia':
      return 'lancar_extra';
    case 'lancar_cartao':
    case 'cartao':
    case 'credito':
      return 'lancar_cartao';
    case 'today':
    case 'saldos':
      return 'today';
    case 'hoje':
      return 'hoje';
    case 'ver_dia':
    case 'dia':
    case 'notificacao':
      return 'ver_dia';
    case 'diario':
    case 'diarios':
      return 'diario';
    case 'totais':
    case 'totals':
      return 'totais';
    default:
      return null;
  }
}

/**
 * Pure parser that normalizes action strings or URLs sent by
 * Android AppWidgets, App Shortcuts, or PWA shortcuts.
 */
export function parseShortcutAction(raw: string | null | undefined): NativeShortcutAction | null {
  return parseShortcutPayload(raw)?.action ?? null;
}

/**
 * Pure parser returning both the normalized action and optional ISO date (YYYY-MM-DD).
 */
export function parseShortcutPayload(
  raw: string | null | undefined,
  explicitDate?: string | null
): WidgetActionPayload | null {
  const safeExplicitDate = normalizeIsoDate(explicitDate);
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const direct = mapActionToken(trimmed);
  if (direct) {
    return safeExplicitDate ? { action: direct, date: safeExplicitDate } : { action: direct };
  }

  try {
    const parsed = new URL(trimmed, 'https://horizontedesaldos.local');
    const actionParam = parsed.searchParams.get('action');
    const tabParam = parsed.searchParams.get('tab');
    const dateParam = normalizeIsoDate(parsed.searchParams.get('date')) ?? safeExplicitDate;
    const hostOrPath = `${parsed.hostname}${parsed.pathname}`.replace(/\/+/g, '/').replace(/^\/|\/$/g, '');

    const resolved =
      (actionParam ? mapActionToken(actionParam) : null) ??
      (tabParam ? mapActionToken(tabParam) : null) ??
      mapActionToken(hostOrPath.split('/').pop() ?? hostOrPath);

    if (resolved) {
      return dateParam ? { action: resolved, date: dateParam } : { action: resolved };
    }
  } catch {
    // Fallback string matching below
  }

  const fallbackMatch = trimmed.match(/(?:action|tab)=([a-z_]+)/);
  if (fallbackMatch) {
    const mapped = mapActionToken(fallbackMatch[1]);
    if (mapped) {
      return safeExplicitDate ? { action: mapped, date: safeExplicitDate } : { action: mapped };
    }
  }

  return null;
}

/**
 * Sends the latest Horizonte widget snapshot JSON to native Android SharedPreferences
 * and triggers an immediate update on ALL 4 AppWidgetProviders. Safely no-ops on web/PWA.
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
 * Opens Android's native ACTION_CREATE_DOCUMENT picker to persist a UTF-8 or base64 file.
 * Returns { saved: false, cancelled: false } when called outside native Android.
 */
export async function saveNativeFile(
  options: NativeSaveFileOptions
): Promise<NativeSaveFileResult> {
  if (!isNativePlatform()) {
    return { saved: false, cancelled: false };
  }
  return WidgetBridge.saveFile(options);
}

/**
 * Shares a temporary UTF-8 or base64 file via Android's FileProvider (with text fallback).
 * Returns { shared: false } when called outside native Android.
 */
export async function shareNativeFile(
  options: NativeShareFileOptions
): Promise<NativeShareFileResult> {
  if (!isNativePlatform()) {
    return { shared: false };
  }
  return WidgetBridge.shareFile(options);
}

/**
 * Checks Android notification permission state (POST_NOTIFICATIONS on API 33+ and system channel state).
 * Safely returns unsupported on web/PWA.
 */
export async function checkNativeNotificationPermission(): Promise<NativeNotificationPermissionResult> {
  if (!isNativePlatform()) {
    return { granted: false, systemEnabled: false, status: 'unsupported' };
  }
  try {
    return await WidgetBridge.checkNotificationPermission();
  } catch {
    return { granted: false, systemEnabled: false, status: 'denied' };
  }
}

/**
 * Requests Android POST_NOTIFICATIONS runtime permission on API 33+ and ensures notification channels exist.
 * Safely returns unsupported on web/PWA.
 */
export async function requestNativeNotificationPermission(): Promise<NativeNotificationPermissionResult> {
  if (!isNativePlatform()) {
    return { granted: false, systemEnabled: false, status: 'unsupported' };
  }
  try {
    return await WidgetBridge.requestNotificationPermission();
  } catch {
    return { granted: false, systemEnabled: false, status: 'denied' };
  }
}

/**
 * Sends the upcoming scheduled notification items to native Android AlarmManager + SharedPreferences.
 * Safely no-ops on web/PWA.
 */
export async function syncNativeNotifications(
  items: ScheduledNotificationItem[]
): Promise<{ scheduled: number }> {
  if (!isNativePlatform()) {
    return { scheduled: 0 };
  }
  try {
    return await WidgetBridge.scheduleNotifications({ itemsJson: JSON.stringify(items) });
  } catch {
    return { scheduled: 0 };
  }
}

/**
 * Cancels all pending Android alarms and active notifications for Horizonte de Saldos.
 * Safely no-ops on web/PWA.
 */
export async function cancelNativeNotifications(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await WidgetBridge.cancelAllNotifications();
  } catch {
    // Ignore native bridge errors
  }
}

/**
 * Fires an immediate sample notification on Android to confirm permissions & channels work.
 * Safely returns { sent: false } on web/PWA.
 */
export async function sendNativeTestNotification(): Promise<{ sent: boolean }> {
  if (!isNativePlatform()) {
    return { sent: false };
  }
  try {
    return await WidgetBridge.sendTestNotification();
  } catch {
    return { sent: false };
  }
}

/**
 * Fires native Android haptic feedback via WebView.performHapticFeedback (no VIBRATE permission).
 * Safely no-ops on web/PWA.
 */
export async function invokeNativeHaptic(style: NativeHapticStyle): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await WidgetBridge.triggerHaptic({ style });
  } catch {
    // Ignore native bridge errors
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
 * Subscribes to native commands from all Android Home Screen Widgets and App Shortcuts
 * (both cold-start and warm onNewIntent), and syncs the widget snapshot on resume.
 */
export function registerNativeBridgeListeners(
  onAction: (payload: WidgetActionPayload) => void
): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const handleRawAction = (raw?: string | null, date?: string | null) => {
    if (disposed) return;
    const payload = parseShortcutPayload(raw, date);
    if (payload) onAction(payload);
  };

  // Sync current snapshot immediately on app launch
  void syncWidgetSnapshotToNative();

  // Consume any pending action sent while the WebView was booting (cold start)
  void WidgetBridge.consumePendingAction()
    .then((result) => handleRawAction(result?.action, result?.date))
    .catch(() => {});

  // Listen to live shortcut/widget intents while WebView is already running (onNewIntent)
  void WidgetBridge.addListener('shortcutAction', (data) => {
    handleRawAction(data?.action, data?.date);
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  // Handle deep-link URIs (e.g. horizonte://lancar_entrada, horizonte://hoje?date=2026-12-22)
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
