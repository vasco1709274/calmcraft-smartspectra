import test from "node:test";
import assert from "node:assert/strict";
import { ValidationCode } from "@smartspectra/node-sdk";
import { describeValidationCode, normalizeSmartSpectraMetrics } from "../src/metrics-normalizer.js";

test("describeValidationCode maps key SmartSpectra codes to calm user hints", () => {
  assert.match(describeValidationCode(ValidationCode.kOk), /Signal clear/i);
  assert.match(describeValidationCode(ValidationCode.kTooDark), /too dim/i);
  assert.match(describeValidationCode(ValidationCode.kFaceNotCentered), /Center your face/i);
  assert.match(describeValidationCode(ValidationCode.kChestNotVisible), /chest/i);
});

test("normalizeSmartSpectraMetrics decodes full protobuf-shaped payload safely", () => {
  const snap = normalizeSmartSpectraMetrics(
    {
      cardio: {
        pulseRate: [{ value: 71.44, confidence: 0.92 }],
        hrv: [{ rmssd: 54.26, sdnn: 62.1, stable: true }]
      },
      breathing: {
        rate: [{ value: 7.54, confidence: 0.88 }],
        upperTrace: [{ value: 0.65 }]
      },
      face: {
        blinking: [{ detected: true }],
        talking: [{ detected: false }],
        expression: [{ label: "calm" }]
      }
    },
    1_700_000_000_000_000,
    "smartspectra-live",
    ValidationCode.kOk,
    ""
  );

  assert.equal(snap.pulseBpm, 71.4);
  assert.equal(snap.pulseConfidence, 0.92);
  assert.equal(snap.breathingRateBpm, 7.5);
  assert.equal(snap.hrvRmssdMs, 54.3);
  assert.equal(snap.hrvStable, true);
  assert.equal(snap.blinking, true);
  assert.equal(snap.talking, false);
  assert.equal(snap.expression, "calm");
  assert.ok(snap.breathingWave > 0.5 && snap.breathingWave < 0.7);
});

test("normalizeSmartSpectraMetrics rejects out-of-range or missing measurements gracefully", () => {
  const snap = normalizeSmartSpectraMetrics(
    {
      cardio: { pulseRate: [{ value: 999, confidence: 2.0 }] },
      breathing: { rate: [{ value: -5, confidence: -1 }] }
    },
    5_000_000,
    "smartspectra-live",
    ValidationCode.kNoFaceFound,
    ""
  );

  assert.equal(snap.pulseBpm, null);
  assert.equal(snap.pulseConfidence, 1);
  assert.equal(snap.breathingRateBpm, null);
  assert.equal(snap.breathingConfidence, 0);
  assert.equal(snap.blinking, false);
  assert.match(snap.validationHint, /No face detected/i);
});
