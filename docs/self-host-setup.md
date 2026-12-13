# Hướng dẫn tự chạy & triển khai Sprouty dưới quyền sở hữu của bạn

Tài liệu này tóm tắt toàn bộ cách chạy local và triển khai độc lập (không còn phụ thuộc vào server, domain hay tài khoản của repo cũ).

---

## 1. Chạy trên máy local (Development / Demo)

### Cách A — Chạy toàn bộ bằng Docker (khuyến nghị, chỉ cần Docker Desktop)

File [`docker-compose.local.yml`](../docker-compose.local.yml) không yêu cầu SSL certificate và chạy trực tiếp trên HTTP:

```bash
# Đảm bảo đã có file .env ở thư mục gốc (đã được tạo sẵn hoặc copy từ .env.example)
docker compose -f docker-compose.local.yml up -d --build
```

Sau khi container khỏe mạnh:
- **Web (Frontend + API qua Nginx)**: `http://localhost:8080`
- **Backend API trực tiếp**: `http://localhost:3000/api/v1/health`
- **PostgreSQL**: `localhost:5432` (`user: sprouty`, `db: sprouty`)

### Cách B — Chạy Postgres bằng Docker + code nóng BE/FE bằng Node

```bash
# 1. Bật riêng PostgreSQL
docker compose -f docker-compose.local.yml up -d postgres

# 2. Chạy migration + seed + Backend (terminal 1)
cd backend
npm run db:migrate
npm run db:seed
npm run dev

# 3. Chạy Frontend Vite dev server (terminal 2)
cd frontend
npm run dev
```

Mở trình duyệt tại `http://localhost:5173` (Vite tự proxy `/api` và `/uploads` sang `http://localhost:3000`).

### Thanh toán thử nghiệm (chưa cần SePay)
Khi `.env` có `ALLOW_FAKE_PAYMENTS=true` (ở local `NODE_ENV=development`), trang thanh toán sẽ tự hiện khung **Chế độ thử nghiệm** với nút **"Thanh toán thử & lấy mã ngay"** để bạn test trọn vẹn luồng đặt hàng → nhận mã kích hoạt → trồng cây 3D → VIP → thưởng workshop mà không cần chuyển khoản thật.

---

## 2. Triển khai lên mạng miễn phí / ít vận hành (Vercel + Render)

### Bước 1: Deploy Backend + PostgreSQL lên Render
1. Vào [Render](https://render.com) → **New → Blueprint** → chọn repo GitHub của bạn (`T1enNew/bud`).
2. Render tự đọc [`render.yaml`](../render.yaml) và tạo:
   - Database PostgreSQL `sprouty-db`
   - Web Service Docker `sprouty-api` (tự chạy `prisma migrate deploy && node prisma/seed.js && node src/server.js`)
3. Sau khi deploy xong, kiểm tra `https://<tên-service-của-bạn>.onrender.com/api/v1/health` trả về `{"status":"ok",...}`.
4. Vào Render → **Environment** của `sprouty-api` để xem mật khẩu admin/employee tự sinh (hoặc đổi lại `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` theo ý bạn).

> **Lưu ý về file upload trên Render Free**: ổ đĩa local trên Render Free sẽ reset khi redeploy. Để lưu ảnh album / video bền vững, bạn tạo bucket miễn phí trên **Cloudflare R2** rồi điền nhóm biến `ASSET_STORAGE_PROVIDER=s3` và `S3_*` trên Render.

### Bước 2: Trỏ URL Backend vào Frontend & Deploy lên Vercel
1. Chạy script cấu hình tự động:
   ```bash
   node scripts/configure-deploy.mjs \
     --api https://<tên-service-của-bạn>.onrender.com \
     --web https://<tên-app-của-bạn>.vercel.app
   ```
2. Commit và push lên `main`:
   ```bash
   git add vercel.json frontend/vercel.json frontend/public/sitemap.xml frontend/public/robots.txt
   git commit -m "chore: point deploy config to own backend and frontend URLs"
   git push origin main
   ```
3. Vào [Vercel](https://vercel.com) → **Add New Project** → Import repo `T1enNew/bud` (giữ Root Directory là gốc repo, Vercel tự đọc `vercel.json`).
4. Quay lại Render → cập nhật `ALLOWED_ORIGIN` thành đúng domain Vercel của bạn (vd. `https://my-sprouty.vercel.app`).

---

## 3. Triển khai trên VPS riêng (tùy chọn về sau)

Nếu sau này bạn thuê VPS riêng và mua domain riêng:
- Trỏ DNS domain + lấy SSL Let's Encrypt theo [`docs/deploy-production.md`](deploy-production.md).
- Để bật lại CI/CD tự động deploy Backend bằng GitHub Actions ([`.github/workflows/deploy-backend.yml`](../.github/workflows/deploy-backend.yml)):
  - Thêm 4 **Repository Secrets**: `VPS_HOST`, `VPS_USER`, `VPS_KNOWN_HOSTS`, `VPS_SSH_KEY`
  - Thêm 2 **Repository Variables**: `ENABLE_VPS_DEPLOY=true` và `API_HEALTH_URL=https://api.<domain-của-bạn>/api/v1/health`

---

## 4. Gắn AI Chatbot & Thanh toán thật SePay (bất cứ lúc nào)

- **AI Chatbot (miễn phí)**:
  - **Gemini**: đặt `AI_PROVIDER=gemini` và `GEMINI_API_KEY=...` (lấy tại Google AI Studio).
  - **Groq**: đặt `AI_PROVIDER=openai`, `AI_ENDPOINT=https://api.groq.com/openai/v1/chat/completions`, `AI_API_KEY=gsk_...`, `AI_MODEL=llama-3.3-70b-versatile`.
- **SePay thật**:
  - Điền `SEPAY_API_KEY`, `SEPAY_API_TOKEN`, `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_NAME`.
  - Trỏ webhook trên dashboard SePay về `https://<api-của-bạn>/api/v1/webhooks/sepay`.
  - Chế độ thanh toán mô phỏng sẽ **tự động tắt** trên production ngay khi có `SEPAY_API_KEY` (hoặc đặt `ALLOW_FAKE_PAYMENTS=false`).
