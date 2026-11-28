import { defineConfig } from "vitest/config";

// ビルドの出力先は dist/ で、infra/src/site.ts がこのディレクトリを
// Worker のアセットとして上げる。出力先を変えるときは両方を直す。
export default defineConfig({
  build: {
    outDir: "dist",
    // 圧縮後の大きさは scripts/check-size.mjs が測るので、Vite の警告には頼らない。
    reportCompressedSize: false,
  },
  test: {
    include: ["spec/**/*_spec.ts"],
    // テストが 1 つも無いあいだ CI を落とさないための設定である。
    // 最初のテストを足したら外す。外さないと、include の書き間違いで
    // テストが 1 つも走らなくなっても気づけない。
    passWithNoTests: true,
  },
});
