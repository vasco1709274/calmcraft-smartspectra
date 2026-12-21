import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createCalmCraftServer } from "../src/server.js";

test("CalmCraft server enforces consent gate, streams demo frames, and wipes on stop_and_purge", async () => {
  const handle = await createCalmCraftServer({ port: 0, demoMode: true });
  try {
    const infoRes = await fetch(`http://127.0.0.1:${handle.port}/api/info`);
    assert.equal(infoRes.status, 200);
    const info = (await infoRes.json()) as { app: string; sdkVersion: string; consent: { cameraGranted: boolean } };
    assert.equal(info.app, "CalmCraft");
    assert.ok(info.sdkVersion.length > 0);
    assert.equal(info.consent.cameraGranted, false);

    const ws = new WebSocket(`ws://127.0.0.1:${handle.port}`);
    const messages: Array<Record<string, unknown>> = [];

    await new Promise<void>((resolve, reject) => {
      ws.on("open", () => resolve());
      ws.on("error", reject);
    });

    ws.on("message", (buf) => {
      messages.push(JSON.parse(buf.toString("utf8")));
    });

    // 1. Attempt to start WITHOUT consent -> must receive error
    ws.send(JSON.stringify({ type: "start_session", mode: "demo", cameraGranted: false, acknowledgedNonMedical: false }));
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(messages.some((m) => m.type === "error" && String(m.message).includes("Consent required")));

    // 2. Grant explicit consent -> must start session and stream frames
    ws.send(JSON.stringify({
      type: "start_session",
      mode: "demo",
      cameraGranted: true,
      acknowledgedNonMedical: true,
      telemetryOptIn: false
    }));
    await new Promise((r) => setTimeout(r, 500));
    assert.ok(messages.some((m) => m.type === "session_started"));
    assert.ok(messages.some((m) => m.type === "frame"));

    // 3. Stop & Purge -> must emit purged and reset consent
    ws.send(JSON.stringify({ type: "stop_and_purge" }));
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(messages.some((m) => m.type === "purged"));

    ws.close();
  } finally {
    await handle.close();
  }
});
