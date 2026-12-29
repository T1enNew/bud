#!/usr/bin/env bash
set -euo pipefail

# One-command Bud Backend + PostgreSQL + Caddy HTTPS installer/updater for Ubuntu VPS.
# Usage (default sslip.io HTTPS domain auto-detected from VPS IP):
#   curl -fsSL https://raw.githubusercontent.com/T1enNew/bud/main/scripts/setup-vps.sh | bash
#
# Usage with your own domain (point A record to this VPS first):
#   curl -fsSL https://raw.githubusercontent.com/T1enNew/bud/main/scripts/setup-vps.sh | API_DOMAIN=api.yourdomain.vn bash

REPO_URL="${REPO_URL:-https://github.com/T1enNew/bud.git}"
APP_DIR="${APP_DIR:-/opt/bud}"
WEB_ORIGIN="${WEB_ORIGIN:-https://bud-phi.vercel.app}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Vui lòng chạy bằng quyền root (sudo bash)."
  exit 1
fi

echo "==> [1/6] Cài đặt công cụ cơ bản (git, curl, openssl, ufw)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git openssl ufw

echo "==> [2/6] Kiểm tra và cài đặt Docker Engine..."
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
else
  echo "    Docker đã cài sẵn: $(docker --version)"
fi

echo "==> [3/6] Cấu hình tường lửa UFW (chỉ mở SSH 22, HTTP 80, HTTPS 443)..."
ufw allow 22/tcp >/dev/null 2>&1 || true
ufw allow 80/tcp >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
ufw allow 443/udp >/dev/null 2>&1 || true
if ! ufw status | grep -q "Status: active"; then
  ufw --force enable >/dev/null 2>&1 || true
fi

if ! swapon --show | grep -q .; then
  echo "==> Tạo 2GB swap giúp build Docker mượt mà..."
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> [4/6] Tải / cập nhật mã nguồn Bud tại ${APP_DIR}..."
if [ -d "${APP_DIR}/.git" ]; then
  git -C "${APP_DIR}" fetch origin main
  git -C "${APP_DIR}" reset --hard origin/main
else
  rm -rf "${APP_DIR}"
  git clone --depth 1 -b main "${REPO_URL}" "${APP_DIR}"
fi

cd "${APP_DIR}"

ENV_CREATED=0
GENERATED_ADMIN_PASS=""
GENERATED_EMP_PASS=""

if [ ! -f "${APP_DIR}/.env" ]; then
  echo "==> [5/6] Khởi tạo file .env bảo mật lần đầu..."
  PUBLIC_IP="$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  DEFAULT_DOMAIN="$(echo "${PUBLIC_IP}" | tr '.' '-').sslip.io"
  API_DOMAIN="${API_DOMAIN:-${DEFAULT_DOMAIN}}"

  PG_PASS="$(openssl rand -hex 24)"
  COOKIE_SEC="$(openssl rand -hex 32)"
  REDEEM_SEC="$(openssl rand -hex 32)"
  GENERATED_ADMIN_PASS="BudAdmin$(openssl rand -hex 5)"
  GENERATED_EMP_PASS="BudStaff$(openssl rand -hex 5)"

  cat > "${APP_DIR}/.env" <<EOF
# ── Bud VPS Production Environment (chmod 600) ─────────────────────────
API_DOMAIN=${API_DOMAIN}

# Postgres (hex only -> URLENC identical)
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_PASSWORD_URLENC=${PG_PASS}

# Server & Security
NODE_ENV=production
TRUST_PROXY=true
COOKIE_SECRET=${COOKIE_SEC}
REDEEM_CODE_SECRET=${REDEEM_SEC}
ALLOWED_ORIGIN=${WEB_ORIGIN}
LOGIN_MAX_FAILED_ATTEMPTS=10
LOGIN_LOCKOUT_MINUTES=15

# Initial Staff Accounts (1 Admin + 1 Employee)
SEED_DEMO_USERS=true
ADMIN_EMAIL=admin@bud.vn
ADMIN_INITIAL_PASSWORD=${GENERATED_ADMIN_PASS}
EMPLOYEE_EMAIL=employee@bud.vn
EMPLOYEE_INITIAL_PASSWORD=${GENERATED_EMP_PASS}

