# oxymoron.link

[oxymoron.link](https://oxymoron.link) のトップページ。
VR 機器で開くと没入表示に入れるポートフォリオを、WebXR で作る。

  - Three.js + Vite + TypeScript
  - Cloudflare Workers（静的アセット）
  - Pulumi

仕様書は [#1](https://github.com/limit7412/oxymoron.link/issues/1) にある。

**いまあるのは基盤だけである。**
ツールの設定、デプロイ定義、ワークフローが入っており、ページの中身は仮のものが 1 枚あるだけになっている。
実装は仕様書の 11 章の順に足す。

## 何がどこにあるか

| 場所 | 何 |
| --- | --- |
| `src/` | ブラウザで動くコード。構成は `docs/architecture.md` |
| `spec/` | 単体テスト。`src/` と同じ並びで置く |
| `public/` | そのまま配信するファイル |
| `config/_headers` | 応答ヘッダーの定義。配信物には含めず、デプロイ定義が読む |
| `scripts/` | 検査に使うスクリプト |
| `infra/` | デプロイ定義。Pulumi で Cloudflare の Worker を作る。詳細は `infra/README.md` |
| `.github/workflows/` | 検査とデプロイ |

## 手元で動かす

Node.js は `.node-version` のバージョンを使う。

```
npm ci
npm run dev
```

## 手元で検査する

CI（`.github/workflows/ci.yml`）が流すものと同じである。

```
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run check-size
```

整形は `npm run format` で直せる。

```
cd infra
npm ci
npm run typecheck
```

## どの契機でどこへ出すか

| 契機 | 出す先 | ワークフロー |
| --- | --- | --- |
| プルリクエスト | `dev` | `deploy-dev.yml` |
| `master` への push | `prod` | `deploy-prod.yml` |
| README の更新（1 時間ごとに確かめる） | `prod` | `readme-sync.yml` |
| 手動 | 指定したスタック | `deploy.yml` |

出し方は `deploy.yml` に 1 つだけあり、ほかの 3 つはそれを呼ぶ。

デプロイは、準備が揃うまで止めてある。
揃えるものと、動かしはじめる手順は `infra/README.md` の「手で行う作業」にある。

## ワークフローの uses を変えたとき

アクションはバージョンのタグで固定し、`.github/workflows/actions.lock` にコミットを記録している。
`uses:` を足したり変えたりしたら、ロックファイルを更新する。

```
gh extension install github/gh-actions-lock
gh actions-lock
```
