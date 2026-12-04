# デプロイ

oxymoron.link のトップページを、どう配信し、どう出すかを書く。
仕様書は #1 にある（6 章、7 章、9 章）。

配信するのは Cloudflare の Worker 1 つである。
中身は Vite の出力（`dist/`）だけで、スクリプトは持たない。
定義は、リポジトリ直下の `wrangler.jsonc` にある。

出すのは Workers Builds である。
Cloudflare の側で Worker にこのリポジトリを繋いであり、push のたびに Cloudflare がビルドして出す。
GitHub Actions は検査だけを行い、Cloudflare の資格情報を持たない。

## どの契機でどこへ出すか

| 契機 | 出す先 | 流れるコマンド |
| --- | --- | --- |
| `master` への push | 本番 | `npm run build` → `npx wrangler deploy` |
| それ以外のブランチへの push | そのブランチの Preview | `npm run build` → `npx wrangler preview` |
| README の更新（1 時間ごとに確かめる） | 本番 | `readme-sync.yml` が Deploy Hook を叩き、`master` のビルドを起こす |

本番と Preview は、同じ Worker の下にある。
Preview はブランチごとに 1 つ作られ、そのブランチへ push するたびに中身が入れ替わる。

## Preview

Preview の URL は次の形になる。

```
https://<Preview の名前>-<Worker の名前>.<アカウントのサブドメイン>.workers.dev
```

Preview の名前はブランチ名から作られる。
プルリクエストがあれば、Cloudflare がその URL をコメントで付ける。

変更は、マージの前にこの URL で確かめる。
実機（Steam Frame）での確認も、ここで行う。

**Preview の URL は公開されている。**
URL を知っていれば誰でも開ける。
検索には載らない。workers.dev の Preview の URL には、Cloudflare が `X-Robots-Tag: noindex` を足すためである。

Preview は、Free プランでは Worker ごとに 100 個まで置ける。
上限に達すると、最後に出してから最も時間の経ったものから消える。
手で消すときは次のとおり。

```
npx wrangler preview delete --name <Preview の名前>
```

**Preview（`wrangler preview`）は、いまはオープンベータである**（Wrangler 4.171.0 の表示による）。
コマンドや設定の形が変わったときは、`package.json` の Wrangler を上げる変更と一緒にここを直す。

## Worker の定義

`wrangler.jsonc` に置く値は次のとおり。

| 設定 | 内容 |
| --- | --- |
| `name` | Worker の名前。Cloudflare の側の名前と揃える |
| `assets.directory` | Vite の出力先（`dist/`） |
| `assets.not_found_handling` | 存在しないパスに `404.html` を返す |
| `workers_dev` | workers.dev の URL で配信するか。カスタムドメインを繋いだあとで閉じる |
| `previews` | Preview の設定。変数もバインディングも無いので空である |
| `routes` | カスタムドメイン。切り替えのときに足す |

**`name` は Cloudflare の側の Worker の名前と揃える。**
違っているとビルドが失敗する。
一度出したあとで変えると、別の Worker になり、workers.dev の URL も変わる。

**`account_id` は書かない。**
Workers Builds が、繋いだアカウントのものを渡す。
アカウント ID もゾーン ID も、このリポジトリのどこにも置かない（`AGENTS.md`）。

応答ヘッダーは `public/_headers` に書く。
Vite がこのファイルを `dist/` へ写し、Wrangler がアセットと一緒に読む。
ファイルそのものは配信されない。

Wrangler と Node.js のバージョンは、このリポジトリが決める。
Workers Builds は、`package.json` に固定した Wrangler を使う。
Preview には Wrangler 4.135.0 以降が要る。
Node.js は `.node-version` で固定してあり、CI と同じファイルである。
Workers Builds がこのファイルのとおりの Node.js で動くかは、最初のビルドのログで確かめる。

## ビルドのときの README の取得

`npm run build` は、2 つの README を GitHub から取得して内容を作る（`build/main.ts`）。
取得か検証に失敗すればビルドが失敗し、配信中のページは前回の内容のまま残る。

取得には GitHub の API を使う。
Workers Builds にはトークンを渡していないので、API の回数の制限は、ビルドが動く IP アドレスごとに数えられる。
この IP アドレスは他の利用者と共有されるので、制限に当たることがある。
当たったときは、`raw.githubusercontent.com` から本文を取得する経路へ切り替わり、ビルドは続く。

API だけで取得させたい場合は、Worker の Settings → Builds の変数に `GITHUB_TOKEN` を置く。
公開リポジトリを読むだけなので、権限を何も付けないトークンで足りる。

## 手元から確かめる

`dist/` に何が入り、Wrangler がそれをどう読むかは、出さずに確かめられる。

```
npm run build
npx wrangler deploy --dry-run
```