# Test Customer Accounts (vip@bud.vn & user@bud.vn — 0đ admin grant)
SEED_TEST_CUSTOMERS=true

# Uploads (stored persistently on NVMe Docker volume)
ASSET_STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=uploads
PUBLIC_ASSET_BASE_URL=/uploads
MAX_IMAGE_UPLOAD_MB=10
MAX_VIDEO_UPLOAD_MB=500
MAX_LEAF_VIDEO_UPLOAD_MB=50

# Virtual Plants & Shop
PLANT_TIME_SCALE=1
PLANT_TZ_OFFSET=7
WORKSHOP_REWARD_THRESHOLD=3
PHYSICAL_CATEGORIES=kit

# Payments (SePay — điền SEPAY_API_KEY & SEPAY_API_TOKEN rồi restart backend)
REQUIRE_SEPAY=false
ALLOW_FAKE_PAYMENTS=true
ALLOW_DEMO_PAYMENTS_IN_PROD=true
SEPAY_BANK_CODE=TPBank
SEPAY_ACCOUNT_NUMBER=10002869211
SEPAY_ACCOUNT_NAME=THAI TAN TIEN
SEPAY_API_KEY=
SEPAY_API_TOKEN=

# AI Chatbot (tuỳ chọn — điền AI_API_KEY nếu muốn bật Plant Buddy AI)
AI_PROVIDER=openai
AI_MODEL=qwen/qwen3.8-27b
AI_ENDPOINT=https://api.groq.com/openai/v1/chat/completions
AI_API_KEY=
AI_REQUIRES_ENTITLEMENT=false
AI_SUPPORTS_IMAGES=false
EOF

  chmod 600 "${APP_DIR}/.env"
  ENV_CREATED=1
else
  echo "==> [5/6] Giữ nguyên file ${APP_DIR}/.env hiện có."
  API_DOMAIN="$(grep -E '^API_DOMAIN=' "${APP_DIR}/.env" | head -n1 | cut -d= -f2- | tr -d '\r')"
fi

echo "==> [6/6] Build và khởi chạy PostgreSQL + Backend + Caddy HTTPS..."
docker compose -f docker-compose.vps.yml up -d --build --remove-orphans

echo "==> Đang chờ Backend và chứng chỉ HTTPS (${API_DOMAIN}) sẵn sàng..."
HEALTH_OK=0
for i in $(seq 1 30); do
  if curl -fsS --max-time 4 "https://${API_DOMAIN}/api/v1/health" >/dev/null 2>&1; then
    HEALTH_OK=1
    break
  fi
  sleep 2
done

echo ""
echo "================================================================"
if [ "${HEALTH_OK}" -eq 1 ]; then
  echo "  THANH CONG! Bud Backend da chay HTTPS on dinh!"
else
  echo "  Container da bat, Caddy dang cap chung chi SSL (doi them 15-30s)."
  echo "  Kiem tra lai bang lenh: curl -i https://${API_DOMAIN}/api/v1/health"
fi
echo "================================================================"
echo "  API URL:     https://${API_DOMAIN}"
echo "  Health:      https://${API_DOMAIN}/api/v1/health"
echo "  Thu muc:     ${APP_DIR}"
echo "  Tai khoan test khach hang:"
echo "    - VIP:     vip@bud.vn  / Bud@123456"
echo "    - Thuong:  user@bud.vn / Bud@123456"
if [ "${ENV_CREATED}" -eq 1 ]; then
  echo "  Tai khoan quan tri vua tao (LUU LAI NGAY):"
  echo "    - Admin:    admin@bud.vn    / ${GENERATED_ADMIN_PASS}"
  echo "    - Employee: employee@bud.vn / ${GENERATED_EMP_PASS}"
fi
echo ""
echo "  Dien key SePay / AI (neu can):"
echo "    nano ${APP_DIR}/.env"
echo "    cd ${APP_DIR} && docker compose -f docker-compose.vps.yml up -d"
echo "================================================================"
