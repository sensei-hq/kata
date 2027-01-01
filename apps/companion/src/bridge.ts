/** KataNative bridge contract shared by every surface.
 *
 * The PWA calls these helpers; on web they resolve `unavailable`
 * (degraded, never throwing) and inside the companion shell they
 * dispatch to the native plugins in `native/`:
 *  - healthSync: watch/phone workouts + weight (HealthKit /
 *    Health Connect) → lands as kind:'activity' sessions/weights
 *  - captureFoodPhoto: camera capture for diet-log backfill
 *  - readScaleWeight: BLE smart-scale reading (later phase)
 */
import { registerPlugin } from '@capacitor/core';

export interface HealthSummary {
  status: 'ok' | 'unavailable';
  workouts: number;
  weightKg?: number;
}

export interface KataNativePlugin {
  healthSync(): Promise<HealthSummary>;
  captureFoodPhoto(): Promise<{ dataUrl?: string }>;
  readScaleWeight(): Promise<{ kg?: number }>;
}

const Native = registerPlugin<KataNativePlugin>('KataNative');

export function isNativeShell(): boolean {
  try {
    const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return !!cap?.isNativePlatform?.();
  } catch {
    return false;
  }
}

export const kataBridge = {
  async healthSync(): Promise<HealthSummary> {
    if (!isNativeShell()) return { status: 'unavailable', workouts: 0 };
    try {
      return await Native.healthSync();
    } catch {
      return { status: 'unavailable', workouts: 0 };
    }
  },
  async captureFoodPhoto(): Promise<{ dataUrl?: string }> {
    if (!isNativeShell()) return {};
    try {
      return await Native.captureFoodPhoto();
    } catch {
      return {};
    }
  },
  async readScaleWeight(): Promise<{ kg?: number }> {
    if (!isNativeShell()) return {};
    try {
      return await Native.readScaleWeight();
    } catch {
      return {};
    }
  }
};
