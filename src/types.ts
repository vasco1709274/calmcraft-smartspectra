export type SignalSource = "smartspectra-live" | "smartspectra-video" | "demo-simulator";

export interface VitalSnapshot {
  timestampMs: number;
  timestampUs: number;
  source: SignalSource;
  pulseBpm: number | null;
  pulseConfidence: number;
  breathingRateBpm: number | null;
  breathingConfidence: number;
  /** Normalized breathing waveform in range [-1, 1] (positive = inhale, negative = exhale). */
  breathingWave: number;
  hrvRmssdMs: number | null;
  hrvSdnnMs: number | null;
  hrvStable: boolean;
  blinking: boolean;
  talking: boolean;
  expression: string | null;
  validationCode: number;
  validationHint: string;
}

export interface ConsentState {
  cameraGranted: boolean;
  acknowledgedNonMedical: boolean;
  /** Presage SmartSpectra SDK telemetry opt-in. Defaults to false (opt-out). */
  telemetryOptIn: boolean;
  grantedAtIso: string | null;
}

export interface WellbeingGuidance {
  /** Current adaptive pacer target in breaths per minute (gently guides toward 6.0 BPM). */
  targetBreathingRateBpm: number;
  /** Pacer breath phase in [0, 1): 0..0.45 inhale, 0.45..1.0 exhale. */
  pacerPhase: number;
  pacerCue: "Inhale smoothly" | "Exhale slowly";
  /** 0-100 composite wellness coherence score (non-medical). */
  coherenceScore: number;
  /** Rolling blinks per minute over the last 60 seconds. */
  blinkRatePerMin: number;
  /** Non-medical gentle reminder if blink rate stays low while focused. */
  eyeStrainNudge: boolean;
  /** True on the tick a hands-free double-blink gesture fires. */
  doubleBlinkTriggered: boolean;
  /** Total hands-free double-blink gestures recognized in this session. */
  doubleBlinkCount: number;
  /** Human-readable accessibility/wellbeing status line. */
  statusMessage: string;
}

export interface TideweaverObstacle {
  id: number;
  kind: "star" | "fog";
  x: number; // 0..1 normalized horizontal position
  y: number; // 0..1 normalized vertical position
  cleared: boolean;
}

export interface TideweaverState {
  active: boolean;
  paused: boolean;
  /** Lantern vertical position in [0.1, 0.9] driven by breathing wave. */
  lanternY: number;
  /** Flow aura radius multiplier [1.0..2.5] driven by HRV coherence. */
  flowMultiplier: number;
  /** Remaining ticks of Starlight Pulse visual ring after double-blink. */
  pulseRingTicks: number;
  score: number;
  starsCollected: number;
  fogCleared: number;
  streak: number;
  obstacles: TideweaverObstacle[];
}

export interface SessionSummary {
  startedAtIso: string;
  endedAtIso: string;
  source: SignalSource;
  sampleCount: number;
  avgPulseBpm: number | null;
  avgBreathingRateBpm: number | null;
  avgCoherenceScore: number;
  doubleBlinkCount: number;
  tideweaverScore: number;
}
