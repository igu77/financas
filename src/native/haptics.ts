import {
  invokeNativeHaptic,
  isNativePlatform,
  type NativeHapticStyle,
} from './widgetBridge';

export type HapticStyle = NativeHapticStyle;

let hapticsEnabled = true;
let lastHapticStyle: HapticStyle | null = null;
let lastHapticAt = 0;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = Boolean(enabled);
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/**
 * Triggers subtle native tactile feedback on Android when enabled in settings.
 * Silently no-ops on web/PWA or when disabled by the user.
 */
export function triggerHaptic(style: HapticStyle): void {
  if (!hapticsEnabled || !isNativePlatform()) return;
  const now = Date.now();
  if (lastHapticStyle === style && now - lastHapticAt < 50) return;
  lastHapticStyle = style;
  lastHapticAt = now;
  void invokeNativeHaptic(style);
}
