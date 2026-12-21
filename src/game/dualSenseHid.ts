/**
 * Direct PS5 DualSense / DualShock 4 WebHID driver + non-standard Gamepad API normalizer.
 *
 * Why this exists:
 *  - On macOS/Windows Chrome, Edge, Arc, and Brave, `navigator.getGamepads()` can return
 *    empty slots or non-standard raw HID mappings (`mapping: ""`) for a connected PS5 DualSense.
 *  - WebHID (`navigator.hid`) talks directly to Sony DualSense (0x054c:0x0ce6 / 0x0df2)
 *    over USB or Bluetooth, bypassing OS/browser Gamepad API enumeration quirks.
 *  - All report parsers & hat-switch decoders below are pure functions so they are
 *    100% unit-testable in Node without browser hardware.
 */

export const SONY_VENDOR_ID = 0x054c;

export const PLAYSTATION_HID_FILTERS: Array<{ vendorId: number; productId?: number }> = [
  { vendorId: SONY_VENDOR_ID, productId: 0x0ce6 }, // PS5 DualSense
  { vendorId: SONY_VENDOR_ID, productId: 0x0df2 }, // PS5 DualSense Edge
  { vendorId: SONY_VENDOR_ID, productId: 0x09cc }, // PS4 DualShock 4 v2
  { vendorId: SONY_VENDOR_ID, productId: 0x05c4 }, // PS4 DualShock 4 v1
  { vendorId: SONY_VENDOR_ID }, // Any Sony controller fallback
];

export interface NormalizedControllerState {
  source: 'gamepad-api' | 'webhid';
  id: string;
  connected: boolean;
  mapping: string;
  /** Standard W3C 18-button array (0=Cross, 1=Circle, 2=Square, 3=Triangle, 4=L1, 5=R1, 6=L2, 7=R2, 8=Create, 9=Options, 10=L3, 11=R3, 12=DUp, 13=DDown, 14=DLeft, 15=DRight, 16=PS, 17=Touchpad) */
  buttons: boolean[];
  /** Standard 4 axes: [LX, LY, RX, RY] each in [-1..1] */
  axes: [number, number, number, number];
  lastPacketTimestamp: number;
}

function normStickByte(v: number): number {
  const n = (v - 128) / 128;
  return Math.max(-1, Math.min(1, n));
}

/** Decodes 4-bit HID D-Pad hat (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW, >=8=neutral) into [up, down, left, right] */
export function decodeDpadHat(hat: number): [boolean, boolean, boolean, boolean] {
  const h = hat & 0x0f;
  const up = h === 0 || h === 1 || h === 7;
  const right = h === 1 || h === 2 || h === 3;
  const down = h === 3 || h === 4 || h === 5;
  const left = h === 5 || h === 6 || h === 7;
  return [up, down, left, right];
}

/** Decodes a raw W3C non-standard hat axis (-1.0 .. +1.0) into [up, down, left, right] */
export function decodeRawHatAxis(axisValue: number): [boolean, boolean, boolean, boolean] {
  if (!Number.isFinite(axisValue) || axisValue > 1.05 || axisValue < -1.05) {
    return [false, false, false, false];
  }
  // Standard Linux/macOS raw DualSense hat axis encodes 8 directions evenly across [-1..1] (step 2/7 ≈ 0.2857),
  // with neutral typically > 1.1 or ~3.2857.
  const step = 2 / 7;
  const idx = Math.round((axisValue + 1) / step);
  if (idx < 0 || idx > 7) return [false, false, false, false];
  const expected = -1 + idx * step;
  if (Math.abs(axisValue - expected) > 0.16) return [false, false, false, false];
  return decodeDpadHat(idx);
}

/**
 * Pure parser for Sony DualSense & DualShock 4 WebHID input reports.
 * Handles:
 *  - DualSense USB Report 0x01 (63 bytes)
 *  - DualSense Bluetooth Short Report 0x01 (9 bytes)
 *  - DualSense Bluetooth Extended Report 0x31 (77 bytes)
 *  - DualShock 4 USB Report 0x01 / BT Report 0x11
 */
