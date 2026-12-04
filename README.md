# oxymoron.link

[oxymoron.link](https://oxymoron.link) のトップページ。
VR 機器で開くと没入表示に入れるポートフォリオを、WebXR で作る。

  - Three.js + Vite + TypeScript
  - Cloudflare Workers（静的アセット）

仕様書は [#1](https://github.com/limit7412/oxymoron.link/issues/1) にある。

**いまあるのは、基盤と、VR に入れることを確かめるための仮の空間である。**
ページを開くと立方体が 1 つ表示され、VR 機器では「VR で入る」のボタンから没入表示に入り、コントローラーの光線で立方体を選べる。
ポートフォリオの内容はまだ無い。実装は仕様書の 11 章の順に足す。

## 何がどこにあるか

| 場所 | 何 |
| --- | --- |
| `src/` | ブラウザで動くコード。構成は `docs/architecture.md` |
| `spec/` | 単体テスト。`src/` と同じ並びで置く |
| `public/` | そのまま配信するファイル |
| `public/_headers` | 応答ヘッダーの定義。Wrangler がアセットと一緒に読み、ファイルそのものは配信されない |
| `scripts/` | 検査に使うスクリプト |
| `wrangler.jsonc` | Worker の定義。詳細は `docs/deploy.md` |
| `.github/workflows/` | 検査と、README の更新の確認 |

## 手元で動かす

Node.js は `.node-version` のバージョンを使う。

```
npm ci
npm run dev
```

VR 機器が無い環境では「VR で入る」のボタンは出ない。
PC のブラウザで VR の表示を確かめるときは、WebXR のエミュレーターの拡張機能を使う。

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

## どの契機でどこへ出すか

出すのは Cloudflare の Workers Builds である。
Cloudflare の側で Worker にこのリポジトリを繋いであり、push のたびに Cloudflare がビルドして出す。

| 契機 | 出す先 |
| --- | --- |
| `master` への push | 本番 |
| それ以外のブランチへの push | そのブランチの Preview |
| README の更新（1 時間ごとに確かめる） | 本番 |

Preview の URL は、プルリクエストに Cloudflare がコメントで付ける。
変更は、マージの前にその URL で確かめる。

GitHub Actions は検査だけを行う。
README の更新だけは `readme-sync.yml` が確かめ、変わっていれば Workers Builds の Deploy Hook を叩く。

Cloudflare の側の設定と、人が置くものは `docs/deploy.md` にある。

## ワークフローの uses を変えたとき

アクションはバージョンのタグで固定し、`.github/workflows/actions.lock` にコミットを記録している。
`uses:` を足したり変えたりしたら、ロックファイルを更新する。

```
gh extension install github/gh-actions-lock
gh actions-lock
```
