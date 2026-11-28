# infra

oxymoron.link のトップページを配信するための定義。
仕様書は #1 にある（6 章、7 章、9 章）。

Pulumi（TypeScript）で、Cloudflare の Worker を 1 つ作る。
中身は Vite の出力（リポジトリ直下の `dist/`）だけで、スクリプトは持たない。

**まだ一度も出していない。**
`pulumi preview` が通るところまでは確かめたが、アセットだけの Worker を実際に作れるか、応答ヘッダーと 404 のページが効くかは、最初の `dev` へのデプロイで確かめる（仕様書のリスク R-2）。
動かなかった場合の切り替え先は仕様書 6.3 にある。

## ファイルの並び

| ファイル | 何があるか |
| --- | --- |
| `Pulumi.yaml` | プロジェクトの定義と、設定の宣言 |
| `Pulumi.example.yaml` | スタックごとの値の雛形 |
| `init-stack.sh` | スタックを作って設定を入れる |
| `deploy.sh` | 手元から、ビルドして `pulumi up` までをひと通り流す |
| `index.ts` | `src/` を繋いで出力を並べるだけ |
| `src/settings.ts` | スタックごとの設定と、名前の頭 |
| `src/site.ts` | Worker と静的アセット、workers.dev の URL |
| `src/domain.ts` | カスタムドメイン |

## 何を作るか

| 対象 | リソース | 条件 |
| --- | --- | --- |
| Worker（静的アセットつき） | `cloudflare.WorkersScript` | 常に |
| workers.dev の URL の開閉 | `cloudflare.WorkersScriptSubdomain` | 常に |
| カスタムドメイン | `cloudflare.WorkersCustomDomain` | `customDomains` に入れたホスト名ごと |

応答ヘッダーは `../config/_headers` に書く。
このファイルは配信物に含めず、`src/site.ts` が読んで Worker のアセット設定として渡す。
`noindex` が有効なスタックでは、同じ場所で `X-Robots-Tag: noindex` が足される。

## 名前の付け方

作るものの名前は `qazx7412-oxymoron-link-<スタック名>` である。

頭を作成者の名前から始めるのは、同じ Cloudflare アカウントに置いた他のものと見分けるためである。
スタック名まで含めるので、`dev` と `prod` を並べても衝突しない。

Worker の名前は workers.dev の URL にそのまま現れる。
`dev` スタックの確認用 URL は `https://qazx7412-oxymoron-link-dev.<アカウントのサブドメイン>.workers.dev` になる。

**スタック名は小文字、数字、ハイフンだけ、16 文字までにする。**
外れていれば `pulumi up` の最初で止まる。

**一度出したあとで名前を変えると、Worker は作り直しになる。**
workers.dev の URL が変わり、カスタムドメインも繋ぎ直しになる。

## 設定

スタックごとの値は `Pulumi.<スタック名>.yaml` に入る。
**このファイルは commit する。**

| 設定 | 内容 | 既定 |
| --- | --- | --- |
| `cloudflareAccountId` | Cloudflare のアカウント ID | 必須 |
| `noindex` | 応答に `X-Robots-Tag: noindex` を付けるか | 付けない |
| `workersDev` | workers.dev の URL で配信するか | 配信する |
| `zoneId` | カスタムドメインが属するゾーンの ID | 空 |
| `customDomains` | Worker に繋ぐカスタムドメインの一覧 | 空 |

平文で入るのは識別子だけである。
アカウント ID もゾーン ID も、トークンと組にならなければ何もできないので、読まれる前提で置く。

**識別子の実際の値を書いてよいのは、このファイルだけである。**
issue、プルリクエスト、コミットメッセージ、文書には書かない。

secret にあたる設定は、いまは無い。
足すことになったら `pulumi config set --secret` で入れる。
その暗号文は commit されて公開されるので、パスフレーズの強度がそのまま守りになる（下の「パスフレーズの作り方」）。

## 状態の置き場所

Pulumi Cloud に置く。
置き場所は `Pulumi.yaml` の `backend.url` で固定してある。

手元では `pulumi login` する。
CI はトークンを持たず、GitHub Actions の OIDC を Pulumi Cloud のアクセストークンへ交換する。

**環境変数 `PULUMI_BACKEND_URL` は `backend.url` を上書きする。**
意図せず別の state を触らないよう、この変数はシェルに残さないこと。

