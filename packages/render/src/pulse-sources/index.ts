/**
 * Pulse Source Factory — Create pulse data sources by type.
 */

import type { PulseSourceType, PulsePreset } from '../pulse-state';
import { MockPulseSource } from './mock';
import { WebBluetoothPulseSource } from './web-bluetooth';

/** Common interface for all pulse data sources */
export interface PulseSource {
  readonly type: PulseSourceType;
  readonly connected: boolean;
  connect(onBpm: (bpm: number) => void): Promise<void>;
  disconnect(): void;
}

export interface CreateSourceOptions {
  /** Preset for mock source. Default 'calm' */
  mockPreset?: PulsePreset;
}

/**
 * Create a pulse source by type.
 * Falls back to mock if the requested type isn't available.
 */
export function createPulseSource(
  type: PulseSourceType,
  options?: CreateSourceOptions,
): PulseSource {
  switch (type) {
    case 'web-bluetooth':
      if (WebBluetoothPulseSource.isSupported()) {
        return new WebBluetoothPulseSource();
      }
      console.warn('[Pulse] Web Bluetooth not supported, falling back to mock');
      return new MockPulseSource(options?.mockPreset ?? 'calm');

    case 'mock':
    default:
      return new MockPulseSource(options?.mockPreset ?? 'calm');
  }
}

export { MockPulseSource } from './mock';
export { WebBluetoothPulseSource } from './web-bluetooth';