export function parsePlayStationHidReport(params: {
  reportId: number;
  data: DataView;
  productId: number;
  deviceName?: string;
  timestamp?: number;
}): NormalizedControllerState | null {
  const { reportId, data, productId, deviceName = 'PS5 DualSense (WebHID)', timestamp = Date.now() } =
    params;
  const len = data.byteLength;
  const isDs4 = productId === 0x05c4 || productId === 0x09cc;

  let lxByte = 128;
  let lyByte = 128;
  let rxByte = 128;
  let ryByte = 128;
  let l2Analog = 0;
  let r2Analog = 0;
  let b0 = 8; // neutral hat
  let b1 = 0;
  let b2 = 0;

  if (!isDs4 && reportId === 0x31 && len >= 11) {
    // DualSense Bluetooth Extended Report (0x31): 1-byte BT header before USB-like payload
    lxByte = data.getUint8(1);
    lyByte = data.getUint8(2);
    rxByte = data.getUint8(3);
    ryByte = data.getUint8(4);
    l2Analog = data.getUint8(5);
    r2Analog = data.getUint8(6);
    b0 = data.getUint8(8);
    b1 = data.getUint8(9);
    b2 = data.getUint8(10);
  } else if (!isDs4 && reportId === 0x01 && len >= 10) {
    // DualSense USB Report (0x01, typically 63 bytes)
    lxByte = data.getUint8(0);
    lyByte = data.getUint8(1);
    rxByte = data.getUint8(2);
    ryByte = data.getUint8(3);
    l2Analog = data.getUint8(4);
    r2Analog = data.getUint8(5);
    b0 = data.getUint8(7);
    b1 = data.getUint8(8);
    b2 = data.getUint8(9);
  } else if (reportId === 0x01 && len >= 7) {
    // DualSense Bluetooth Short Report (0x01, 9 bytes) OR DualShock 4 USB Report (0x01)
    lxByte = data.getUint8(0);
    lyByte = data.getUint8(1);
    rxByte = data.getUint8(2);
    ryByte = data.getUint8(3);
    b0 = data.getUint8(4);
    b1 = data.getUint8(5);
    b2 = data.getUint8(6);
    l2Analog = len >= 8 ? data.getUint8(7) : 0;
    r2Analog = len >= 9 ? data.getUint8(8) : 0;
  } else if (isDs4 && reportId === 0x11 && len >= 11) {
    // DualShock 4 Bluetooth Extended Report (0x11)
    lxByte = data.getUint8(2);
    lyByte = data.getUint8(3);
    rxByte = data.getUint8(4);
    ryByte = data.getUint8(5);
    b0 = data.getUint8(6);
    b1 = data.getUint8(7);
    b2 = data.getUint8(8);
    l2Analog = data.getUint8(9);
    r2Analog = data.getUint8(10);
  } else {
    return null;
  }

  const [dUp, dDown, dLeft, dRight] = decodeDpadHat(b0);
  const buttons = Array<boolean>(18).fill(false);

  // Face buttons mapped to standard W3C indices
  buttons[0] = (b0 & 0x20) !== 0; // Cross
  buttons[1] = (b0 & 0x40) !== 0; // Circle
  buttons[2] = (b0 & 0x10) !== 0; // Square
  buttons[3] = (b0 & 0x80) !== 0; // Triangle

  // Shoulders, triggers, menu & stick clicks
  buttons[4] = (b1 & 0x01) !== 0; // L1
  buttons[5] = (b1 & 0x02) !== 0; // R1
  buttons[6] = (b1 & 0x04) !== 0 || l2Analog > 90; // L2
  buttons[7] = (b1 & 0x08) !== 0 || r2Analog > 90; // R2
  buttons[8] = (b1 & 0x10) !== 0; // Create / Share
  buttons[9] = (b1 & 0x20) !== 0; // Options
  buttons[10] = (b1 & 0x40) !== 0; // L3
  buttons[11] = (b1 & 0x80) !== 0; // R3

  // D-Pad
  buttons[12] = dUp;
  buttons[13] = dDown;
  buttons[14] = dLeft;
  buttons[15] = dRight;

  // PS & Touchpad click
  buttons[16] = (b2 & 0x01) !== 0;
  buttons[17] = (b2 & 0x02) !== 0;

  return {
    source: 'webhid',
    id: deviceName,
    connected: true,
    mapping: 'webhid-dualsense',
    buttons,
    axes: [
      normStickByte(lxByte),
      normStickByte(lyByte),
      normStickByte(rxByte),
      normStickByte(ryByte),
    ],
    lastPacketTimestamp: timestamp,
  };
}

