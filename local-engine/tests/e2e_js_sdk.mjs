/** End-to-end test: real published `aarecords@0.1.1` JS SDK -> live Python local-engine sidecar. */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { AARClient } = require("../../node_modules/aarecords/dist/index.js");

const PY = process.env.AAR_PY || "C:\\Users\\Meaha\\AppData\\Roaming\\uv\\python\\cpython-3.12.14-windows-x86_64-none\\python.exe";
const PORT = 43229;
const BASE = `http://127.0.0.1:${PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aar-local-e2e-"));
const localEngineDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const proc = spawn(
  PY,
  ["-m", "aar_local.cli", "serve", "--host", "127.0.0.1", "--port", String(PORT), "--data-dir", tmpDir, "--model-backend", "lexical_hash", "--embed-dim", "512"],
  { cwd: localEngineDir, stdio: "pipe" }
);

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((res) => setTimeout(res, 150));
  }
  throw new Error("Local server did not start in time");
}

try {
  await waitForHealth();
  console.log("1. Sidecar healthy on", BASE);

  // Seed works via HTTP
  const idxRes = await fetch(`${BASE}/local/index`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      works: [
        { anilist_id: 154587, type: "anime", title: "Sousou no Frieren", description: "Immortal elf mage journeys reflecting on memory and time.", genres: ["Adventure", "Drama", "Fantasy"], tags: ["Elves", "Magic"], score: 9.1, release_year: 2023 },
        { anilist_id: 112609, type: "anime", title: "Majo no Tabitabi", description: "Young traveling witch mage journeys through fantasy towns.", genres: ["Adventure", "Fantasy"], tags: ["Witch", "Magic"], score: 7.5, release_year: 2020 },
        { anilist_id: 9253, type: "anime", title: "Steins;Gate", description: "Eccentric scientist builds a time travel microwave loop thriller.", genres: ["Sci-Fi", "Thriller"], tags: ["Time Travel"], score: 9.0, release_year: 2011 },
        { anilist_id: 135378, type: "manga", title: "High Elf with a Long Life", description: "Long-lived immortal high elf leaves the forest to travel a magic world.", genres: ["Adventure", "Fantasy"], tags: ["Elves", "Isekai"], score: 7.9, release_year: 2021 },
      ],
    }),
  });
  const idxJson = await idxRes.json();
  assert.equal(idxJson.indexed, 4);
  console.log("2. Indexed 4 works locally:", idxJson);

  await fetch(`${BASE}/local/index/scenes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scenes: [
        { anilist_id: 154587, title: "Sousou no Frieren", episode_number: 2, scene_number: 3, timestamp_range: "00:08:00 - 00:09:45", summary: "Frieren meets young Fern in the forest and teaches her magic." },
      ],
    }),
  });

  // Connect using the REAL unmodified official `aarecords@0.1.1` JS SDK!
  const client = new AARClient({ baseUrl: BASE, apiKey: "aar_local", timeoutMs: 10000 });

  const bal = await client.getBalance();
  assert.equal(bal.quota_tracked, false);
  assert.equal(bal.tier, "local");
  console.log("3. SDK getBalance():", bal.tier_name);

  const sr = await client.request("POST", "/v2/search", {
    body: { question: "immortal elf mage", limit: 5, mode: "hybrid", scope: { types: ["anime"], required_ids: ["anilist"] } },
  });
  assert.equal(sr.results[0].anilist_id, 154587);
  assert.ok(sr.results.every((x) => x.type === "anime" && x.anilist_id > 0));
  console.log("4. SDK /v2/search (anime):", sr.results.map((x) => `${x.title} (${x.anilist_id})`));

  const sm = await client.request("POST", "/v2/search", {
    body: { question: "immortal elf", scope: { types: ["manga"], required_ids: ["anilist"] } },
  });
  assert.equal(sm.results[0].anilist_id, 135378);
  console.log("5. SDK /v2/search (manga):", sm.results.map((x) => x.title));

  const rec = await client.request("POST", "/v2/recommend", {
    body: { seed_work_ids: ["anilist:154587"], target_scope: "anime", required_ids: ["anilist"], limit: 3 },
  });
  assert.equal(rec.recommendations[0].anilist_id, 112609);
  console.log("6. SDK /v2/recommend:", rec.recommendations.map((x) => `${x.title} (${x.final_score})`));

  const sc = await client.advancedSearch("meets Fern magic", { work_id: "anilist:154587", limit: 3 });
  assert.equal(sc.results[0].episode_number, 2);
  console.log("7. SDK advancedSearch(): Ep", sc.results[0].episode_number, sc.results[0].timestamp_range);

  const la = await client.loreAsk("Fern forest", { work_id: "anilist:154587" });
  assert.ok(la.answer.includes("Ep 2"));
  console.log("8. SDK loreAsk(): OK");

  console.log("\nALL E2E JS SDK <-> PYTHON LOCAL ENGINE CHECKS PASSED!");
} finally {
  proc.kill();
  await new Promise((res) => setTimeout(res, 250));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
