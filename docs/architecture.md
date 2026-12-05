# 設計

このドキュメントは、コードを触る人が最初に読むものである。
何をどこに置くか、どの向きに依存してよいかを述べる。

実装に合わせてこの文書を保ち、仕様書（issue #1）と食い違ったら、実装で決めたほうへ両方を揃える。

## 2 つの実行の場面

コードが動く場面は 2 つある。

**ビルドのとき**は Node.js で動き、2 つの README を取得して解析し、ページの内容を生成する。
**ページを開いたとき**はブラウザで動き、生成済みの内容から 3D 空間と HTML を組み立てる。

ブラウザは GitHub へ問い合わせない。
README の解析に使うコードとライブラリは、配信物に含めない。

## ディレクトリ構成

```
src/
  main.ts                    ブラウザ側の composition root
  portfolio/                 中立のコンテキスト（他のコンテキストに依存しない）
    models.ts                  Profile と、その部品（作品、分類、経歴、スキル、アカウント、記事、楽曲）。Panel、Pointed、状態
    repository.ts              ProfileRepository（取得元の抽象）、PanelView（表示先の抽象）
    panels.ts                  Profile から Panel の並びを組み立てる
    usecase.ts                 選択と「あとで開く」の状態を持ち、表示先へ渡す
  readme/                    取得元の実装：GitHub の README（ビルドのときだけ動く）
    models.ts                  見出しの木、取得元の設定、失敗を表す例外
    repository.ts              README を取得する。ProfileRepository 実装
    parser.ts                  Markdown を見出しの木へ直す
    usecase.ts                 見出しの木から Profile を組み立て、検証する
  snapshot/                  取得元の実装：ビルド済みのデータ（ブラウザで動く）
    repository.ts              生成済みの Profile を返す ProfileRepository 実装
    profile.d.ts               生成済みの Profile を入れたモジュールの型
  scene/                     表示先の実装：Three.js の空間
    models.ts                  配置の寸法、テーマの型、光線で選べるものの抽象（RayTarget）
    layout.ts                  弧状の配置と、配線の道筋の計算
    panel_texture.ts           パネルの面をキャンバスに描く。折り返しと省略
    detail.ts                  VR の詳細パネルの割り付けと描画
    theme.ts                   テーマの定義
    repository.ts              PanelView と RayTarget の実装（メッシュの生成と更新、視点）
  xr/                        WebXR
    models.ts                  セッションの状態、基準空間の種類
    repository.ts              セッションの開始と終了、コントローラー入力の抽象と実装
    usecase.ts                 対応の判定、出入り、光線が指したものを portfolio へ伝える
  page/                      表示先の実装：HTML
    repository.ts              PanelView 実装（表示の切り替え、パネルの並び、詳細のダイアログ、「あとで開く」）
    xr_entry.ts                VR への出入りのボタンと、入れなかったときの文言
    player.ts                  VR の中から再生した楽曲のプレイヤー
  runtime/                   実行環境
    renderer.ts                レンダラーと描画ループ
    pointer.ts                 マウスとタッチの入力
    capability.ts              WebGL2 と WebXR が使えるか、動きを減らす設定が有効かの判定
  error/
    usecase.ts                 例外を受けて一覧表示へ落とす
build/
  main.ts                    ビルド側の composition root。Vite のプラグインとして動く
  html.ts                    一覧表示の HTML とメタ情報の生成
  site.ts                    README に無く、このサイトが独自に持つ内容（楽曲）
spec/                        src と build の並びに合わせて置く単体テスト（<名前>_spec.ts）
e2e/                         ブラウザで動かす表示テスト
```

## 内容の生成

README からページの内容を作る処理は、Vite のプラグイン（`build/main.ts`）として動く。
ビルドと開発サーバーの起動のたびに、次の順で進む。

