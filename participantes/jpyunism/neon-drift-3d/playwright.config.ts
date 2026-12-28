import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "test-*.spec.ts",
  fullyParallel: false,
  // Cada worker levanta un WebGL propio: sin GPU, cinco contexts a la vez dejan el juego a
  // menos de 10 fps y los casos que dependen del reloj fallan por lentitud, no por logica.
  workers: 2,
  retries: 0,
  timeout: 45000,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: "npm run dev",
    port: 5173,
    reuseExistingServer: true,
    timeout: 20000,
  },
});
