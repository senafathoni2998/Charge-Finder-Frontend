/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