/**
 * Normalizes a browser `Gamepad` object into our standard 18-button / 4-axis structure.
 * Automatically repairs non-standard raw DualSense (`mapping === ""`) layouts where
 * face buttons are [Square, Cross, Circle, Triangle], Right Stick is axes[2, 5],
 * and D-Pad is encoded on hat axis 9.
 */
export function normalizeBrowserGamepad(pad: {
  id: string;
  connected: boolean;
  mapping: string;
  buttons: ReadonlyArray<{ pressed: boolean; value?: number } | undefined>;
  axes: ReadonlyArray<number>;
  timestamp?: number;
}): NormalizedControllerState {
  const rawDown = (idx: number): boolean => {
    const b = pad.buttons[idx];
    return Boolean(b?.pressed || (b?.value ?? 0) > 0.35);
  };

  const lowerId = (pad.id || '').toLowerCase();
  const isRawSony =
    pad.mapping !== 'standard' &&
    (lowerId.includes('054c') ||
      lowerId.includes('dualsense') ||
      lowerId.includes('0ce6') ||
      lowerId.includes('0df2') ||
      lowerId.includes('wireless controller'));

  if (isRawSony && pad.buttons.length >= 12 && pad.axes.length >= 6) {
    const buttons = Array<boolean>(18).fill(false);
    // Raw Sony HID layout: 0=Square, 1=Cross, 2=Circle, 3=Triangle
    buttons[0] = rawDown(1); // Cross
    buttons[1] = rawDown(2); // Circle
    buttons[2] = rawDown(0); // Square
    buttons[3] = rawDown(3); // Triangle
    buttons[4] = rawDown(4); // L1
    buttons[5] = rawDown(5); // R1
    buttons[6] = rawDown(6) || (pad.axes[3] ?? -1) > -0.35; // L2
    buttons[7] = rawDown(7) || (pad.axes[4] ?? -1) > -0.35; // R2
    buttons[8] = rawDown(8); // Create
    buttons[9] = rawDown(9); // Options
    buttons[10] = rawDown(10); // L3
    buttons[11] = rawDown(11); // R3
    buttons[16] = rawDown(12); // PS
    buttons[17] = rawDown(13); // Touchpad

    // Hat switch on axis 9 (common on Chrome/Linux & Firefox/macOS raw DualSense)
    if (pad.axes.length >= 10) {
      const [u, d, l, r] = decodeRawHatAxis(pad.axes[9] ?? 3.2857);
      buttons[12] = u;
      buttons[13] = d;
      buttons[14] = l;
      buttons[15] = r;
    }

    return {
      source: 'gamepad-api',
      id: pad.id || 'PS5 DualSense (Raw)',
      connected: pad.connected,
      mapping: 'raw-dualsense-normalized',
      buttons,
      axes: [
        pad.axes[0] ?? 0,
        pad.axes[1] ?? 0,
        pad.axes[2] ?? 0,
        pad.axes[5] ?? pad.axes[3] ?? 0,
      ],
      lastPacketTimestamp: pad.timestamp ?? Date.now(),
    };
  }

  // Standard W3C Gamepad mapping
  const buttons = Array<boolean>(18).fill(false);
  const len = Math.min(18, pad.buttons.length);
  for (let i = 0; i < len; i++) {
    buttons[i] = rawDown(i);
  }

  return {
    source: 'gamepad-api',
    id: pad.id || 'Standard Gamepad',
    connected: pad.connected,
    mapping: pad.mapping || 'standard',
    buttons,
    axes: [
      pad.axes[0] ?? 0,
      pad.axes[1] ?? 0,
      pad.axes[2] ?? 0,
      pad.axes[3] ?? 0,
    ],
    lastPacketTimestamp: pad.timestamp ?? Date.now(),
  };
}

/** Minimal WebHID DOM types (keeps compilation clean even without @types/w3c-web-hid) */
interface MinimalHidInputReportEvent extends Event {
  reportId: number;
  data: DataView;
  device: MinimalHidDevice;
}

interface MinimalHidDevice {
  opened: boolean;
  vendorId: number;
  productId: number;
  productName: string;
  open(): Promise<void>;
  close(): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: MinimalHidInputReportEvent) => void): void;
  removeEventListener(type: 'inputreport', listener: (ev: MinimalHidInputReportEvent) => void): void;
}

