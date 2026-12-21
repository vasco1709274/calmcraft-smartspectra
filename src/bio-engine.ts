import type {
  TideweaverObstacle,
  TideweaverState,
  VitalSnapshot,
  WellbeingGuidance
} from "./types.js";

const RESONANT_TARGET_BPM = 6.0;
const DOUBLE_BLINK_WINDOW_MS = 900;
const DOUBLE_BLINK_COOLDOWN_MS = 1800;
const LOW_BLINK_THRESHOLD_PER_MIN = 8;
const EYE_STRAIN_WARMUP_MS = 30_000;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Pure, deterministic bio-adaptive wellbeing, hands-free blink accessibility,
 * and Tideweaver interactive game engine.
 */
export class CalmCraftEngine {
  private pacerPhase = 0;
  private targetBreathingRateBpm = 10.0;
  private lastTickMs: number | null = null;
  private sessionStartMs: number | null = null;

  // Blink tracking for accessibility double-blink + eye-strain shield
  private prevBlinking = false;
  private blinkTimestampsMs: number[] = [];
  private lastDoubleBlinkMs = -Infinity;
  private doubleBlinkCount = 0;

  // Tideweaver game state
  private gameActive = true;
  private gamePaused = false;
  private lanternY = 0.5;
  private pulseRingTicks = 0;
  private score = 0;
  private starsCollected = 0;
  private fogCleared = 0;
  private streak = 0;
  private nextObstacleId = 1;
  private spawnAccumulator = 0;
  private obstacles: TideweaverObstacle[] = [];

  public reset(): void {
    this.pacerPhase = 0;
    this.targetBreathingRateBpm = 10.0;
    this.lastTickMs = null;
    this.sessionStartMs = null;
    this.prevBlinking = false;
    this.blinkTimestampsMs = [];
    this.lastDoubleBlinkMs = -Infinity;
    this.doubleBlinkCount = 0;
    this.gameActive = true;
    this.gamePaused = false;
    this.lanternY = 0.5;
    this.pulseRingTicks = 0;
    this.score = 0;
    this.starsCollected = 0;
    this.fogCleared = 0;
    this.streak = 0;
    this.nextObstacleId = 1;
    this.spawnAccumulator = 0;
    this.obstacles = [];
  }

  public setGamePaused(paused: boolean): void {
    this.gamePaused = paused;
  }

  public setGameActive(active: boolean): void {
    this.gameActive = active;
  }

