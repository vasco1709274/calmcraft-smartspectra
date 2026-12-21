import test from "node:test";
import assert from "node:assert/strict";
import { ValidationCode } from "@smartspectra/node-sdk";
import { CalmCraftEngine } from "../src/bio-engine.js";
import type { VitalSnapshot } from "../src/types.js";

function makeSnapshot(overrides: Partial<VitalSnapshot> = {}): VitalSnapshot {
  const now = overrides.timestampMs ?? 1_000_000;
  return {
    timestampMs: now,
    timestampUs: now * 1000,
    source: "smartspectra-live",
    pulseBpm: 68,
    pulseConfidence: 0.95,
    breathingRateBpm: 7.0,
    breathingConfidence: 0.92,
    breathingWave: 0.5,
    hrvRmssdMs: 58,
    hrvSdnnMs: 65,
    hrvStable: true,
    blinking: false,
    talking: false,
    expression: "calm",
    validationCode: ValidationCode.kOk,
    validationHint: "Signal clear",
    ...overrides
  };
}

test("CalmCraftEngine adapts breathing target smoothly toward 6.0 BPM and computes high coherence", () => {
  const engine = new CalmCraftEngine();
  let lastWellbeing = engine.process(makeSnapshot({ timestampMs: 1000, breathingRateBpm: 12 })).wellbeing;
  for (let i = 1; i <= 40; i++) {
    lastWellbeing = engine.process(
      makeSnapshot({ timestampMs: 1000 + i * 250, breathingRateBpm: 6.2, hrvRmssdMs: 62, hrvStable: true })
    ).wellbeing;
  }
  assert.ok(lastWellbeing.targetBreathingRateBpm <= 7.0, `expected <= 7.0, got ${lastWellbeing.targetBreathingRateBpm}`);
  assert.ok(lastWellbeing.coherenceScore >= 80, `expected coherence >= 80, got ${lastWellbeing.coherenceScore}`);
});

test("CalmCraftEngine detects hands-free double-blink with cooldown and clears Tideweaver fog", () => {
  const engine = new CalmCraftEngine();
  let t = 10_000;

  // Advance enough ticks so obstacles (including a fog obstacle) spawn and move into range
  for (let i = 0; i < 60; i++) {
    t += 200;
    engine.process(makeSnapshot({ timestampMs: t, blinking: false }));
  }

  // Trigger blink 1 rising edge
  t += 200;
  let res = engine.process(makeSnapshot({ timestampMs: t, blinking: true }));
  assert.equal(res.wellbeing.doubleBlinkTriggered, false);

  // Release
  t += 150;
  engine.process(makeSnapshot({ timestampMs: t, blinking: false }));

  // Trigger blink 2 within 900ms window -> double-blink fires!
  t += 250;
  res = engine.process(makeSnapshot({ timestampMs: t, blinking: true }));
  assert.equal(res.wellbeing.doubleBlinkTriggered, true);
  assert.equal(res.wellbeing.doubleBlinkCount, 1);
  assert.ok(res.game.pulseRingTicks > 0);

  // Release and blink immediately again within cooldown -> should NOT re-fire
  t += 150;
  engine.process(makeSnapshot({ timestampMs: t, blinking: false }));
  t += 200;
  res = engine.process(makeSnapshot({ timestampMs: t, blinking: true }));
  assert.equal(res.wellbeing.doubleBlinkTriggered, false);
  assert.equal(res.wellbeing.doubleBlinkCount, 1);
});

test("CalmCraftEngine raises eye-strain nudge after warmup when blink rate is very low", () => {
  const engine = new CalmCraftEngine();
  let t = 0;
  let nudgeSeen = false;
  for (let i = 0; i < 40; i++) {
    t += 1000;
    const { wellbeing } = engine.process(makeSnapshot({ timestampMs: t, blinking: false, talking: false }));
    if (wellbeing.eyeStrainNudge) nudgeSeen = true;
  }
  assert.equal(nudgeSeen, true);
});
