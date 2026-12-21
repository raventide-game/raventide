import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(root, "packages", "sim-wasm", "Cargo.toml");
const wasmSrc = path.join(
  root,
  "packages",
  "sim-wasm",
  "target",
  "wasm32-unknown-unknown",
  "release",
  "ravenswake_sim_wasm.wasm"
);

execFileSync(
  "cargo",
  [
    "build",
    "--manifest-path",
    manifestPath,
    "--target",
    "wasm32-unknown-unknown",
    "--release"
  ],
  { stdio: "inherit", cwd: root }
);

const targets = [
  path.join(root, "packages", "engine", "wasm", "ravenswake_sim_wasm.wasm"),
  path.join(root, "packages", "client", "public", "wasm", "ravenswake_sim_wasm.wasm")
];

for (const dest of targets) {
  mkdirSync(path.dirname(dest), { recursive: true });
  copyFileSync(wasmSrc, dest);
}

const sizeKb = (statSync(wasmSrc).size / 1024).toFixed(1);
console.log(`[build-wasm] Built and copied ravenswake_sim_wasm.wasm (${sizeKb} KB)`);
