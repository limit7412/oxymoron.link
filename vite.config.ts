import { defineConfig } from "vitest/config";
import { portfolio } from "./build/main";

// ビルドの出力先は dist/ で、wrangler.jsonc がこのディレクトリを
// Worker のアセットとして指す。出力先を変えるときは両方を直す。
export default defineConfig({
  // 単体テストは README を取得しない。内容を生成するプラグインは、ビルドと開発サーバーにだけ入れる。
  plugins: process.env.VITEST ? [] : [portfolio()],
  build: {
    outDir: "dist",
    // 圧縮後の大きさは scripts/check-size.mjs が測るので、Vite の警告には頼らない。
    reportCompressedSize: false,
    // Three.js を含むチャンクは、圧縮前で既定の警告の基準（500 KB）を超える。
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ["spec/**/*_spec.ts"],
  },
});
