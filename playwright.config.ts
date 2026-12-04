import { defineConfig } from "@playwright/test";

// 表示テスト（仕様書 8.2）。ビルドした成果物（dist/）を配信して、ブラウザで開く。
// 先に npm run build を流しておく。
const PORT = 4173;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*_spec.ts",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "chromium",
    launchOptions: {
      // GPU の無い環境でも WebGL2 を使えるよう、ソフトウェアで描かせる。
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
