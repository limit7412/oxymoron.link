#!/usr/bin/env bash
# 手元から、ビルドして pulumi up までをひと通り流す。
#
#   printf 'CLOUDFLARE_API_TOKEN: '; read -rs cloudflare_token && echo
#   CLOUDFLARE_API_TOKEN="$cloudflare_token" infra/deploy.sh dev
#
# CLOUDFLARE_API_TOKEN は export せず、この呼び出しにだけ渡す。
# export すると、終わったあともシェルに残り、そこで動かすものすべてへ引き継がれる。
#
# 2 つ目以降の引数は、そのまま pulumi up へ渡る（--yes など）。
set -euo pipefail

cd "$(dirname "$0")"

STACK="${1:?使い方: deploy.sh <スタック名> [pulumi up の引数...]}"
shift

ORG="${PULUMI_ORG:-limit7412}"

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  echo "CLOUDFLARE_API_TOKEN が無い（README.md の「Cloudflare の API トークン」）" >&2
  exit 1
fi
if [ -z "${PULUMI_CONFIG_PASSPHRASE:-}" ]; then
  echo "PULUMI_CONFIG_PASSPHRASE が無い" >&2
  exit 1
fi

# トークンは受け取ったらすぐ環境から外し、pulumi up へ渡すときだけ戻す。
# 渡ってきたまま進むと、npm ci が動かす依存パッケージのインストールスクリプトからも
# このトークンが見える。
TOKEN="$CLOUDFLARE_API_TOKEN"
unset CLOUDFLARE_API_TOKEN

# 1. サイトをビルドする。出力は ../dist に出る
(cd .. && npm ci && npm run build)

# 2. infra の依存を入れる
npm ci

# 3. 反映する
CLOUDFLARE_API_TOKEN="$TOKEN" pulumi up --stack "$ORG/$STACK" "$@"