手元から実際に出すこと（`npx wrangler deploy`）は、通常は行わない。
本番へ出るのは `master` へのマージだけにする（`AGENTS.md`）。

## 手で行う作業

リポジトリに載らず、人が置くものがある。
上から順に行う。

**1. Worker にリポジトリを繋ぐ。**
Cloudflare のダッシュボードで Worker を開き、Settings → Builds から繋ぐ。

| 欄 | 値 |
| --- | --- |
| Git ブランチ（本番） | `master` |
| ビルド コマンド | `npm run build` |
| デプロイ コマンド | `npx wrangler deploy` |
| プレビュー コマンド | `npx wrangler preview` |
| ルート ディレクトリ | `/` |

`master` 以外のブランチでもビルドが走るよう、Branch control で Preview のビルドを有効にする。

API トークンは、Workers Builds が自分で作るものに任せる。
このリポジトリにも GitHub の Secrets にも、Cloudflare のトークンは置かない。

**2. `master` のブランチ保護を置く。**
Workers Builds は、検査の成功を待たない。
`master` へ入った内容はそのまま本番へ出るので、`ci.yml` の検査を required に足しておく。
足していなければ、検査の落ちた内容も本番へ出る。

**3. README の定期確認を動かしはじめる。**
Worker の Settings → Builds → Deploy Hooks で、ブランチ `master` の Deploy Hook を作る。
出来た URL を、リポジトリの Secrets に `CLOUDFLARE_DEPLOY_HOOK_URL` で登録する。

**Deploy Hook の URL は、資格情報として扱う。**
認証のヘッダーは無く、URL を知っていれば誰でも本番のビルドを起こせる。
漏れたと思ったら、その Deploy Hook を消して作り直す。

そのうえで、リポジトリの変数（Settings → Secrets and variables → Actions → Variables）に `README_SYNC_ENABLED` を `true` で足す。
足すのは、配信中のページが `build-info.json` を出すようになってからにする（仕様書 3.6）。
それより前に足すと、`readme-sync.yml` は毎時失敗する。

## Pulumi と GitHub Actions のデプロイから移るとき

以前は、Pulumi で `dev` と `prod` の 2 つの Worker を作り、GitHub Actions から出していた。
いまの Worker（`qazx7412-oxymoron-link`）は、それらとは別に作って、リポジトリを繋いだものである。
以前の構成のために置いたものが残っていれば、次のとおり片付ける。

| 置いてあるもの | どうするか |
| --- | --- |
| 以前の Worker（`qazx7412-oxymoron-link-dev` と `qazx7412-oxymoron-link-prod`） | どちらも消す。役目は、いまの Worker とその Preview が引き継ぐ |
| Pulumi Cloud のスタック `dev` と `prod` | 消す |
| Pulumi Cloud の、このリポジトリのための認可ポリシー | 消す |
| GitHub の Secrets `CLOUDFLARE_API_TOKEN`、`PULUMI_CONFIG_PASSPHRASE` | 消す |
| Cloudflare の、デプロイ用に作った API トークン | 失効させる |
| GitHub の変数 `DEPLOY_ENABLED` | 消す |
| GitHub の environment `dev` と `prod` | 消す |
| ブランチ保護の required に入れた `infra-ci.yml` の検査 | 外す。残すと、どのプルリクエストもマージできなくなる |

**以前の Worker を消すのは、いまの Worker の URL でページが見えることを確かめてからにする。**
先に消すと、確かめるあいだ、どの URL でもページが見えなくなる。

## ドメインを切り替える

手順の全体は仕様書 9 章にある。
ここには、設定をどう変えるかだけを書く。

**本番の設定を変える操作なので、実行の前に必ず確認を取る。**

カスタムドメインを繋ぐと、DNS レコードと証明書は Cloudflare が作る。
同じ名前のレコードが既にあると失敗するので、既存のレコードを先に手で消す。
消す前に、戻せるよう内容を控えておく。

`wrangler.jsonc` に次を足して `master` へ入れると、本番へのデプロイがドメインを繋ぐ。

```jsonc
"routes": [
  { "pattern": "oxymoron.link", "custom_domain": true }
]
```

確かめたあとで `www.oxymoron.link` を足し、最後に `"workers_dev": false` で workers.dev の URL を閉じる。

**workers.dev の URL を閉じると Preview の URL がどうなるかは、まだ確かめていない。**
Preview の URL も workers.dev の下にあるためである。
閉じる前に Cloudflare の文書で確かめ、Preview が見えなくなるなら、閉じずに残すか、Preview 用のドメインを置く。

www から oxymoron.link への転送は、ゾーンのリダイレクトルールで行い、手で置く。
置いたら、その内容をここに記録する。

戻すときは、`routes` を外して出し、リダイレクトルールを消し、控えたレコードを戻す。
