/// <reference types="vitest/config" />
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Gives every build a public/sw.js of its own, so that browsers notice a new version. */
const versionServiceWorker = (): Plugin => ({
  name: "version-service-worker",
  apply: "build",
  writeBundle({ dir }) {
    const file = path.join(dir!, "sw.js");
    const source = readFileSync(file, "utf8");
    if (!source.includes("__BUILD__")) {
      throw new Error("public/sw.js has no __BUILD__ to put the version in");
    }
    writeFileSync(file, source.replace("__BUILD__", new Date().toISOString()));
  },
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionServiceWorker()],
  server: {
    port: 3000,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/setupTests.ts"],
    // The admin station form and the trip form are large MUI trees with field
    // arrays and a mocked map; each renders in ~1s alone but several seconds
    // under full parallel load. At the 5s default one of them intermittently
    // lost the race and failed the suite — a different file each run, which is
    // the signature of a timeout rather than a hang. Raising the ceiling fixes
    // the flake honestly; making the components lighter is Phase 2 Task 9 work.
    testTimeout: 20_000,
  },
});
