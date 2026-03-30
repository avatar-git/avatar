/**
 * Web Bluetooth Pulse Source — Experimental BLE Heart Rate Monitor.
 *
 * Uses the Web Bluetooth API to connect to standard BLE HR sensors
 * (Polar H10, Apple Watch HR broadcast, Garmin HRM, etc.).
 *
 * Gated behind capability check — only available in Chrome 56+ / Edge 79+.
 * Safari and Firefox do not support Web Bluetooth.
 *
 * BLE Heart Rate Service UUID: 0x180D
 * Heart Rate Measurement Characteristic: 0x2A37
 */

/* Web Bluetooth API type stubs (not yet in standard DOM lib) */
declare global {
  interface BluetoothDevice extends EventTarget {
    readonly gatt?: BluetoothRemoteGATTServer;
  }
  interface BluetoothRemoteGATTServer {
    readonly connected: boolean;
    connect(): Promise<BluetoothRemoteGATTServer>;
    disconnect(): void;
    getPrimaryService(service: number | string): Promise<BluetoothRemoteGATTService>;
  }
  interface BluetoothRemoteGATTService {
    getCharacteristic(characteristic: number | string): Promise<BluetoothRemoteGATTCharacteristic>;
  }
  interface BluetoothRemoteGATTCharacteristic extends EventTarget {
    readonly value?: DataView;
    startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
    stopNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  }
  interface Bluetooth {
    requestDevice(options: { filters?: Array<{ services?: (number | string)[] }>; optionalServices?: (number | string)[] }): Promise<BluetoothDevice>;
  }
  interface Navigator {
    readonly bluetooth: Bluetooth;
  }
}

import type { PulseSource } from './index';

/** Standard BLE Heart Rate Service UUID */
const HR_SERVICE_UUID = 0x180d;
/** Heart Rate Measurement Characteristic UUID */
const HR_MEASUREMENT_UUID = 0x2a37;

export class WebBluetoothPulseSource implements PulseSource {
  readonly type = 'web-bluetooth' as const;
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private listener: ((bpm: number) => void) | null = null;
  private _connected = false;

  get connected(): boolean {
    return this._connected;
  }

  /** Check if Web Bluetooth is available in this browser */
  static isSupported(): boolean {
    return typeof navigator !== 'undefined'
      && 'bluetooth' in navigator
      && typeof navigator.bluetooth?.requestDevice === 'function';
  }

  /** Prompt user to pair with a BLE HR device and start receiving BPM. */
  async connect(onBpm: (bpm: number) => void): Promise<void> {
    if (!WebBluetoothPulseSource.isSupported()) {
      throw new Error('Web Bluetooth not supported in this browser');
    }

    this.listener = onBpm;

    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [HR_SERVICE_UUID] }],
    });

    this.device.addEventListener('gattserverdisconnected', () => {
      this._connected = false;
    });

    const server = await this.device.gatt!.connect();
    const service = await server.getPrimaryService(HR_SERVICE_UUID);
    this.characteristic = await service.getCharacteristic(HR_MEASUREMENT_UUID);

    this.characteristic.addEventListener(
      'characteristicvaluechanged',
      this._onHrNotification,
    );

    await this.characteristic.startNotifications();
    this._connected = true;
  }

  disconnect(): void {
    if (this.characteristic) {
      this.characteristic.removeEventListener(
        'characteristicvaluechanged',
        this._onHrNotification,
      );
      this.characteristic = null;
    }
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this._connected = false;
    this.listener = null;
  }

  /**
   * Parse BLE Heart Rate Measurement per Bluetooth SIG spec.
   * Byte 0 flags: bit 0 = HR format (0=uint8, 1=uint16).
   */
  private _onHrNotification = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const value = target.value;
    if (!value) return;

    const flags = value.getUint8(0);
    const is16Bit = (flags & 0x01) !== 0;
    const bpm = is16Bit ? value.getUint16(1, true) : value.getUint8(1);

    if (bpm > 0 && bpm < 250) {
      this.listener?.(bpm);
    }
  };
}
