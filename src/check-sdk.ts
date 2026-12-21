import { SmartSpectraSignalAdapter } from "./smartspectra-adapter.js";

console.log("=== CalmCraft SmartSpectra SDK Diagnostic ===");
console.log("SDK Version:", SmartSpectraSignalAdapter.sdkVersion());
console.log("SMARTSPECTRA_API_KEY set:", Boolean(process.env.SMARTSPECTRA_API_KEY));

const cameras = SmartSpectraSignalAdapter.listCameras();
console.log("Discovered cameras:", cameras.length);
for (const cam of cameras) {
  console.log(`  - [${cam.id}] ${cam.name ?? "Unnamed"} (facing=${cam.facing}, lens=${cam.lensType})`);
}
