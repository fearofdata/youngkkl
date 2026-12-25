#!/usr/bin/env bash
# fearofdata/youngkkl 저장소가 생긴 뒤 한 번에 배포하기
# 사용: bash tools/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="fearofdata/youngkkl"

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/${REPO}.git"
fi
git push -u origin main

# GitHub Pages 활성화 (main / 루트)
gh api -X POST "repos/${REPO}/pages" \
  --input - <<'JSON' || true
{"source":{"branch":"main","path":"/"}}
JSON

echo "Pages: https://fearofdata.github.io/youngkkl/"
gh api "repos/${REPO}/pages" --jq '{url:.html_url, status:.status, source:.source}' || true
