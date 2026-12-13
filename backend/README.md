# ChessTutor Backend (Google Cloud Run + $100/tháng Google AI Ultra Credits)

Backend microservice siêu nhẹ (Node.js 24, 0 dependency ngoài) sẵn sàng deploy lên **Google Cloud Run** để tận dụng khoản **$100/tháng Google Cloud & GenAI Credits** từ gói **Google AI Ultra 20x**.

## 1. Nhận $100/tháng Credit từ gói Ultra x20
1. Truy cập **Google AI Studio** bằng tài khoản Google đang đăng ký gói **Google AI Ultra 20x**.
2. Chọn mục **Claim Google Developer Program / Monthly Credits** và liên kết với Google Cloud Billing Account của bạn.
3. Tạo API Key cho **Gemini API** (gắn với project đã liên kết credit) và đặt làm biến môi trường `GEMINI_API_KEY`.

## 2. Chạy thử trên máy cá nhân
```powershell
$env:GEMINI_API_KEY="your_key_here"
node backend/server.mjs
```

## 3. Deploy lên Google Cloud Run (Free Tier 2 triệu request/tháng + trừ vào $100 credit)
```powershell
cd backend
gcloud run deploy chesstutor-backend --source . --region asia-southeast1 --allow-unauthenticated --set-env-vars "GEMINI_API_KEY=your_key_here"
```
Sau khi có URL Cloud Run, dán vào biến `VITE_BACKEND_URL` trong `.env` của frontend.
