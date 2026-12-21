import { ValidationCode } from "@smartspectra/node-sdk";
import type { SignalSource, VitalSnapshot } from "./types.js";

/**
 * Maps Presage SmartSpectra ValidationCode integers to calm, actionable user hints.
 */
export function describeValidationCode(code: number, fallbackHint?: string): string {
  switch (code) {
    case ValidationCode.kOk:
      return "Signal clear — framing and lighting look good.";
    case ValidationCode.kNoFaceFound:
      return "No face detected — sit comfortably in view of the camera.";
    case ValidationCode.kMultipleFacesFound:
      return "Multiple faces detected — ensure only one person is in frame.";
    case ValidationCode.kFaceNotCentered:
      return "Center your face in the camera frame.";
    case ValidationCode.kTooDark:
      return "Lighting is too dim — face a soft light source or window.";
    case ValidationCode.kTooBright:
      return "Lighting is too bright — reduce harsh backlight or glare.";
    case ValidationCode.kChestNotVisible:
      return "Upper chest not visible — step back slightly for breathing tracking.";
    case ValidationCode.kCameraTuning:
      return "Camera auto-adjusting exposure…";
    case ValidationCode.kFrameRateTooLow:
      return "Low camera FPS — close heavy video apps for smoother sensing.";
    case ValidationCode.kExcessiveMotion:
      return "Hold steady for a moment so SmartSpectra can lock onto your signal.";
    case ValidationCode.kFaceTooClose:
      return "Move slightly back from the camera.";
    case ValidationCode.kFaceTooFar:
      return "Move slightly closer to the camera.";
    case ValidationCode.kFaceTooHigh:
      return "Tilt the camera slightly up or lower your head slightly.";
    case ValidationCode.kFaceTooLow:
      return "Tilt the camera slightly down or sit slightly taller.";
    case ValidationCode.kFaceNotForward:
      return "Face the camera straight ahead for best signal quality.";
    default:
      return fallbackHint && fallbackHint.trim().length > 0
        ? fallbackHint
        : "Adjusting camera signal…";
  }
}

interface RawMeasurement {
  value?: number;
  confidence?: number;
  stable?: boolean;
}

interface RawHrv {
  rmssd?: number;
  sdnn?: number;
  confidence?: number;
  stable?: boolean;
}

interface RawDetection {
  detected?: boolean;
}

interface RawExpression {
  label?: string;
  name?: string;
  expression?: string;
}

export interface DecodedSmartSpectraPayload {
  cardio?: {
    pulseRate?: RawMeasurement[];
    hrv?: RawHrv[];
  };
  breathing?: {
    rate?: RawMeasurement[];
    upperTrace?: RawMeasurement[];
    lowerTrace?: RawMeasurement[];
  };
  face?: {
    blinking?: RawDetection[];
    talking?: RawDetection[];
    expression?: RawExpression[];
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lastOf<T>(arr?: T[]): T | undefined {
  return Array.isArray(arr) && arr.length > 0 ? arr[arr.length - 1] : undefined;
}

/**
 * Normalizes a decoded @smartspectra/node-sdk protobuf metrics payload into a VitalSnapshot.
 */
export function normalizeSmartSpectraMetrics(
  decoded: DecodedSmartSpectraPayload | null | undefined,
  timestampUs: number,
  source: SignalSource,
  validationCode: number,
  validationHint: string
): VitalSnapshot {
  const pulse = lastOf(decoded?.cardio?.pulseRate);
  const hrv = lastOf(decoded?.cardio?.hrv);
  const breathRate = lastOf(decoded?.breathing?.rate);
  const upperTrace = lastOf(decoded?.breathing?.upperTrace);
  const lowerTrace = lastOf(decoded?.breathing?.lowerTrace);
  const blink = lastOf(decoded?.face?.blinking);
  const talk = lastOf(decoded?.face?.talking);
  const expr = lastOf(decoded?.face?.expression);

  const rawWave = upperTrace?.value ?? lowerTrace?.value ?? 0;
  // Soft tanh normalization maps arbitrary chest/abdomen trace amplitude smoothly into [-1, 1]
  const breathingWave = Number.isFinite(rawWave) ? Math.tanh(rawWave) : 0;

  const pulseBpm =
    typeof pulse?.value === "number" && Number.isFinite(pulse.value) && pulse.value > 25 && pulse.value < 220
      ? Math.round(pulse.value * 10) / 10
      : null;

  const breathingRateBpm =
    typeof breathRate?.value === "number" && Number.isFinite(breathRate.value) && breathRate.value > 2 && breathRate.value < 60
      ? Math.round(breathRate.value * 10) / 10
      : null;

  const hrvRmssdMs =
    typeof hrv?.rmssd === "number" && Number.isFinite(hrv.rmssd) && hrv.rmssd >= 0
      ? Math.round(hrv.rmssd * 10) / 10
      : null;

  const hrvSdnnMs =
    typeof hrv?.sdnn === "number" && Number.isFinite(hrv.sdnn) && hrv.sdnn >= 0
      ? Math.round(hrv.sdnn * 10) / 10
      : null;

  const expressionLabel = expr?.label ?? expr?.name ?? expr?.expression ?? null;

  return {
    timestampMs: Math.round(timestampUs / 1000) || Date.now(),
    timestampUs,
    source,
    pulseBpm,
    pulseConfidence: clamp(pulse?.confidence ?? 0, 0, 1),
    breathingRateBpm,
    breathingConfidence: clamp(breathRate?.confidence ?? 0, 0, 1),
    breathingWave: Math.round(breathingWave * 1000) / 1000,
    hrvRmssdMs,
    hrvSdnnMs,
    hrvStable: Boolean(hrv?.stable),
    blinking: Boolean(blink?.detected),
    talking: Boolean(talk?.detected),
    expression: expressionLabel,
    validationCode,
    validationHint: describeValidationCode(validationCode, validationHint)
  };
}
