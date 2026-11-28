import * as cloudflare from "@pulumi/cloudflare";

import { cloudflareAccountId, customDomains, zoneId } from "./settings";
import { site } from "./site";

// Worker に繋ぐカスタムドメイン（仕様書 9 章）。
//
// customDomains が空のあいだは何も作らない。本番のドメインを切り替えるのは
// 設定にホスト名を足したときで、それまではこのファイルは何もしない。
//
// 繋ぐと、DNS レコードと証明書は Cloudflare が作る。同じ名前のレコードが
// 既にあると失敗するので、既存のレコードは先に手で消しておく（infra/README.md）。
// 既存のレコードは Pulumi が作ったものではなく、ここからは消せない。

export const domains = customDomains.map(
  (hostname) =>
    new cloudflare.WorkersCustomDomain(
      // リソース名にホスト名を入れる。添字にすると、並びを変えただけで
      // 別のドメインとして付け替えが起きる。
      `domain-${hostname}`,
      {
        accountId: cloudflareAccountId,
        // 空でないことは settings.ts が確かめている。
        zoneId: zoneId as string,
        hostname,
        service: site.scriptName,
      },
    ),
);
