# 設計

このドキュメントは、コードを触る人が最初に読むものである。
何をどこに置くか、どの向きに依存してよいかを述べる。

**ここに書いてあるのは、これから実装する構成を含む。**
いまあるのは、立方体が 1 つある仮の空間と、VR への出入り、コントローラーの光線での選択までである（「いま実装してあるもの」の節）。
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
    models.ts                  Profile と、その部品（作品、分類、経歴、スキル、アカウント、記事）。Panel
    repository.ts              ProfileRepository（取得元の抽象）、PanelView（表示先の抽象）
    usecase.ts                 Profile から Panel の並びを組み立てる。選択と「あとで開く」の状態を持つ
  readme/                    取得元の実装：GitHub の README（ビルドのときだけ動く）
    models.ts                  見出しの木、取得元の設定
    repository.ts              README を取得する
    parser.ts                  Markdown を見出しの木へ直す
    usecase.ts                 見出しの木から Profile を組み立て、検証する
  snapshot/                  取得元の実装：ビルド済みのデータ（ブラウザで動く）
    repository.ts              生成済みの JSON を読む ProfileRepository 実装
  scene/                     表示先の実装：Three.js の空間
    models.ts                  配置の寸法、テーマの型、光線で選べるものの抽象（RayTarget）
    cube.ts                    立方体が 1 つある仮の空間。パネルの並びができたら消す
    layout.ts                  弧状の配置の計算
    panel_texture.ts           パネルの面をキャンバスに描く
    theme.ts                   テーマの定義
    repository.ts              PanelView 実装（メッシュの生成と更新）
  xr/                        WebXR
    models.ts                  入力の種類、セッションの状態
    repository.ts              セッションの開始と終了、コントローラー入力の抽象と実装
    usecase.ts                 対応の判定、光線の当たり判定から選択まで
  page/                      表示先の実装：HTML
    repository.ts              PanelView 実装（一覧、詳細のダイアログ、重ねて出す自己紹介）
    xr_entry.ts                VR への出入りのボタンと、入れなかったときの文言
  runtime/                   実行環境
    renderer.ts                レンダラーと描画ループ
    pointer.ts                 マウス、タッチ、キーボードの入力
    capability.ts              WebGL2 と WebXR が使えるか、動きを減らす設定が有効かの判定
  error/
    usecase.ts                 例外を受けて一覧表示へ落とす
build/
  main.ts                    ビルド側の composition root
  html.ts                    一覧表示の HTML とメタ情報の生成
spec/                        src と同じ並びで置くテスト（<名前>_spec.ts）
e2e/                         ブラウザで動かす表示テスト
```

## いま実装してあるもの

上の構成のうち、いまあるのは次のファイルである。

| ファイル | いまの中身 |
| --- | --- |
| `src/main.ts` | 下のものを組み立てる |
| `src/xr/` | `models.ts`、`repository.ts`、`usecase.ts` の 3 つとも |
| `src/scene/models.ts` | `RayTarget` だけ |
| `src/scene/cube.ts` | 仮の空間 |
| `src/page/xr_entry.ts` | VR への出入りのボタン |
| `src/runtime/` | `renderer.ts` と `capability.ts` |
| `src/error/usecase.ts` | 起動の途中の例外で 3D の表示を畳む |
| `spec/xr/`、`spec/scene/` | 上の usecase と仮の空間のテスト |

`portfolio` がまだ無いので、`xr/usecase` は選択を `scene` の `RayTarget` へ直接伝えている。
`portfolio/usecase` ができたら、選択の状態はそちらへ移す。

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

セッションの終了は、利用者がページのボタンで出た場合と、端末の側で終了した場合を同じ処理で受ける。
どちらも Three.js の `sessionend` で受け、状態を `idle` へ戻して視点を通常表示の位置へ直す。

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

各表示先はコアを必ず反映し、表示ヒントは自分が扱えるものだけを使う。
HTML の一覧は位置のヒントを使わず、並び順だけを使う。
3D 空間は位置のヒントから角度を決める。

## テーマ

背景、床、パネルの枠、色、選択時の演出は `scene/theme.ts` にまとめる。
テーマを差し替えても、配置、文字、入力のコードは変わらない。
最初のテーマは回路基板である（仕様書 2.5）。

## 表示先を足す

1. `src/` に新しいコンテキストのディレクトリを作る。
2. `PanelView` を実装した repository を書く。`Panel` のコアを必ず反映し、表示ヒントは扱えるものだけ使う。
3. `src/main.ts` で組み立てる。

`portfolio` と既存のコンテキストには手を入れない。