interface MinimalNavigatorHid {
  getDevices(): Promise<MinimalHidDevice[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<
    MinimalHidDevice[]
  >;
  addEventListener(type: 'disconnect', listener: (ev: Event & { device: MinimalHidDevice }) => void): void;
}

function getNavigatorHid(): MinimalNavigatorHid | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { hid?: MinimalNavigatorHid };
  return nav.hid ?? null;
}

/**
 * Runtime WebHID bridge for PS5 DualSense / DualShock 4.
 * Supports automatic reconnect to previously permitted devices and one-click pairing.
 */
export class DualSenseHidBridge {
  private device: MinimalHidDevice | null = null;
  private latestState: NormalizedControllerState | null = null;
  private lastError: string | null = null;
  private packetCount = 0;
  private onStateChange: (() => void) | null = null;

  public setOnChange(cb: (() => void) | null) {
    this.onStateChange = cb;
  }

  public isSupported(): boolean {
    return getNavigatorHid() !== null;
  }

  public getState(): NormalizedControllerState | null {
    return this.latestState;
  }

  public getStatus(): {
    supported: boolean;
    connected: boolean;
    deviceName: string | null;
    packetCount: number;
    error: string | null;
  } {
    return {
      supported: this.isSupported(),
      connected: Boolean(this.device && this.latestState?.connected),
      deviceName: this.device?.productName ?? null,
      packetCount: this.packetCount,
      error: this.lastError,
    };
  }

  private handleInputReport = (ev: MinimalHidInputReportEvent) => {
    const parsed = parsePlayStationHidReport({
      reportId: ev.reportId,
      data: ev.data,
      productId: ev.device.productId,
      deviceName: ev.device.productName || 'PS5 DualSense (WebHID)',
      timestamp: performance.now(),
    });
    if (!parsed) return;
    const wasConnected = Boolean(this.latestState?.connected);
    this.latestState = parsed;
    this.packetCount += 1;
    if (!wasConnected) {
      this.onStateChange?.();
    }
  };

  private async attachDevice(dev: MinimalHidDevice): Promise<boolean> {
    try {
      if (this.device && this.device !== dev) {
        this.device.removeEventListener('inputreport', this.handleInputReport);
      }
      if (!dev.opened) {
        await dev.open();
      }
      this.device = dev;
      this.lastError = null;
      this.latestState = {
        source: 'webhid',
        id: dev.productName || 'PS5 DualSense (WebHID)',
        connected: true,
        mapping: 'webhid-dualsense',
        buttons: Array<boolean>(18).fill(false),
        axes: [0, 0, 0, 0],
        lastPacketTimestamp: performance.now(),
      };
      dev.addEventListener('inputreport', this.handleInputReport);
      this.onStateChange?.();
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.onStateChange?.();
      return false;
    }
  }

  /** Silently reconnects to any Sony DualSense the user already authorized in this browser */
  public async tryAutoReconnect(): Promise<boolean> {
    const hid = getNavigatorHid();
    if (!hid) return false;
    try {
      hid.addEventListener('disconnect', (ev) => {
        if (this.device && ev.device === this.device) {
          this.device.removeEventListener('inputreport', this.handleInputReport);
          this.device = null;
          this.latestState = null;
          this.onStateChange?.();
        }
      });
      const existing = await hid.getDevices();
      const sony = existing.find((d) => d.vendorId === SONY_VENDOR_ID);
      if (!sony) return false;
      return await this.attachDevice(sony);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return false;
    }
  }

  /** Opens the browser WebHID device picker filtered to Sony DualSense / DualShock controllers */
  public async requestPair(): Promise<{ ok: boolean; deviceName?: string; error?: string }> {
    const hid = getNavigatorHid();
    if (!hid) {
      const msg =
        'WebHID is only available in Chromium browsers (Chrome, Edge, Arc, Opera) over HTTPS.';
      this.lastError = msg;
      this.onStateChange?.();
      return { ok: false, error: msg };
    }
    try {
      const devices = await hid.requestDevice({ filters: PLAYSTATION_HID_FILTERS });
      if (!devices || devices.length === 0) {
        return { ok: false, error: 'No controller selected in browser picker.' };
      }
      const ok = await this.attachDevice(devices[0]);
      if (!ok) {
        return { ok: false, error: this.lastError ?? 'Failed to open DualSense HID device.' };
      }
      return { ok: true, deviceName: devices[0].productName || 'PS5 DualSense' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.onStateChange?.();
      return { ok: false, error: msg };
    }
  }
}
