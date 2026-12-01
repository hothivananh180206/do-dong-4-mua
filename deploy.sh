#!/usr/bin/env bash
# Cách dùng: /opt/do-dong-4-mua/deploy.sh <tag-image>
set -euo pipefail

TAG=${1:?Thiếu tag image (mã commit)}
TEN_MIEN=dodong4mua.duckdns.org
cd /opt/do-dong-4-mua
DC="docker compose -f compose.prod.yml"

log() { echo "[$(date +%T)] $*"; }

dat_tag() {
  if grep -q '^APP_TAG=' .env; then
    sed -i "s/^APP_TAG=.*/APP_TAG=$1/" .env
  else
    echo "APP_TAG=$1" >> .env
  fi
}

trien_khai() {
  dat_tag "$1"
  $DC pull app || return 1
  $DC up -d db proxy || return 1
  $DC up -d app || return 1
}

kiem_tra() {
  # Kiểm tra /health qua Caddy HTTPS ngay trên máy chủ, tối đa ~60 giây
  for i in $(seq 1 12); do
    curl -fsS -m 5 --resolve "$TEN_MIEN:443:127.0.0.1" "https://$TEN_MIEN/health" > /dev/null && return 0
    sleep 5
  done
  return 1
}

log "Bắt đầu triển khai $TAG"
if trien_khai "$TAG" && kiem_tra; then
  echo "$TAG" > .last-good-tag
  log "OK: website đang chạy $TAG"
else
  CU=$(cat .last-good-tag 2>/dev/null || true)
  log "HỎNG: quay về bản tốt gần nhất: ${CU:-<chưa có>}"
  if [ -n "$CU" ]; then
    dat_tag "$CU"
    $DC up -d app
  fi
  exit 1
fi
