import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import { CalmCraftEngine } from "./bio-engine.js";
import { DemoSignalStream, SmartSpectraSignalAdapter } from "./smartspectra-adapter.js";
import type { ConsentState, SessionSummary, SignalSource, VitalSnapshot } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");

export interface CalmCraftServerOptions {
  port?: number;
  demoMode?: boolean;
  apiKey?: string;
  videoFilePath?: string;
}

export interface CalmCraftServerHandle {
  server: http.Server;
  wss: WebSocketServer;
  port: number;
  close: () => Promise<void>;
}

export async function createCalmCraftServer(
  options: CalmCraftServerOptions = {}
): Promise<CalmCraftServerHandle> {
  const defaultDemo = Boolean(options.demoMode);
  const apiKey = options.apiKey ?? process.env.SMARTSPECTRA_API_KEY ?? "";
  const videoFilePath = options.videoFilePath ?? process.env.SMARTSPECTRA_VIDEO_PATH ?? "";

  const engine = new CalmCraftEngine();
  const liveAdapter = new SmartSpectraSignalAdapter();
  const demoStream = new DemoSignalStream();

  let consent: ConsentState = {
    cameraGranted: false,
    acknowledgedNonMedical: false,
    telemetryOptIn: false,
    grantedAtIso: null
  };

  let activeSource: SignalSource | null = null;
  let sessionStartedIso: string | null = null;
  let sampleCount = 0;
  let pulseSum = 0;
  let pulseCount = 0;
  let breathSum = 0;
  let breathCount = 0;
  let coherenceSum = 0;
  let lastDoubleBlinkCount = 0;
  let lastGameScore = 0;

  const server = http.createServer((req, res) => {
    if (req.url === "/api/info") {
      const cameras = SmartSpectraSignalAdapter.listCameras();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          app: "CalmCraft",
          sdkVersion: SmartSpectraSignalAdapter.sdkVersion(),
          hasApiKey: apiKey.trim().length > 0,
          hasVideoFile: videoFilePath.trim().length > 0,
          defaultDemo,
          cameras,
          consent,
          activeSource
        })
      );
      return;
    }

    if (req.url === "/" || req.url === "/index.html") {
      const htmlPath = path.join(PUBLIC_DIR, "index.html");
      const html = fs.readFileSync(htmlPath, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not Found");
  });

  const wss = new WebSocketServer({ server });

  function broadcast(payload: unknown): void {
    const data = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  }

  function handleSnapshot(snapshot: VitalSnapshot): void {
    const { wellbeing, game } = engine.process(snapshot);
    sampleCount += 1;
    if (snapshot.pulseBpm !== null) {
      pulseSum += snapshot.pulseBpm;
      pulseCount += 1;
    }
    if (snapshot.breathingRateBpm !== null) {
      breathSum += snapshot.breathingRateBpm;
      breathCount += 1;
    }
    coherenceSum += wellbeing.coherenceScore;
    lastDoubleBlinkCount = wellbeing.doubleBlinkCount;
    lastGameScore = game.score;

    broadcast({
      type: "frame",
      snapshot,
      wellbeing,
      game
    });
  }

  liveAdapter.on("snapshot", handleSnapshot);
  liveAdapter.on("validation", (v) => broadcast({ type: "validation", ...v }));
  liveAdapter.on("error", (err: Error) => {
    broadcast({ type: "error", message: err.message });
  });
  demoStream.on("snapshot", handleSnapshot);

  function buildSummary(): SessionSummary {
    return {
      startedAtIso: sessionStartedIso ?? new Date().toISOString(),
      endedAtIso: new Date().toISOString(),
      source: activeSource ?? "demo-simulator",
      sampleCount,
      avgPulseBpm: pulseCount > 0 ? Math.round((pulseSum / pulseCount) * 10) / 10 : null,
      avgBreathingRateBpm: breathCount > 0 ? Math.round((breathSum / breathCount) * 10) / 10 : null,
      avgCoherenceScore: sampleCount > 0 ? Math.round(coherenceSum / sampleCount) : 0,
      doubleBlinkCount: lastDoubleBlinkCount,
      tideweaverScore: lastGameScore
    };
  }

  async function stopAndPurge(): Promise<void> {
    demoStream.stop();
    await liveAdapter.stop();
    engine.reset();
    activeSource = null;
    sessionStartedIso = null;
    sampleCount = 0;
    pulseSum = 0;
    pulseCount = 0;
    breathSum = 0;
    breathCount = 0;
    coherenceSum = 0;
    lastDoubleBlinkCount = 0;
    lastGameScore = 0;
    consent = {
      cameraGranted: false,
      acknowledgedNonMedical: false,
      telemetryOptIn: false,
      grantedAtIso: null
    };
    broadcast({ type: "purged", consent });
  }

  wss.on("connection", (ws) => {
    ws.send(
      JSON.stringify({
        type: "hello",
        sdkVersion: SmartSpectraSignalAdapter.sdkVersion(),
        hasApiKey: apiKey.trim().length > 0,
        defaultDemo,
        consent,
        activeSource
      })
    );

    ws.on("message", async (raw) => {
      try {
        const msg = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;

        if (msg.type === "start_session") {
          const cameraGranted = Boolean(msg.cameraGranted);
          const acknowledgedNonMedical = Boolean(msg.acknowledgedNonMedical);
          const telemetryOptIn = Boolean(msg.telemetryOptIn);
          const requestedMode = msg.mode === "live" ? "live" : "demo";
          const cameraId = typeof msg.cameraId === "string" ? msg.cameraId : undefined;

          if (!cameraGranted || !acknowledgedNonMedical) {
            ws.send(
              JSON.stringify({
                type: "error",
                message: "Consent required: grant camera permission and acknowledge non-medical use first."
              })
            );
            return;
          }

          await liveAdapter.stop();
          demoStream.stop();
          engine.reset();

          consent = {
            cameraGranted: true,
            acknowledgedNonMedical: true,
            telemetryOptIn,
            grantedAtIso: new Date().toISOString()
          };
          sessionStartedIso = consent.grantedAtIso;

          if (requestedMode === "live") {
            if (!apiKey.trim()) {
              ws.send(
                JSON.stringify({
                  type: "error",
                  message: "SMARTSPECTRA_API_KEY is not set. Set it in your environment or launch Demo mode."
                })
              );
              return;
            }
            liveAdapter.start({
              apiKey,
              cameraId,
              videoFilePath: videoFilePath || undefined,
              consent
            });
            activeSource = videoFilePath ? "smartspectra-video" : "smartspectra-live";
          } else {
            demoStream.start(200);
            activeSource = "demo-simulator";
          }

          broadcast({ type: "session_started", activeSource, consent });
        } else if (msg.type === "pause_game") {
          engine.setGamePaused(Boolean(msg.paused));
          broadcast({ type: "game_paused", paused: Boolean(msg.paused) });
        } else if (msg.type === "export_summary") {
          ws.send(JSON.stringify({ type: "summary", summary: buildSummary() }));
        } else if (msg.type === "stop_and_purge") {
          await stopAndPurge();
        }
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: "error",
            message: err instanceof Error ? err.message : "Invalid WebSocket message"
          })
        );
      }
    });
  });

  const requestedPort = options.port ?? Number(process.env.PORT || 3470);
  await new Promise<void>((resolve) => server.listen(requestedPort, "127.0.0.1", resolve));
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : requestedPort;

  return {
    server,
    wss,
    port: actualPort,
    close: async () => {
      await stopAndPurge();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };
}

// Run directly when executed as entrypoint
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const demoMode = process.argv.includes("--demo");
  createCalmCraftServer({ demoMode })
    .then(({ port }) => {
      console.log(`CalmCraft Studio running at http://127.0.0.1:${port} (demoDefault=${demoMode})`);
      console.log(`Presage SmartSpectra SDK v${SmartSpectraSignalAdapter.sdkVersion()} ready.`);
    })
    .catch((err) => {
      console.error("Failed to start CalmCraft:", err);
      process.exit(1);
    });
}