1. `readme/repository` が 2 つの README を GitHub の API から取得する。
2. `readme/parser` が Markdown を見出しの木へ直す。
3. `readme/usecase` が見出しの木から `Profile` を組み立て、検証する。`build/main` が、README に無い楽曲（`build/site.ts`）をそこへ足す。
4. `portfolio/panels` が `Profile` から `Panel` の並びを作る。
5. `build/html` が一覧表示の HTML とメタ情報を作り、`index.html` の目印（`<!--portfolio:list-->` と `<!--portfolio:head-->`）と置き換える。

3 が失敗すればビルドが失敗し、デプロイまで進まない。
`Profile` は `virtual:profile` というモジュールとしてバンドルに入り、ブラウザでは `snapshot/repository` がそれを返す。
どの README のどの版から作ったかは `build-info.json` に記録し、配信物に入れる。

手元では、取得した README を `.cache/readme/` に置き、次からはそれを使う。
README を取り直すときは、このディレクトリを消す。
CI と Workers Builds では置かずに、毎回取得する。
API が応じなかったときは、`raw.githubusercontent.com` から本文を取得する（`docs/deploy.md`）。

## 状態と入力

選択の状態は `portfolio/usecase` が 1 か所で持つ。
状態は、パネルの並び、指しているもの、詳細を開いているパネル、詳細のページ、「あとで開く」に積んだリンクの 5 つである。

```
ポインター（runtime/pointer）──▶ scene が光線から Pointed を引く ─┐
コントローラー（xr）────────────▶ scene が光線から Pointed を引く ─┼─▶ portfolio/usecase ──▶ 状態 ──▶ scene
キーボード、ダイアログ（page）────────────────────────────────────┘                          └──▶ page
```

入力は `point`（指した）と `select`（選んだ）の 2 つだけで、通常表示のポインター、キーボード、VR のコントローラーが同じものを呼ぶ。
何を指しているかは `Pointed` で表し、パネルのほかに、詳細パネルの「閉じる」、リンク、ページ送り、楽曲の「再生」、「VR を終了」がある。

状態が変わるたびに、usecase はすべての表示先へ状態の全体を渡す。
どこが変わったかは、表示先が前回の状態と比べて決める。
表示先ごとに「開く」「閉じる」「強調する」の呼び出しを並べる形にしないのは、表示先を足すたびに usecase の側の呼び出しが増えるためである。

詳細の出し方は表示先によって違う。
通常表示では `page` が HTML のダイアログで出し、中身は一覧表示の該当する節から写す。
VR では `scene` が詳細パネルを空間に出し、リンクは開かずに「あとで開く」へ積む。
VR に入っているかどうかは、composition root が `xr` の状態を見て 2 つの表示先へ伝える。

楽曲の再生は、VR では 2 つの表示先が分けて受け持つ。
YouTube のプレイヤーは別の配信元の `iframe` で、WebGL へ描けないためである。
`scene` は詳細パネルに「再生」と「停止」の行を出し、`page` はページの隅に `iframe` を置いて鳴らす。
どの動画の再生を頼んであるかと、その進み具合は、ほかの選択の状態と同じく usecase が持つ。
進み具合はプレイヤーが `postMessage` で知らせてくるので、`page` が受けて usecase へ伝える。

## VR への出入り

VR への出入りは `xr/usecase` が持つ状態で決まり、状態は `unsupported`、`idle`、`starting`、`active` の 4 つである。

```
unsupported ──対応を確かめた──▶ idle ──入る──▶ starting ──始まった──▶ active
                                 ▲                 │                     │
                                 └────失敗した─────┘                     │
                                 └──────────────終わった─────────────────┘
```

端末の機能は、特定の端末に固有のものを使わない。
セッションは `immersive-vr` で要求し、必須の機能は付けず、`local-floor` だけを任意の機能として付ける。
`local-floor` が使えない端末では `local` へ落とし、原点が頭の位置に来るぶんだけ空間の中身を下げる。

セッションの終了は、利用者がページのボタンで出た場合、空間の中の「VR を終了」を選んだ場合、端末の側で終了した場合を同じ処理で受ける。
どれも Three.js の `sessionend` で受け、状態を `idle` へ戻して視点を通常表示の位置へ直す。

