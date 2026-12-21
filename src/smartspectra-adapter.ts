import { EventEmitter } from "node:events";
import {
  SmartSpectraSDK,
  CameraSelection,
  SmartSpectraLogLevel,
  ValidationCode,
  breathingMetrics,
  cardioMetrics,
  faceMetrics,
  decodeMetrics,
  type CameraInfo
} from "@smartspectra/node-sdk";
import { normalizeSmartSpectraMetrics, describeValidationCode, type DecodedSmartSpectraPayload } from "./metrics-normalizer.js";
import type { ConsentState, SignalSource, VitalSnapshot } from "./types.js";

export interface SignalStreamOptions {
  apiKey?: string;
  cameraId?: string;
  videoFilePath?: string;
  consent: ConsentState;
}

/**
 * Wraps the official Presage @smartspectra/node-sdk with privacy-first defaults
 * (enableTelemetry defaults to false unless explicitly opted in).
 */
export class SmartSpectraSignalAdapter extends EventEmitter {
  private sdk: SmartSpectraSDK | null = null;
  private lastValidationCode: number = ValidationCode.kCameraTuning;
  private lastValidationHint = "Initializing SmartSpectra SDK…";
  private source: SignalSource = "smartspectra-live";
  private running = false;

  public static listCameras(): CameraInfo[] {
    try {
      return SmartSpectraSDK.availableCameras();
    } catch {
      return [];
    }
  }

  public static sdkVersion(): string {
    return SmartSpectraSDK.version;
  }

  public start(options: SignalStreamOptions): void {
    if (!options.consent.cameraGranted || !options.consent.acknowledgedNonMedical) {
      throw new Error("Explicit user consent is required before starting SmartSpectra capture.");
    }
    if (!options.apiKey || options.apiKey.trim().length === 0) {
      throw new Error("SMARTSPECTRA_API_KEY is required for live SmartSpectra capture.");
    }
    if (this.running) return;

    this.sdk = new SmartSpectraSDK({
      apiKey: options.apiKey.trim(),
      requestedMetrics: [...breathingMetrics, ...cardioMetrics, ...faceMetrics],
      enableTelemetry: Boolean(options.consent.telemetryOptIn),
      logLevel: SmartSpectraLogLevel.kWarning
    });

    this.sdk.on("processingStatus", (status: number) => {
      this.emit("status", { status });
    });

    this.sdk.on("validationStatus", (code: number, _tsUs: number, hint: string) => {
      this.lastValidationCode = code;
      this.lastValidationHint = describeValidationCode(code, hint);
      this.emit("validation", { code, hint: this.lastValidationHint });
    });

    this.sdk.on("metrics", (buf: Buffer, tsUs: number) => {
      try {
        const decoded = decodeMetrics(buf) as unknown as DecodedSmartSpectraPayload;
        const snapshot = normalizeSmartSpectraMetrics(
          decoded,
          tsUs,
          this.source,
          this.lastValidationCode,
          this.lastValidationHint
        );
        this.emit("snapshot", snapshot);
      } catch (err) {
        this.emit("error", err);
      }
    });

    this.sdk.on("error", (code: number, message: string, retryable: boolean) => {
      this.emit("error", new Error(`SmartSpectra error (${code}, retryable=${retryable}): ${message}`));
    });

    if (options.videoFilePath) {
      this.source = "smartspectra-video";
      this.sdk.useFile(options.videoFilePath, { interframeDelayMs: 33 });
    } else if (options.cameraId) {
      this.source = "smartspectra-live";
      this.sdk.useCamera(CameraSelection.byId(options.cameraId), { width: 1280, height: 720 });
    } else {
      this.source = "smartspectra-live";
      this.sdk.useCamera(CameraSelection.default, { width: 1280, height: 720 });
    }

    this.sdk.start();
    this.running = true;
  }

  public async stop(): Promise<void> {
    if (!this.sdk) return;
    this.running = false;
    const instance = this.sdk;
    this.sdk = null;
    try {
      await instance.stopAsync();
    } catch {
      // ignore if already stopped
    }
    try {
      await instance.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Deterministic physiological signal simulator for headless testing and judge demos
 * when no webcam or SMARTSPECTRA_API_KEY is attached. Clearly tagged as "demo-simulator".
 */
export class DemoSignalStream extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private startMs = 0;
  private tick = 0;

  public start(intervalMs = 200): void {
    if (this.timer) return;
    this.startMs = Date.now();
    this.tick = 0;

    this.timer = setInterval(() => {
      const now = Date.now();
      const elapsedSec = (now - this.startMs) / 1000;
      this.tick += 1;

      // Smoothly relaxes from 11.5 BPM toward 6.2 BPM over 40 seconds
      const breathingRateBpm = Math.round((6.2 + 5.3 * Math.exp(-elapsedSec / 28)) * 10) / 10;
      const breathingWave = Math.round(Math.sin(elapsedSec * (breathingRateBpm / 60) * Math.PI * 2) * 1000) / 1000;
      const pulseBpm = Math.round((66 + 4 * Math.sin(elapsedSec * 0.2) + breathingWave * 2.5) * 10) / 10;
      const hrvRmssdMs = Math.round((42 + 18 * (1 - Math.exp(-elapsedSec / 25))) * 10) / 10;

      // Periodic intentional double-blink every ~11 seconds to showcase hands-free Starlight Pulse
      const mod = this.tick % 55;
      const blinking = mod === 20 || mod === 23;

      const snapshot: VitalSnapshot = {
        timestampMs: now,
        timestampUs: now * 1000,
        source: "demo-simulator",
        pulseBpm,
        pulseConfidence: 0.94,
        breathingRateBpm,
        breathingConfidence: 0.91,
        breathingWave,
        hrvRmssdMs,
        hrvSdnnMs: Math.round((hrvRmssdMs * 1.15) * 10) / 10,
        hrvStable: elapsedSec > 4,
        blinking,
        talking: false,
        expression: elapsedSec > 10 ? "calm" : "neutral",
        validationCode: ValidationCode.kOk,
        validationHint: "Demo simulation active — connect a webcam & SMARTSPECTRA_API_KEY for live sensing."
      };
      this.emit("snapshot", snapshot);
    }, intervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
