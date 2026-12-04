# oxymoron.link

[oxymoron.link](https://oxymoron.link) のトップページ。
VR 機器で開くと没入表示に入れるポートフォリオを、WebXR で作る。

  - Three.js + Vite + TypeScript
  - Cloudflare Workers（静的アセット）

仕様書は [#1](https://github.com/limit7412/oxymoron.link/issues/1) にある。

載せる内容は、[limit7412/limit7412](https://github.com/limit7412/limit7412) と [limit7412/curriculum_vitae](https://github.com/limit7412/curriculum_vitae) の README から、ビルドのときに作る。
同じ内容を、環境に応じて 3 つの形で出す。

| 表示 | 条件 | 見え方 |
| --- | --- | --- |
| VR 表示 | 端末が `immersive-vr` に対応している | パネルに囲まれた空間に入り、コントローラーの光線で選ぶ |
| 通常表示 | WebGL2 が使える | ページ内の 3D 空間を、ドラッグで見回す |
| 一覧表示 | 上のどちらも使えない、または利用者が選んだ | HTML の一覧として読む |

## 何がどこにあるか

| 場所 | 何 |
| --- | --- |
| `src/` | ブラウザで動くコードと、README の解析。構成は `docs/architecture.md` |
| `build/` | ビルドのときに README から内容を生成するコード |
| `spec/` | 単体テスト。`src/` と `build/` の並びに合わせて置く |
| `e2e/` | ブラウザで動かす表示テスト |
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

起動のときに 2 つの README を GitHub の API から取得し、`.cache/readme/` に置く。
次の起動からは置いてあるものを使うので、README を取り直すときはこのディレクトリを消す。
取得の回数の制限に当たる場合は、環境変数 `GITHUB_TOKEN` にトークンを入れる。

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
npx playwright install chromium
npm run e2e
```

整形は `npm run format` で直せる。
`npm run e2e` は `dist/` を配信して確かめるので、先に `npm run build` を流す。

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
