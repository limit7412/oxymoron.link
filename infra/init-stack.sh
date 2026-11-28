#!/usr/bin/env bash
# スタックを作り、設定を入れる。
#
#   printf 'PULUMI_CONFIG_PASSPHRASE: '
#   read -rs PULUMI_CONFIG_PASSPHRASE && echo
#   export PULUMI_CONFIG_PASSPHRASE
#   infra/init-stack.sh dev
#
# 出来上がった Pulumi.<スタック名>.yaml は commit する。commit はここでは行わない。
# 既にあるスタックに流し直してもよい。聞かれる値には、いまの値が既定として出る。
set -euo pipefail

cd "$(dirname "$0")"

STACK="${1:?使い方: init-stack.sh <スタック名>}"

# スタック名を修飾する組織。素の名前は、その環境の既定の組織のスタックとして
# 解決されるので、手元と CI で別のスタックを指しうる。
ORG="${PULUMI_ORG:-limit7412}"

if [ -z "${PULUMI_CONFIG_PASSPHRASE:-}" ]; then
  echo "PULUMI_CONFIG_PASSPHRASE が無い。生成したものを export してから流す（README.md）" >&2
  exit 1
fi

# 32 文字未満は受け付けない。設定ファイルは commit され、secret を入れた場合は
# その暗号文が公開される。人が覚えられる長さのパスフレーズは総当たりの射程に入る。
#
# 数えるのは文字であってバイトではない。${#var} の単位はロケールで変わるので、
# UTF-8 の継続バイトを落とした残りを数える。
LENGTH=$(printf '%s' "$PULUMI_CONFIG_PASSPHRASE" | LC_ALL=C tr -d '\200-\277' | wc -c)
if [ "$LENGTH" -lt 32 ]; then
  echo "パスフレーズが短い（${LENGTH} 文字）。openssl rand -base64 32 で作り直す" >&2
  exit 1
fi

# --secrets-provider passphrase を省かない。Pulumi Cloud での既定はサービス側の
# 鍵管理であり、省くと secret の鍵を預けることになる。
pulumi stack select --create --secrets-provider passphrase "$ORG/$STACK"

# いまの値を既定として見せ、Enter で通せばそのまま残す。
ask() {
  local key="$1" label="$2" current answer
  current=$(pulumi config get "$key" 2>/dev/null || true)
  printf '%s [%s]: ' "$label" "$current"
  read -r answer
  answer="${answer:-$current}"
  if [ -z "$answer" ]; then
    echo "$key が空のままである" >&2
    exit 1
  fi
  pulumi config set "$key" "$answer"
}

ask cloudflareAccountId "Cloudflare のアカウント ID"

# 開発中のページが検索に載らないようにする。prod だけ外す。
if [ "$STACK" = prod ]; then
  pulumi config set noindex false
else
  pulumi config set noindex true
fi

echo
echo "Pulumi.${STACK}.yaml を作った。内容を確かめて commit する。"
echo "カスタムドメイン（zoneId、customDomains）はここでは入れない。切り替えの手順は README.md にある。"
