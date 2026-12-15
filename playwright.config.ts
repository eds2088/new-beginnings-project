import { defineConfig, devices } from "@playwright/test";

/**
 * Testes ponta a ponta: abrem o site real, enviam arquivos, baixam o resultado
 * e inspecionam o arquivo gerado (não basta o botão responder).
 * Rode `npm run dev -- --host 127.0.0.1 --port 8080` antes, ou deixe o webServer subir.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:8080",
    acceptDownloads: true,
    trace: "off",
    locale: "pt-BR",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npx vite dev --host 127.0.0.1 --port 8080",
        url: "http://127.0.0.1:8080/",
        reuseExistingServer: true,
        timeout: 120_000,
      },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
});
