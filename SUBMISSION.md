---
title: "CalmCraft Studio: Bio-Adaptive Wellbeing, Hands-Free Blink Accessibility & Breath-Driven Play with Presage SmartSpectra"
published: false
tags: presagechallenge, smartspectra, wellbeing, accessibility
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09).*

## Prize Categories

- **Best Accessibility or Wellbeing Use**
- **Best Game or Interactive Experience**

## What I Built

**CalmCraft Studio** is a local-first Node.js + WebSocket + HTML5 Canvas desktop studio powered by **`@smartspectra/node-sdk` (v3.5.0)** that turns real-time contactless camera signals (**pulse rate**, **breathing rate & waveform**, **HRV RMSSD/SDNN**, **blinking**, **talking**, and **facial expression**) into two unified modes:

1. **Adaptive Bio-Pacer & Eye-Strain Accessibility Shield:** Reads your live SmartSpectra breathing rate and smoothly guides an on-screen breathing orb from your current rhythm toward a calm 6.0 breaths/min cadence. Simultaneously monitors SmartSpectra blink detection to offer a gentle low-blink eye-strain reminder and **hands-free double-blink controls** for users with RSI or motor accessibility needs.
2. **Tideweaver (Bio-Feedback Game):** A serene HTML5 Canvas interactive experience where your live breathing waveform lifts and lowers a luminous lantern over ocean waves, your HRV coherence widens your Flow Aura multiplier, and an intentional double-blink fires a hands-free **Starlight Pulse** to clear fog obstacles.

## Demo

- **Public Code Repository:** https://github.com/vasco1709274/calmcraft-smartspectra
- **Demo Video:** *(TODO before publishing on DEV.to: record a 60–90 second screen recording running `SMARTSPECTRA_API_KEY=... npm start` showing the consent modal, live SmartSpectra vitals + validation hints, adaptive breathing orb, and Tideweaver responding to your breath & double-blink, then embed the YouTube/Loom/DEV video link here.)*

## How I Used the Presage SmartSpectra SDK

CalmCraft integrates **`@smartspectra/node-sdk` v3.5.0** directly in `src/smartspectra-adapter.ts` and `src/metrics-normalizer.ts`:

- Requests `[...breathingMetrics, ...cardioMetrics, ...faceMetrics]` so a single local camera pipeline provides pulse, HRV, breathing rate/traces, blinking, talking, and facial expressions.
- Uses `decodeMetrics(buf)` to decode live protobuf payloads and `ValidationCode` events (`kTooDark`, `kFaceNotCentered`, `kChestNotVisible`, `kExcessiveMotion`, etc.) to give calm, actionable framing feedback.
- Supports `SmartSpectraSDK.availableCameras()`, `CameraSelection.default` / `CameraSelection.byId()`, and `sdk.useFile()` for recorded-video testing, plus clean `stopAsync()` + `destroy()` shutdown.
- Includes a 7-test automated suite (`npm test`) covering protobuf normalization, adaptive pacer convergence, double-blink detection with cooldown, eye-strain nudges, and server-side consent enforcement.

## Consent and Data Handling

- **Explicit Pre-Session Consent:** CalmCraft displays a mandatory consent modal before any sensing starts and enforces consent server-side in `src/server.ts`. Users must explicitly grant camera permission and acknowledge non-medical use.
- **No Raw Video Storage or Sharing:** CalmCraft never records, saves, or uploads raw camera frames.
- **Retention & Instant Deletion:** Session metrics stay strictly in volatile local memory (RAM) for the duration of the active session. Clicking **Stop & Purge Session** stops the SmartSpectra SDK and wipes all in-memory state immediately. Optional JSON summary export is manual and local-only.
- **SDK Telemetry Disclosure & Opt-Out:** Presage SmartSpectra SDK telemetry defaults to on in the base SDK, so CalmCraft explicitly sets `enableTelemetry: false` by default and exposes an optional opt-in checkbox in the consent modal so users stay in full control.
- **External AI Services:** None. CalmCraft runs 100% locally with zero third-party AI API calls.
- **Non-Medical Positioning:** CalmCraft is designed purely for everyday wellbeing, hands-free accessibility interaction, and interactive play — never diagnosis, treatment, or medical decision-making.

---

### Quick Setup Checklist Before Clicking Publish on DEV.to
1. Get a free API key at `https://physiology.presagetech.com/` (optional: redeem `PRESAGEDEV26` for 2 free months of Premium).
2. Run `SMARTSPECTRA_API_KEY="your_key" npm start` locally on a machine with a webcam.
3. Record a 60–90s demo video showing live SmartSpectra signals driving the breathing orb + Tideweaver game, upload to YouTube/Loom, and paste the link into the **Demo** section above.
4. Publish on DEV.to with tag `#presagechallenge` before **December 27, 2026 11:59 PM PT**.
