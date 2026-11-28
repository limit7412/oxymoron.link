import * as fs from "node:fs";
import * as path from "node:path";

import * as cloudflare from "@pulumi/cloudflare";

import { cloudflareAccountId, noindex, prefix, workersDev } from "./settings";

// 配信する Worker。中身は Vite の出力（リポジトリ直下の dist/）だけで、
// スクリプトは持たない（仕様書 6.3）。
//
// スクリプトを書かないのは、静的アセットへのリクエストが Workers の課金の
// 対象にならず、スクリプトを挟むと対象になるためである。

/**
 * Vite の出力先。プログラムは infra/ を作業ディレクトリにして動くので、
 * そこからの相対パスで指す。
 *
 * 絶対パスにしないのは、この値がそのまま state に記録されるためである。
 * 手元と CI でパスが違うと、内容が同じでも毎回差分が出る。
 */
const ASSETS_DIRECTORY = "../dist";

/** 応答ヘッダーの定義。配信物には含めず、アセットの設定として渡す */
const HEADERS_FILE = "../config/_headers";

// ビルドを飛ばして pulumi up を流すと、空のディレクトリや古い内容が上がる。
// 入口のファイルが無ければ、ここで止める。
if (!fs.existsSync(path.join(ASSETS_DIRECTORY, "index.html"))) {
  throw new Error(
    `${ASSETS_DIRECTORY}/index.html が無い。リポジトリ直下で npm run build を流してから pulumi up する`,
  );
}

/**
 * _headers の中身を組み立てる。
 *
 * noindex が有効なスタックでは、すべてのパスに X-Robots-Tag を足す。
 * 開発中のページが検索に載らないようにするためである（仕様書 5.3）。
 */
function buildHeaders(): string {
  const base = fs.readFileSync(HEADERS_FILE, "utf8");
  if (!noindex) {
    return base;
  }
  return `${base}\n/*\n  X-Robots-Tag: noindex\n`;
}

export const site = new cloudflare.WorkersScript("site", {
  accountId: cloudflareAccountId,
  scriptName: prefix,
  // ランタイムの挙動を固定する日付。スクリプトを持たないので影響は小さいが、
  // 省くと作成した日の挙動に固定され、作り直すたびに変わる。
  compatibilityDate: "2026-11-01",
  assets: {
    directory: ASSETS_DIRECTORY,
    config: {
      headers: buildHeaders(),
      // /foo へのリクエストに /foo.html や /foo/index.html を返す。
      htmlHandling: "auto-trailing-slash",
      // 存在しないパスには 404.html を 404 で返す（public/404.html）。
      notFoundHandling: "404-page",
    },
  },
});

/**
 * workers.dev の URL で配信するかどうか。
 *
 * dev ではこの URL が確認用の入口になる。prod ではカスタムドメインを繋いだあとで
 * 閉じる。同じ内容が 2 つの URL で配信される状態を避けるためである（仕様書 6.4）。
 *
 * バージョンごとのプレビュー URL は使わないので、常に閉じておく。
 */
export const subdomain = new cloudflare.WorkersScriptSubdomain("site", {
  accountId: cloudflareAccountId,
  scriptName: site.scriptName,
  enabled: workersDev,
  previewsEnabled: false,
});