**state の中の secret は預けない。**
`--secrets-provider passphrase` を使うので、Pulumi Cloud にあるのは `PULUMI_CONFIG_PASSPHRASE` で暗号化した暗号文だけである。
スタックを手で作るときも、この指定を省かないこと。
Pulumi Cloud での既定はサービス側の鍵管理であり、省くと secret の鍵まで預けることになる。
`init-stack.sh` は付けて渡している。

### パスフレーズの作り方

**覚えずに作る。**
生成してパスワードマネージャへ入れる。

```
openssl rand -base64 32
```

`init-stack.sh` は 32 文字未満を受け付けない。
パスフレーズを無くすと state の secret を読めなくなるので、控えておくこと。

## Cloudflare の API トークン

ダッシュボードの「My Profile → API Tokens」から作る。

**渡し方は環境変数 `CLOUDFLARE_API_TOKEN` である。**
スタックの設定には入れない。

要る権限は、次のものを見込んでいる。

| 対象 | 権限 | 何のため |
| --- | --- | --- |
| アカウント | Workers Scripts の編集 | Worker とアセットの作成、更新 |
| ゾーン oxymoron.link | Workers Routes の編集 | カスタムドメインの接続 |
| ゾーン oxymoron.link | DNS の編集 | カスタムドメインが作る DNS レコード |

**この表は見込みであり、まだ確かめていない。**
最初のデプロイで実際に要った最小の組み合わせに直す。
カスタムドメインを繋ぐまでは、ゾーンの 2 つは要らない。

トークンを発行する権限（Account API Tokens）は付けない。
このプログラムはトークンを発行しないためである。

## 初回にすること

```
cd infra
npm ci

# 状態は Pulumi Cloud にある。初回だけログインする
pulumi login

# パスフレーズは覚えずに作る（「パスフレーズの作り方」を参照）。
# 値を export の右辺に書かない。シェルの履歴に平文で残る。
# read の -p は zsh では別の意味になるので、プロンプトは printf で出す
printf 'PULUMI_CONFIG_PASSPHRASE: '
read -rs PULUMI_CONFIG_PASSPHRASE && echo
export PULUMI_CONFIG_PASSPHRASE

./init-stack.sh dev
./init-stack.sh prod
```

出来上がった `Pulumi.dev.yaml` と `Pulumi.prod.yaml` を commit する。

## 手元からデプロイする

```
printf 'CLOUDFLARE_API_TOKEN: '; read -rs cloudflare_token && echo

CLOUDFLARE_API_TOKEN="$cloudflare_token" infra/deploy.sh dev
```

**`CLOUDFLARE_API_TOKEN` は export しない。**
export すると、デプロイが終わったあとも呼び出し元のシェルに残り、そこで動かすものすべてへ引き継がれる。

`deploy.sh` の側でも、受け取ったらすぐ環境から外し、`pulumi up` へ渡すときだけ戻している。
渡ってきたまま進むと、`npm ci` が動かす依存パッケージのインストールスクリプトからも、このトークンが見えるためである。

`prod` へ手元から出すのは、指示があったときだけにする（`AGENTS.md`）。

## 手で行う作業

デプロイ定義に載らず、人が置くものがある。
ワークフローからのデプロイは、これが揃うまで変数で止めてある。
上から順に行う。

**1. スタックの設定を作って commit する。**
「初回にすること」のとおり。

**2. Pulumi Cloud に GitHub Actions を OIDC issuer として登録する。**
同じ Pulumi Cloud の組織で、既に他のリポジトリのために登録してあれば、issuer の登録は要らない。
足すのは、このリポジトリのための認可ポリシーだけである。

コンソールの Settings → Access Management → OIDC Issuers で行う。

| 欄 | 値 |
| --- | --- |
| Name | `github-actions` |
| URL | `https://token.actions.githubusercontent.com` |
| Max expiration (seconds) | `3600` |
| Thumbprint | 空のまま |

認可ポリシーは、Subject 違いで 4 つ足す。

| 項目 | 値 |
| --- | --- |
| Decision | Allow |
| Token type | Personal |
| Scope | `user:<Pulumi Cloud のユーザー名>` |
| Audience | `urn:pulumi:org:<組織名>` |
| Subject（`dev`、新しい形） | `repo:<所有者>@<所有者の数値 ID>/oxymoron.link@<リポジトリの数値 ID>:environment:dev` |
| Subject（`dev`、古い形） | `repo:<所有者>/oxymoron.link:environment:dev` |
| Subject（`prod`、新しい形） | `repo:<所有者>@<所有者の数値 ID>/oxymoron.link@<リポジトリの数値 ID>:environment:prod` |
| Subject（`prod`、古い形） | `repo:<所有者>/oxymoron.link:environment:prod` |

