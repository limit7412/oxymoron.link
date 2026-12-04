# AGENTS

## review

Always review in Japanese.

## document / comment

コメントやドキュメンテーションなど日本語の文章を書くときは下記を読む
  - .claude/skills/japanese-tech-writing
  - .claude/skills/cognitive-rhythm-writing

## github

- 機能実装時はデフォルトブランチへのPRを作成する
- ある程度の単位でcommit、pushしPRとissueが存在すれば更新する
- PRに付いた指摘が無いか都度確認してあれば必要な対応か検討して、必要なら修正する
  - 付いた指摘に対してはcommit idをつけて返答をしてresolveする
- PRのスコープ外の問題が発覚した場合は別途issueを作成する
- issueの解決を目的とした場合は修正中都度issueの本文を更新し必要に応じてコメントをつける

## spec

- 仕様書は issue #1 にある。実装の途中で決めたことや変えたことは、issue #1 の本文を更新して残す
- このリポジトリは public にする前提で書く。issue、PR、コミットメッセージ、文書に、アカウントIDやゾーンIDなどの識別子の実際の値と、資格情報を書かない。識別子の実際の値は、リポジトリのどこにも置かない

## deploy

- デプロイは Cloudflare の Workers Builds が行う。手順と設定は docs/deploy.md にある
- master以外のブランチをpushすると、そのブランチのPreviewが作られる。Previewへは（他タスクと競合しない限り）自由に出して構わない
- 変更はマージ前にPreviewで確かめる
- prod環境へはmasterへのマージで自動的にデプロイされる。それ以外で（Deploy Hook、ダッシュボードからの手動実行、手元からの wrangler deploy などで）prod環境へデプロイするのは指示があったときだけにする
- 本番のDNSレコードやルールを変える操作は、実行の前に必ず確認を取る
