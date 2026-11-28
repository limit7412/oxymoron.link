// 初回に読み込むスクリプトの、圧縮後の大きさを測る（仕様書 5.1、7.2）。
//
// dist/assets/ の .js を gzip して合計し、上限を超えていれば落とす。
// 後から読み込むチャンクを分けるようになったら、初回に要るものだけを数える形へ直す。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

// 上限（KB）。仕様書の目標は 200 KB 前後で、Three.js を組み込んだ最小構成を
// 実測してから確定する。それまでの仮の値である。
const LIMIT_KB = 250;

const dir = join("dist", "assets");
const files = readdirSync(dir).filter((name) => name.endsWith(".js"));

let total = 0;
for (const name of files) {
  const size = gzipSync(readFileSync(join(dir, name))).length;
  total += size;
  console.log(`${(size / 1024).toFixed(1).padStart(8)} KB  ${name}`);
}

const totalKb = total / 1024;
console.log(`${totalKb.toFixed(1).padStart(8)} KB  合計（上限 ${LIMIT_KB} KB）`);

if (totalKb > LIMIT_KB) {
  console.error(`スクリプトが上限を超えた（${totalKb.toFixed(1)} KB > ${LIMIT_KB} KB）`);
  process.exit(1);
}