形が 2 つあるのは、GitHub がこの claim の形を移しているためである。
数値 ID は `gh api /repos/<所有者>/oxymoron.link --jq '"\(.owner.id) \(.id)"'` で引ける。

**Subject は `:*` で終わらせない。**
`repo:<所有者>/<リポジトリ>:*` にすると、そのリポジトリのどのブランチ、どのプルリクエストのワークフローからでもトークンを引ける。
上の 4 つはどれも完全一致である。

`deploy.yml` の `organization` と `scope`、`ORG` は、ここで入れた値と揃える。

**3. environment `dev` と `prod` を作る。**
`deploy.yml` のジョブは、出す先と同じ名前の environment を参照する。
存在しない environment を参照して動かすと、保護規則の無い environment が自動で作られるので、先に作っておく。

Settings の Environments で、Deployment branches and tags を次のとおりにする。

| environment | 許す ref |
| --- | --- |
| `dev` | 絞らない（No restriction） |
| `prod` | 「Selected branches and tags」で、ブランチ `master` だけ |

`prod` にタグは許さない。
タグを許すと、write 権限を持つ者が未レビューのコミットにタグを打ち、その ref で `deploy.yml` を手で流すだけで `prod` を名乗れる。

`dev` を絞らないので、write 権限を持つ者は、どのブランチの内容でも `dev` へ出せる。
Cloudflare のトークンは `dev` と `prod` で同じものなので、`dev` を名乗れるジョブは `prod` の Worker にも手が届く。
`prod` を守っているのは environment の規則ではなく、write 権限を誰に渡すかである。
一人で書いているあいだはこれで足りる。書く者が増えたら、トークンを environment ごとの Secrets に分ける。

**4. Secrets を登録する。**

| 名前 | 中身 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 「Cloudflare の API トークン」のもの |
| `PULUMI_CONFIG_PASSPHRASE` | スタックを作ったときのパスフレーズ |

Pulumi Cloud のトークンは登録しない。

**5. `master` のブランチ保護を置く。**
`deploy-prod.yml` は検査の成功を前提にしていない。
`master` へ入った内容はそのまま `prod` へ出るので、`ci.yml` と `infra-ci.yml` の検査を required に足しておく。
足していなければ、検査の落ちた内容も `prod` へ出る。

**6. デプロイを動かしはじめる。**
リポジトリの変数（Settings → Secrets and variables → Actions → Variables）に `DEPLOY_ENABLED` を `true` で足す。
以後、プルリクエストで `dev` へ、`master` への push で `prod` へ出る。

`prod` のスタックは、カスタムドメインを繋ぐまでは workers.dev の URL でしか見えない。
本番のドメインには触れない。

**7. README の定期確認を動かしはじめる。**
変数 `README_SYNC_ENABLED` を `true` で足す。
足すのは、配信中のページが `build-info.json` を出すようになってからにする（仕様書 3.6）。
それより前に足すと、`readme-sync.yml` は毎時失敗する。

## ドメインを切り替える

手順の全体は仕様書 9 章にある。
ここには、設定をどう変えるかだけを書く。

**本番の設定を変える操作なので、実行の前に必ず確認を取る。**

カスタムドメインを繋ぐと、DNS レコードと証明書は Cloudflare が作る。
同じ名前のレコードが既にあると失敗するので、既存のレコードを先に手で消す。
既存のレコードは Pulumi が作ったものではないので、ここからは消せない。
消す前に、戻せるよう内容を控えておく。

`Pulumi.prod.yaml` に次を足して `master` へ入れると、`prod` へのデプロイがドメインを繋ぐ。

```yaml
config:
  oxymoron-link:zoneId: <ゾーン ID>
  oxymoron-link:customDomains:
    - oxymoron.link
```

確かめたあとで `www.oxymoron.link` を足し、最後に `workersDev: false` で workers.dev の URL を閉じる。

www から oxymoron.link への転送は、ゾーンのリダイレクトルールで行い、手で置く。
リダイレクトルールは、ゾーンに 1 つしか置けないルールセットの中に入る。
このプログラムがそのルールセットを持つと、ゾーンの他の用途のルールまで抱えることになるためである。
置いたら、その内容をここに記録する。

戻すときは、`customDomains` を空に戻して出し、リダイレクトルールを消し、控えたレコードを戻す。
