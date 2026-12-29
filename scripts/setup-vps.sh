#!/usr/bin/env bash
set -euo pipefail

# Safe multi-project installer/updater for Bud Backend on a shared Ubuntu VPS.
# Coexists cleanly with existing projects (e.g. foodbeer) and host Caddy on 80/443:
#   - Isolated Docker Compose stack (`bud-postgres` + `bud-backend` on 127.0.0.1:3100)
#   - Appends an isolated `# BEGIN BUD API` block into /etc/caddy/Caddyfile,
#     validates with `caddy validate` before reloading (auto-rollback on error)
#   - Never modifies other containers, ports, databases, or Caddy site blocks.
#
# Usage (auto HTTPS at bud.<ip-dashed>.sslip.io):
#   curl -fsSL https://raw.githubusercontent.com/T1enNew/bud/main/scripts/setup-vps.sh | bash
#
# Usage with your own domain:
#   curl -fsSL https://raw.githubusercontent.com/T1enNew/bud/main/scripts/setup-vps.sh | API_DOMAIN=api.yourdomain.vn bash

REPO_URL="${REPO_URL:-https://github.com/T1enNew/bud.git}"
APP_DIR="${APP_DIR:-/opt/bud}"
WEB_ORIGIN="${WEB_ORIGIN:-https://bud-phi.vercel.app}"
BACKEND_PORT="${BACKEND_PORT:-3100}"
CADDYFILE="/etc/caddy/Caddyfile"

if [ "$(id -u)" -ne 0 ]; then
  echo "Vui lòng chạy bằng quyền root (sudo bash)."
  exit 1
fi

echo "==> [1/6] Kiểm tra công cụ (git, curl, openssl, docker, caddy)..."
if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1 || ! command -v openssl >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git openssl
fi

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
else
  echo "    Docker sẵn sàng: $(docker --version)"
fi

if ! command -v caddy >/dev/null 2>&1; then
  echo "    Chưa thấy Caddy trên host — cài đặt Caddy chính thức..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy
  systemctl enable --now caddy
else
  echo "    Caddy sẵn sàng: $(caddy version | head -n1)"
fi

if ! swapon --show | grep -q .; then
  echo "==> [2/6] Tạo 2GB swap giúp build Docker mượt, không ảnh hưởng project khác..."
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  echo "==> [2/6] Swap đã có sẵn, giữ nguyên."
fi

echo "==> [3/6] Tải / cập nhật mã nguồn Bud tại ${APP_DIR}..."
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
  echo "==> [4/6] Khởi tạo file ${APP_DIR}/.env bảo mật lần đầu..."
  PUBLIC_IP="$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  DEFAULT_DOMAIN="bud.$(echo "${PUBLIC_IP}" | tr '.' '-').sslip.io"
  API_DOMAIN="${API_DOMAIN:-${DEFAULT_DOMAIN}}"

  PG_PASS="$(openssl rand -hex 24)"
  COOKIE_SEC="$(openssl rand -hex 32)"
  REDEEM_SEC="$(openssl rand -hex 32)"
  GENERATED_ADMIN_PASS="BudAdmin$(openssl rand -hex 5)"
  GENERATED_EMP_PASS="BudStaff$(openssl rand -hex 5)"

  cat > "${APP_DIR}/.env" <<EOF
# ── Bud VPS Production Environment (chmod 600) ─────────────────────────
API_DOMAIN=${API_DOMAIN}
BACKEND_PORT=${BACKEND_PORT}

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

# Payments (SePay — điền SEPAY_API_KEY & SEPAY_API_TOKEN rồi restart bud-backend)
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
  echo "==> [4/6] Giữ nguyên file ${APP_DIR}/.env hiện có."
  API_DOMAIN="$(grep -E '^API_DOMAIN=' "${APP_DIR}/.env" | head -n1 | cut -d= -f2- | tr -d '\r')"
  SAVED_PORT="$(grep -E '^BACKEND_PORT=' "${APP_DIR}/.env" | head -n1 | cut -d= -f2- | tr -d '\r' || true)"
  if [ -n "${SAVED_PORT}" ]; then
    BACKEND_PORT="${SAVED_PORT}"
  fi
fi

echo "==> [5/6] Build và khởi chạy bud-postgres + bud-backend (127.0.0.1:${BACKEND_PORT})..."
docker compose -f docker-compose.vps.yml up -d --build --remove-orphans

echo "==> [6/6] Thêm site block ${API_DOMAIN} vào ${CADDYFILE} (không đụng site cũ)..."
touch "${CADDYFILE}"
BACKUP="${CADDYFILE}.bak.$(date +%Y%m%d%H%M%S)"
cp "${CADDYFILE}" "${BACKUP}"

# Strip any previous Bud block cleanly while preserving everything else byte-for-byte
TMP_CADDY="$(mktemp)"
awk '
  /^# BEGIN BUD API$/ { skip=1; next }
  /^# END BUD API$/   { skip=0; next }
  !skip { print }
' "${CADDYFILE}" > "${TMP_CADDY}"

cat >> "${TMP_CADDY}" <<EOF

# BEGIN BUD API
${API_DOMAIN} {
	encode zstd gzip

	header {
		X-Content-Type-Options nosniff
		X-Frame-Options SAMEORIGIN
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}

	request_body {
		max_size 520MB
	}

	handle /api/* {
		reverse_proxy 127.0.0.1:${BACKEND_PORT} {
			transport http {
				read_timeout 120s
			}
		}
	}

	handle /uploads/* {
		reverse_proxy 127.0.0.1:${BACKEND_PORT}
	}

	handle {
		respond "Not Found" 404
	}
}
# END BUD API
EOF

if caddy validate --config "${TMP_CADDY}" --adapter caddyfile >/dev/null 2>&1; then
  mv "${TMP_CADDY}" "${CADDYFILE}"
  chmod 644 "${CADDYFILE}"
  systemctl reload caddy
  echo "    Caddy đã reload an toàn cho ${API_DOMAIN} (backup cũ ở ${BACKUP})."
else
  echo "!! Lỗi kiểm tra cấu hình Caddy — đã giữ nguyên file cũ, không ảnh hưởng project F&B."
  caddy validate --config "${TMP_CADDY}" --adapter caddyfile || true
  rm -f "${TMP_CADDY}"
  exit 1
fi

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
echo "  Local port:  127.0.0.1:${BACKEND_PORT} (khong dung project F&B)"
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