パネルの高さは、VR に入った時点の頭の高さから決める。
`xr/usecase` が、端末が最初に姿勢を出したフレームで頭の高さを 1 回だけ伝え、`scene` がパネルと配線を置き直す。

## 取得元、中立の形、表示先

README が取得元、3D 空間と HTML が表示先にあたり、あいだに中立の形を置く。

```
README（GitHub）──▶ readme ──▶ Profile ──▶ portfolio ──▶ Panel ──▶ scene（3D 空間）
                                                              └──▶ page（HTML）
```

`Profile` は、README から読み取った内容を、取得元の書式に依存しない形で持つ。
`Panel` は、1 枚のパネルに出す内容を、表示先に依存しない形で持つ。

中立の形を挟むのは、取得元と表示先を別々に差し替えられるようにするためである。
README の書式が変わっても直すのは `readme` だけで済み、表示先を足しても `readme` には手を入れない。

## 依存の向き

依存の向きは次のとおり固定する。

- `portfolio` は他のどのコンテキストにも依存しない。Three.js にも DOM にも依存しない。
- 取得元の実装（`readme`、`snapshot`）は `ProfileRepository` を実装し、`Profile` を返す。
- 表示先の実装（`scene`、`page`）は `PanelView` を実装し、`Panel` を自分の形（メッシュ、HTML）へ変換する。
- `portfolio/usecase` が知っているのは、`ProfileRepository` と `PanelView` の集合だけである。
- `xr` は `scene` に依存してよいが、`page` には依存しない。
- `runtime` は usecase を呼ぶだけで、処理の判断を持たない。
- 依存の組み立ては composition root（`src/main.ts`、`build/main.ts`）だけが行う。
- `readme` と `build` は、ブラウザ向けのバンドルに含めない。

この規則の目的は、テストの境界を確保することにある。
`ProfileRepository` と `PanelView` をテスト用の実装に差し替えれば、パネルの組み立ても選択の遷移も、WebGL にもネットワークにも触れずに確かめられる。

## コンテキストの中の分け方

1 つのコンテキストの中は、次の 3 つに分ける。

| ファイル | 置くもの |
| --- | --- |
| `models.ts` | 型と、その型だけで閉じる検証 |
| `repository.ts` | 外部との境界（HTTP、DOM、WebGL、WebXR）。抽象と実装 |
| `usecase.ts` | 処理。repository の抽象にだけ依存する |

外部に触れない計算（弧状の配置、Markdown の解析）は、名前の付いた別のファイルに切り出してよい。
切り出したものは引数と戻り値だけで閉じさせ、単体テストの対象にする。

## 中立の形を 2 層に分ける理由

`Panel` は、どの表示先でも意味を持つ**コア**（種類、題、面に出す行、詳細に出す項目、リンク、運用状態）と、表示先によっては使わない**表示ヒント**（並びの中での位置、強調の度合い）に分ける。
運用状態は、面の行と詳細の見出しのそれぞれに持たせてある。作品ごとに違い、1 枚のパネルに複数の作品が入るためである。

各表示先はコアを必ず反映し、表示ヒントは自分が扱えるものだけを使う。
HTML の一覧は位置のヒントを使わず、並び順だけを使う。
3D 空間は位置のヒントから角度を決める。

## テーマ

背景、床、パネルの枠、色、書体、選択時の演出は `scene/theme.ts` にまとめる。
テーマを差し替えても、配置、文字の割り付け、入力のコードは変わらない。
最初のテーマは回路基板である（仕様書 2.5）。
HTML の側の色は `src/style.css` の先頭にあり、テーマと同じ値を手で揃えている。

## 表示先を足す

1. `src/` に新しいコンテキストのディレクトリを作る。
2. `PanelView` を実装した repository を書く。`Panel` のコアを必ず反映し、表示ヒントは扱えるものだけ使う。
3. `src/main.ts` で、`PortfolioUsecase` に渡す表示先の並びへ足す。

`portfolio` と既存のコンテキストには手を入れない。
