#!/usr/bin/env bash
# README が、配信中のページを作ったときの版から変わったかを調べる。
#
#   SITE_URL=https://example.com readme-changed.sh <owner/repo>...
#
# 配信中の build-info.json（仕様書 3.6）と、GitHub にあるいまの README を比べる。
# build-info.json は次の形で、値は README の blob の SHA である。
#
#   { "readmes": { "<owner/repo>": "<sha>" } }
#
# 結果は GITHUB_OUTPUT に changed=true か changed=false で書く。
#
# build-info.json が取れない、形が違う、といった場合は失敗で終わる。
# 「分からないから出し直す」にすると、配信が壊れているあいだ毎時デプロイが走る。
set -euo pipefail

: "${SITE_URL:?SITE_URL が無い}"

if [ "$#" -eq 0 ]; then
  echo "使い方: readme-changed.sh <owner/repo>..." >&2
  exit 1
fi

BUILD_INFO=$(curl -fsSL --max-time 30 "$SITE_URL/build-info.json")

CHANGED=false
for REPO in "$@"; do
  CURRENT=$(gh api "repos/$REPO/readme" --jq .sha)
  DEPLOYED=$(jq -er --arg repo "$REPO" '.readmes[$repo]' <<<"$BUILD_INFO")
  if [ "$CURRENT" = "$DEPLOYED" ]; then
    echo "$REPO: 変わっていない（$CURRENT）"
  else
    echo "$REPO: 変わった（配信中 $DEPLOYED、いま $CURRENT）"
    CHANGED=true
  fi
done

echo "changed=$CHANGED" >> "${GITHUB_OUTPUT:-/dev/stdout}"
