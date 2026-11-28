import * as pulumi from "@pulumi/pulumi";

// スタックごとの設定。値は Pulumi.<スタック名>.yaml にあり、宣言は Pulumi.yaml にある。

const config = new pulumi.Config();

/** スタック名の上限。下の checkStackName に導き方を書いてある */
const MAX_STACK_NAME = 16;

/**
 * スタック名を物理名に使えるか確かめる。
 *
 * Pulumi のスタック名はここより緩く、大文字も `_` も長い名前も通る。
 * Worker の名前は workers.dev の URL のホスト名になるので、DNS のラベルとして
 * 使える文字と長さ（63 文字）に収める必要がある。実際に作りに行くまで
 * 分からないので、ここで止める。
 *
 * 頭の `qazx7412-oxymoron-link-` が 23 文字なので 40 文字まで置けるが、
 * 16 文字にしてある。プレビュー URL はこの名前の前にさらに接頭が付くためである。
 */
function checkStackName(name: string): string {
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) {
    throw new Error(
      `スタック名 "${name}" は物理名に使えない。` +
        "小文字、数字、ハイフンだけで、先頭と末尾は小文字か数字にする",
    );
  }
  if (name.length > MAX_STACK_NAME) {
    throw new Error(
      `スタック名 "${name}" が長い（${name.length} 文字）。${MAX_STACK_NAME} 文字までにする`,
    );
  }
  return name;
}

export const stack = checkStackName(pulumi.getStack());

/**
 * リソース名の頭。
 *
 * 作成者の名前から始めるのは、同じ Cloudflare アカウントに置いた他のものと
 * 見分けるためである。スタック名まで含めるので、dev と prod を並べても衝突しない。
 *
 * 一度出したあとで変えると、Worker は作り直しになり、workers.dev の URL も変わる。
 */
export const prefix = `qazx7412-oxymoron-link-${stack}`;

export const cloudflareAccountId = config.require("cloudflareAccountId");

/** Worker に繋ぐカスタムドメイン。空なら繋がない */
export const customDomains = config.getObject<string[]>("customDomains") ?? [];

// 空文字を未設定として扱う。宣言した設定に既定が無いと、未設定のときに
// pulumi が止まるので、Pulumi.yaml では既定を空文字にしてある。
const zoneIdValue = config.get("zoneId") || undefined;
if (customDomains.length > 0 && zoneIdValue === undefined) {
  throw new Error("customDomains を入れるときは zoneId も要る");
}
export const zoneId = zoneIdValue;

export const workersDev = config.getBoolean("workersDev") ?? true;
export const noindex = config.getBoolean("noindex") ?? false;
