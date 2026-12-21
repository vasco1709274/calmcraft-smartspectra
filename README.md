# CalmCraft Studio

**Bio-Adaptive Wellbeing Companion, Hands-Free Blink Accessibility Controller, and Breath-Driven Interactive Game — powered by the Presage SmartSpectra SDK (`@smartspectra/node-sdk` v3.5.0).**

Built for the **Presage SmartSpectra SDK Challenge: Round Two** (targeting **Overall**, **Best Accessibility or Wellbeing Use**, and **Best Game or Interactive Experience**).

---

## What CalmCraft Does

CalmCraft turns contactless camera human signals from Presage SmartSpectra (**pulse rate**, **breathing rate & chest/abdomen waveform**, **HRV RMSSD/SDNN**, **blinking**, **talking**, and **facial expression**) into two tightly integrated local-first experiences:

1. **Wellbeing & Accessibility Bio-Pacer + Eye-Strain Shield**
   - **Adaptive Coherent Breathing Pacer:** Instead of forcing a rigid timer, CalmCraft reads your live SmartSpectra breathing rate and smoothly guides your on-screen breathing orb from your current pace toward a comfortable 6.0 breaths/min cadence.
   - **Hands-Free Blink Accessibility:** Detects intentional **double-blinks** (with cooldown protection) so users with RSI or motor limitations can trigger actions without touching a mouse or keyboard.
   - **Eye-Strain Shield:** Tracks rolling blinks/min and displays a calm, non-medical reminder if blink frequency drops during intense focus.

2. **Tideweaver — Breath & Blink Interactive Bio-Game**
   - A serene 60fps HTML5 Canvas game where **your live physiology is the controller**:
     - Your **breathing waveform** lifts and lowers a luminous lantern over ocean waves to collect starlight rings.
     - Your **HRV stability & coherence score** expands your glowing Flow Aura multiplier.
     - An intentional **double-blink** fires a **Starlight Pulse** that clears fog obstacles completely hands-free.

---

## Architecture

```mermaid
flowchart LR
  Cam["Webcam / Video File"] --> SDK["@smartspectra/node-sdk v3.5.0<br/>(enableTelemetry: false default)"]
  SDK -->|"metrics protobuf + validationStatus"| Norm["metrics-normalizer.ts<br/>decodeMetrics() + framing hints"]
  Demo["DemoSignalStream (--demo)"] -.->|"Optional judge fallback"| Engine
  Norm --> Engine["bio-engine.ts<br/>Adaptive Pacer · Blink Accessibility · Tideweaver"]
  Engine --> WS["server.ts (HTTP + WebSocket)<br/>Server-Side Consent Gate · Stop & Purge"]
  WS --> UI["public/index.html<br/>Consent Modal · Live HUD · Breathing Orb · Tideweaver Canvas"]
```

---

## Quickstart

### Prerequisites
- **Node.js >= 20** (tested on Node 24 LTS)
- A free Presage SmartSpectra API key from [physiology.presagetech.com](https://physiology.presagetech.com/) (challenge participants can redeem `PRESAGEDEV26` for 2 free months of Premium)

### 1. Install & Verify SDK
```bash
npm install
npm run check:sdk
```

### 2. Run Automated Tests
```bash
npm test
npm run build
```

### 3. Run Live with Presage SmartSpectra Camera
```bash
export SMARTSPECTRA_API_KEY="your_presage_api_key"
npm start
# Open http://127.0.0.1:3470
```

### 4. Run with a Recorded Video File (SmartSpectra `useFile`)
```bash
export SMARTSPECTRA_API_KEY="your_presage_api_key"
export SMARTSPECTRA_VIDEO_PATH="/path/to/face-video.mp4"
npm start
```

### 5. Run Headless / Demo Mode (No Webcam Needed for Quick Evaluation)
```bash
npm run demo
# Open http://127.0.0.1:3470 and click "Start Demo Simulation"
```
*(Demo mode is prominently badged `DEMO SIMULATION — NOT LIVE VITALS` in the UI.)*

---

## Consent & Data Handling

- **Explicit Pre-Session Consent Gate (UI + Server Enforced):** Camera sensing cannot start until the user checks both the camera consent box and the non-medical acknowledgment box. The WebSocket server rejects any `start_session` request missing explicit consent.
- **No Raw Video Storage or Upload:** CalmCraft never saves camera frames to disk, never records video, and never transmits video frames to any third-party server.
- **Ephemeral In-Memory Session Data:** Normalized metrics live strictly in RAM during an active session. Clicking **Stop & Purge Session** immediately stops the SmartSpectra pipeline (`stopAsync()` + `destroy()`) and zeroes all in-memory state.
- **SmartSpectra SDK Telemetry Opt-Out by Default:** CalmCraft passes `enableTelemetry: false` to `new SmartSpectraSDK(...)` by default (matching Presage's Telemetry & Privacy guidance), with an explicit opt-in checkbox if a user chooses to share anonymous SDK readiness diagnostics with Presage.
- **Optional Local JSON Export:** Users may manually export an aggregate session summary JSON locally; no automatic persistence, cloud sync, or external AI service calls exist.
- **Non-Medical Disclaimer:** CalmCraft is strictly for everyday wellbeing, accessibility interaction, and play. It makes no medical, diagnostic, or treatment claims.

---

## License

MIT