  public process(snapshot: VitalSnapshot): {
    wellbeing: WellbeingGuidance;
    game: TideweaverState;
  } {
    const now = snapshot.timestampMs;
    if (this.sessionStartMs === null) {
      this.sessionStartMs = now;
    }
    const dtMs = this.lastTickMs === null ? 200 : clamp(now - this.lastTickMs, 16, 2000);
    this.lastTickMs = now;
    const dtSec = dtMs / 1000;

    // 1. Adaptive Coherent Breathing Pacer
    // Smoothly adapts between the user's current breathing rate and 6.0 BPM resonant cadence
    if (snapshot.breathingRateBpm !== null && snapshot.breathingConfidence >= 0.3) {
      const gentleStep = Math.max(RESONANT_TARGET_BPM, snapshot.breathingRateBpm - 1.5);
      const blended = clamp(gentleStep, RESONANT_TARGET_BPM, 16.0);
      this.targetBreathingRateBpm =
        Math.round((this.targetBreathingRateBpm * 0.92 + blended * 0.08) * 10) / 10;
    } else {
      // Gently drift toward 6.5 BPM when breathing rate is warming up
      this.targetBreathingRateBpm =
        Math.round((this.targetBreathingRateBpm * 0.97 + 6.5 * 0.03) * 10) / 10;
    }

    const cyclesPerSec = this.targetBreathingRateBpm / 60;
    this.pacerPhase = (this.pacerPhase + cyclesPerSec * dtSec) % 1;
    const pacerCue = this.pacerPhase < 0.45 ? "Inhale smoothly" : "Exhale slowly";

    // 2. Coherence Score (0..100, strictly non-medical wellness index)
    const breathingComponent =
      snapshot.breathingRateBpm !== null
        ? clamp(1 - Math.abs(snapshot.breathingRateBpm - RESONANT_TARGET_BPM) / 12, 0, 1) * 45
        : 20;
    const hrvComponent =
      snapshot.hrvRmssdMs !== null
        ? clamp(snapshot.hrvRmssdMs / 65, 0, 1) * 35 + (snapshot.hrvStable ? 10 : 0)
        : 18;
    const qualityComponent =
      clamp((snapshot.pulseConfidence + snapshot.breathingConfidence) / 2, 0, 1) * 10;
    const coherenceScore = Math.round(clamp(breathingComponent + hrvComponent + qualityComponent, 0, 100));

    // 3. Hands-Free Blink Accessibility & Eye-Strain Shield
    let doubleBlinkTriggered = false;
    const risingEdge = snapshot.blinking && !this.prevBlinking;
    this.prevBlinking = snapshot.blinking;

    if (risingEdge) {
      this.blinkTimestampsMs.push(now);
      const n = this.blinkTimestampsMs.length;
      if (
        n >= 2 &&
        now - this.blinkTimestampsMs[n - 2] <= DOUBLE_BLINK_WINDOW_MS &&
        now - this.lastDoubleBlinkMs >= DOUBLE_BLINK_COOLDOWN_MS
      ) {
        doubleBlinkTriggered = true;
        this.lastDoubleBlinkMs = now;
        this.doubleBlinkCount += 1;
      }
    }

    // Prune blinks older than 60s
    const cutoff = now - 60_000;
    while (this.blinkTimestampsMs.length > 0 && this.blinkTimestampsMs[0] < cutoff) {
      this.blinkTimestampsMs.shift();
    }

    const elapsedMs = Math.max(1000, now - this.sessionStartMs);
    const windowMinutes = Math.min(60_000, elapsedMs) / 60_000;
    const blinkRatePerMin = Math.round((this.blinkTimestampsMs.length / Math.max(0.15, windowMinutes)) * 10) / 10;
    const eyeStrainNudge =
      elapsedMs >= EYE_STRAIN_WARMUP_MS &&
      blinkRatePerMin < LOW_BLINK_THRESHOLD_PER_MIN &&
      !snapshot.talking;

    let statusMessage = "Calmly tracking live human signals.";
    if (doubleBlinkTriggered) {
      statusMessage = "Double-blink detected — hands-free Starlight Pulse activated!";
    } else if (eyeStrainNudge) {
      statusMessage = "Low blink rate detected — blink softly and rest your eyes for 10 seconds.";
    } else if (snapshot.talking) {
      statusMessage = "Speaking detected — breathing pacer holding gentle rhythm.";
    } else if (coherenceScore >= 75) {
      statusMessage = "Strong calm rhythm — flow aura expanded!";
    }

    const wellbeing: WellbeingGuidance = {
      targetBreathingRateBpm: this.targetBreathingRateBpm,
      pacerPhase: Math.round(this.pacerPhase * 1000) / 1000,
      pacerCue,
      coherenceScore,
      blinkRatePerMin,
      eyeStrainNudge,
      doubleBlinkTriggered,
      doubleBlinkCount: this.doubleBlinkCount,
      statusMessage
    };

    // 4. Tideweaver Interactive Bio-Feedback Game
    const flowMultiplier = Math.round((1.0 + (coherenceScore / 100) * 1.5) * 100) / 100;

    if (this.gameActive && !this.gamePaused) {
      // Lantern rides the live breathing waveform (inhale lifts up = smaller Y in screen coords)
      const targetY = clamp(0.5 - snapshot.breathingWave * 0.34, 0.14, 0.86);
      this.lanternY = Math.round((this.lanternY * 0.72 + targetY * 0.28) * 1000) / 1000;

      if (doubleBlinkTriggered) {
        this.pulseRingTicks = 12;
        for (const obs of this.obstacles) {
          if (obs.kind === "fog" && !obs.cleared && obs.x >= 0.05 && obs.x <= 0.78) {
            obs.cleared = true;
            this.fogCleared += 1;
            this.score += Math.round(25 * flowMultiplier);
          }
        }
      } else if (this.pulseRingTicks > 0) {
        this.pulseRingTicks -= 1;
      }

      // Advance obstacles leftwards
      const speedPerSec = 0.18;
      for (const obs of this.obstacles) {
        obs.x = Math.round((obs.x - speedPerSec * dtSec) * 1000) / 1000;
      }

      // Collision / collection at lantern x = 0.22
      const collectRadius = 0.095 * (0.85 + flowMultiplier * 0.2);
      for (const obs of this.obstacles) {
        if (obs.cleared) continue;
        const dx = obs.x - 0.22;
        const dy = obs.y - this.lanternY;
        const dist = Math.hypot(dx, dy);
        if (dist <= collectRadius) {
          obs.cleared = true;
          if (obs.kind === "star") {
            this.starsCollected += 1;
            this.streak += 1;
            this.score += Math.round((10 + Math.min(this.streak, 10) * 2) * flowMultiplier);
          } else {
            // Fog gently resets streak unless cleared by double-blink pulse
            this.streak = 0;
          }
        }
      }

      // Remove offscreen or cleared obstacles
      this.obstacles = this.obstacles.filter((o) => !o.cleared && o.x > -0.1);

      // Deterministic rhythmic spawning aligned with coherent breathing wave
      this.spawnAccumulator += dtSec;
      if (this.spawnAccumulator >= 1.8) {
        this.spawnAccumulator = 0;
        const id = this.nextObstacleId++;
        const isFog = id % 4 === 0;
        const waveY = 0.5 - Math.sin(id * 1.15) * 0.28;
        this.obstacles.push({
          id,
          kind: isFog ? "fog" : "star",
          x: 1.05,
          y: Math.round(clamp(waveY, 0.18, 0.82) * 1000) / 1000,
          cleared: false
        });
      }
    }

    const game: TideweaverState = {
      active: this.gameActive,
      paused: this.gamePaused,
      lanternY: this.lanternY,
      flowMultiplier,
      pulseRingTicks: this.pulseRingTicks,
      score: this.score,
      starsCollected: this.starsCollected,
      fogCleared: this.fogCleared,
      streak: this.streak,
      obstacles: this.obstacles.map((o) => ({ ...o }))
    };

    return { wellbeing, game };
  }
}
