import { defineConfig } from "@playwright/test";

// El proyecto no trae tipos de Node y este archivo corre en Node: alcanza con declarar
// lo unico que se usa, sin sumar una dependencia por una variable de entorno.
declare const process: { env: Record<string, string | undefined> };

/**
 * Puerto del gate. Se puede mover con ND_PORT: si otro servidor ya ocupa el 5173, el
 * gate tiene que fallar o usar otro puerto, nunca probar codigo que no es el del repo.
 */
const PORT = Number(process.env.ND_PORT ?? 5173);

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
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    // --strictPort: si el puerto esta tomado, falla en vez de levantar en otro y dejar que
    // los casos hablen con el servidor de al lado. --bypass-lock: Vite bloquea un segundo
    // dev server del mismo proyecto, y el gate necesita el suyo aunque haya otro abierto.
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 30000,
  },
});
