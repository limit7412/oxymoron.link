import { domains } from "./src/domain";
import { stack } from "./src/settings";
import { site, subdomain } from "./src/site";

// oxymoron.link のトップページの配信を定義する。
//
// 中身は src/ にある。
//
//   settings.ts  スタックごとの設定と、名前の頭
//   site.ts      Worker と静的アセット（仕様書 6.3）
//   domain.ts    カスタムドメイン（仕様書 9 章）
//
// このファイルは、それらを繋いで出力を並べるだけである。

export const stackName = stack;
export const workerName = site.scriptName;
export const workersDevEnabled = subdomain.enabled;
export const customDomainHosts = domains.map((domain) => domain.hostname);
