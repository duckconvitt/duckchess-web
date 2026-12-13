# DuckChess Web — Học Viện Cờ Vua Tương Tác & Phân Tích Chuyên Sâu AI

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Cloudflare_Workers-F38020)](https://duckchess.chesstutor.workers.dev)

**DuckChess Web** là nền tảng học cờ vua tiếng Việt trực quan, đấu Bot thích ứng và phân tích ván đấu chuyên sâu chạy trực tiếp trên trình duyệt với **Stockfish 19 NNUE WebAssembly** kết hợp **Cloudflare Workers + D1 (`SQLite`)**.

- **Trải nghiệm trực tuyến**: https://duckchess.chesstutor.workers.dev

---

## Tính năng nổi bật

- **Phân Tích Ván Đấu (Game Review chuẩn V2)**:
  - Chấm điểm toàn bộ ván đấu bằng **Stockfish 19 NNUE** (duyệt ngược Transposition Table `32MB` đồng nhất theo node budget) với 9 mức phân loại: `Thiên tài (!!)`, `Tuyệt vời (!)`, `Tốt nhất (★)`, `Sách khai cuộc`, `Tốt (✓)`, `Chưa tối ưu (?!)`, `Sai lầm (?)`, `Bỏ lỡ (✖)`, `Sai lầm nghiêm trọng (??)`.
  - **Mũi tên giải thích chiến thuật trực quan**: Tự động vẽ mũi tên chữ L vuông góc `90°` cho quân Mã, tia ghim/xiên (`Pin / Skewer`), đòn tấn công mở (`Discovered Attack`), mũi tên cảnh báo quân treo và gợi ý nước tối ưu; hỗ trợ kéo chuột phải tự vẽ mũi tên trên bàn cờ.
  - **Tra cứu lịch sử 3 luồng**: Tra lịch sử theo Username Chess.com / Lichess (tải nhẹ từng đợt 5 trận), dán link ván đấu lẻ (hỗ trợ giải mã TCN Chess.com) hoặc dán mã PGN trực tiếp.
  - **Gia sư Giọng đọc Tiếng Việt**: Đọc lời bình tự nhiên tốc độ cao, tự động chuyển câu tức thì khi bấm duyệt nước (`<` / `>`) kèm thanh thao tác `Giải thích · Tốt nhất · Tiếp theo`.
- **Học Vượt Ải (Adventure Map 63 Màn & 7 Boss)**:
  - Lộ trình tuần tự chống nhảy cóc từ nhập môn tới nâng cao, gợi ý Socratic 2 bước (bước 1 chỉ quân nên đi, bước 2 vẽ đường đi & giảng ý đồ).
  - **Định vị Elo Thích ứng (IRT 2PL / CAT)**: Tự động chọn câu hỏi theo năng lực thực tế khi lần đầu vào lộ trình học hoặc chọn học ngay từ đầu (`400 Elo`).
- **Đấu Bot Đa Cấp Độ**:
  - Hỗ trợ `Premove` (đặt nước trước), nhập thành kéo Vua chạm Xe, kho sách khai cuộc hơn 65 biến ECO và đồng bộ lịch sử ván đấu vào tài khoản.
- **Tài khoản, Kết bạn & Tuân thủ pháp lý**:
  - Đăng ký/đăng nhập bảo mật (`scrypt`), kết bạn qua `@username` hoặc Mã ID (`DC-xxxxxx`), tích hợp điều khoản sử dụng và bảo vệ dữ liệu cá nhân.

---

## Kiến trúc kỹ thuật

| Tầng | Công nghệ |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.7, Vite 6, Tailwind CSS 3 |
| **Chess & AI Engine** | Stockfish 19 Lite NNUE WASM (Web Worker), `chess.js`, SEE & Expected-Points V2 Classifier |
| **Edge / Cloud Backend** | Cloudflare Workers (`cloudflare/worker.mjs`), Cloudflare D1 (`SQLite`), Edge Vietnamese TTS |
| **Self-Hosted Node** | Standalone Node.js `>= 22.5` (`server.mjs` + `node:sqlite`) & `Dockerfile` |

---

## Cài đặt & Chạy cục bộ

```bash
# 1. Cài đặt dependencies
npm install

# 2. Chạy môi trường phát triển (http://localhost:5173)
npm run dev

# 3. Kiểm tra kiểu dữ liệu & chạy bộ kiểm thử tự động (Vitest)
npm test

# 4. Đóng gói Production
npm run build
```

### Triển khai lên Cloudflare Workers + D1

```bash
npx wrangler login
npm run cf:d1:migrate:remote
npm run cf:deploy
```

---

## Giấy phép & Bản quyền (GNU AGPL-3.0)

Copyright (C) 2026 **Duckconvit**.

Mã nguồn dự án này được cấp phép theo **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** — giấy phép Copyleft mức bảo vệ cao nhất dành cho phần mềm và dịch vụ Web:

- Mọi hành vi sao chép, chỉnh sửa, phân phối lại hoặc **triển khai vận hành dưới dạng dịch vụ qua mạng / Web (Network / SaaS Deployment)** **bắt buộc** phải giữ nguyên thông báo bản quyền tác giả gốc và **công khai toàn bộ mã nguồn hoàn chỉnh (bao gồm mọi chỉnh sửa)** dưới cùng giấy phép **GNU AGPL-3.0**.
- Không được phép đóng gói mã nguồn này (hoặc bản phái sinh) thành sản phẩm/dịch vụ web độc quyền đóng mã nguồn (closed-source).

Xem toàn văn pháp lý tại [LICENSE](./LICENSE) và danh mục thành phần bên thứ ba tại [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
