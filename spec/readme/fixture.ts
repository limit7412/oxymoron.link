// テストに使う README。構造だけを実物に合わせた、架空の内容である（仕様書 8.1）。

export const PROFILE_README = `## sample-user
![](https://example.com/badge.svg)
[![Articles](https://example.com/articles.svg)](https://example.com/articles)

<!-- [コメントの中のリンク](https://example.com/hidden) -->

### repository
<details>
　　<summary>list</summary>

  - Bots
    <details>
      <summary>list</summary>

    - [alpha_bot](https://example.com/alpha_bot)
      - 通知をまとめる bot
      - Lambda + Crystal
    - [（更新/運用停止）beta_bot](https://example.com/beta_bot)
      - 天気を知らせる bot
      - app: Go
      - backend: Lambda + [SomeLib](https://example.com/somelib)

    </details>

  - Other
    <details>
      <summary>list</summary>

    - sample-XXX
      - サンプルの実装群

    </details>

</details>

### other
  - developer's blog
    - first-blog

      <details>
        <summary>list</summary>

        - [記事 1](https://blog.example.com/1)
        - [記事 2](https://blog.example.com/2)

      </details>

    - second-blog
      - [Publication](https://example.com/publication)
        - [my page](https://example.com/me)

### account
  - [twitter](https://twitter.example.com/sample)
  - [qiita](https://qiita.example.com/sample)
  - [docswell](https://docswell.example.com/sample)
`;

export const CV_README = `# 職務経歴書
公開用の職務経歴書

## 基本情報

|key|value|
|-|-|
|name|見本 太郎/sample|
|birthdate|1900/01|
|Location|架空県 見本市|
|github|[sample](http://github.example.com/sample)|
|twitter|[@sample](http://twitter.example.com/old)|
|phone|000-0000-0000|

## スキル/技術スタック

### 言語
  - Go
    - web バックエンド
      - echo
  - TypeScript
    - [ビューアーの開発](https://blog.example.com/viewer)（Edge）

### インフラ
  - AWS

## 職務経歴

### 2022/09 - : 株式会社サンプル

#### 2023/10 - : アプリ開発
  - サーバーサイド
    - Go

#### 2022/09 - 2023/09 : イベント用バックエンド
  - https://blog.example.com/event

### 2017/04 - 2019/04 : 見本株式会社

#### 2017/05 - 2017/06 : 研修
  - slack bot
`;
