import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: process.env.CI ? 180_000 : 30_000,
  expect: {
    timeout: process.env.CI ? 20_000 : 10_000
  },
  workers: process.env.CI ? 1 : 2,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    }
  },
  webServer: [
    {
      command: "npm run preview --workspace=@raventide/client -- --host 127.0.0.1",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000
    },
    {
      command: "node packages/relay/dist/devServer.js --port 8787",
      port: 8787,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000
    }
  ]
});
