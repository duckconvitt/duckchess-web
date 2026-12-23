import React, { useEffect, useRef } from 'react';
import { CheckCircle2, FileText, X } from 'lucide-react';
import { CONSENT_VERSION_VN } from '@/shared/constants';

export interface LegalTermsModalProps {
  open: boolean;
  initialDoc: 'terms' | 'privacy';
  onClose: () => void;
  onAcceptBoth?: () => void;
}

export const LegalTermsModal: React.FC<LegalTermsModalProps> = ({
  open,
  initialDoc,
  onClose,
  onAcceptBoth,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const privacySectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialDoc === 'privacy' && privacySectionRef.current) {
      privacySectionRef.current.scrollIntoView({ behavior: 'auto', block: 'start' });
    } else if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [open, initialDoc]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAcceptAndClose = () => {
    onClose();
    onAcceptBoth?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="duckchess-legal-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#D1D5DB] bg-white text-[#1F2937] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Word-style Document Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3.5 sm:px-7">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 shrink-0 text-[#4B5563]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="duckchess-legal-title" className="text-sm sm:text-base font-bold text-[#111827]">
                  Văn bản Điều khoản sử dụng & Chính sách bảo vệ dữ liệu cá nhân
                </h2>
                <span className="rounded border border-[#D1D5DB] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#374151]">
                  v{CONSENT_VERSION_VN}
                </span>
              </div>
              <p className="text-xs text-[#6B7280]">
                Học viện Cờ Vua DuckChess — Tuân thủ pháp luật Việt Nam hiện hành
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-[#6B7280] transition hover:bg-[#E5E7EB] hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Continuous Word-like White Paper Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto bg-white px-6 py-6 sm:px-10 sm:py-8 text-[13.5px] sm:text-sm leading-7 text-[#1F2937]"
        >
          <div className="mx-auto max-w-2xl space-y-5">
            {/* Document Title */}
            <div className="border-b border-[#E5E7EB] pb-4 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </p>
              <h3 className="mt-1 text-base sm:text-lg font-bold text-[#111827]">
                ĐIỀU KHOẢN SỬ DỤNG & CHÍNH SÁCH BẢO VỆ DỮ LIỆU CÁ NHÂN
              </h3>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Phiên bản áp dụng: {CONSENT_VERSION_VN} · Nền tảng DuckChess Web
              </p>
            </div>

            {/* Section I: Terms of Service */}
            <section className="space-y-3">
              <h4 className="text-sm sm:text-base font-bold uppercase text-[#111827]">
                PHẦN I. ĐIỀU KHOẢN SỬ DỤNG DỊCH VỤ DUCKCHESS
              </h4>

              <p>
                <strong>1. Giá trị pháp lý của thỏa thuận điện tử (Luật Giao dịch điện tử số 20/2023/QH15):</strong>{' '}
                Căn cứ Điều 34 và Điều 35 Luật Giao dịch điện tử số 20/2023/QH15, việc người dùng chủ
                động xác nhận đồng ý trước khi tạo tài khoản hoặc sử dụng dịch vụ DuckChess cấu
                thành thông điệp dữ liệu xác lập thỏa thuận sử dụng dịch vụ hợp pháp giữa người học
                và nền tảng.
              </p>

              <p>
                <strong>2. An toàn, văn minh mạng &amp; chống gian lận (Luật An ninh mạng số 24/2018/QH14):</strong>{' '}
                Theo Điều 8 và Điều 26 Luật An ninh mạng số 24/2018/QH14, người dùng cam kết giữ gìn
                môi trường học thuật văn minh; nghiêm cấm sử dụng ngôn từ vi phạm pháp luật ở tên hiển
                thị hoặc tiểu sử, nghiêm cấm tấn công kỹ thuật, can thiệp trái phép cơ sở dữ liệu
                hoặc dùng phần mềm/engine hỗ trợ gian lận nhằm làm sai lệch hệ thống định vị năng
                lực học tập.
              </p>

              <p>
                <strong>3. Quy định điểm ảo Elo/XP &amp; bảo vệ người dưới 16 tuổi (Nghị định 147/2024/NĐ-CP):</strong>
              </p>
              <p className="pl-4">
                — Tuân thủ Điều 57 Nghị định 147/2024/NĐ-CP: Điểm xếp hạng <strong>Elo</strong> và
                điểm kinh nghiệm <strong>XP</strong> trên DuckChess chỉ phục vụ mục đích đo lường,
                mở khóa bài học và xếp hạng học tập nội bộ; tuyệt đối không có giá trị tài sản và
                không quy đổi thành tiền mặt, thẻ thanh toán hay hiện vật dưới bất kỳ hình thức nào.
              </p>
              <p className="pl-4">
                — Học viên dưới 16 tuổi được khuyến nghị tham gia học tập dưới sự hướng dẫn của cha
                mẹ hoặc người giám hộ, với thời lượng rèn luyện hợp lý dưới 180 phút/ngày để bảo
                đảm sức khỏe thị lực và thể chất.
              </p>
            </section>

            <hr className="border-t border-[#D1D5DB]" />

            {/* Section II: Privacy Policy */}
            <section ref={privacySectionRef} className="space-y-3">
              <h4 className="text-sm sm:text-base font-bold uppercase text-[#111827]">
                PHẦN II. CHÍNH SÁCH BẢO VỆ DỮ LIỆU CÁ NHÂN
              </h4>

              <p>
                <strong>1. Cơ sở pháp lý &amp; nguyên tắc xử lý (Luật số 91/2025/QH15 &amp; Nghị định 13/2023/NĐ-CP):</strong>{' '}
                Chính sách phiên bản {CONSENT_VERSION_VN} được xây dựng theo Luật Bảo vệ dữ liệu cá
                nhân số 91/2025/QH15 và Điều 9, Điều 11, Điều 13 Nghị định 13/2023/NĐ-CP. Dữ liệu chỉ
                được xử lý sau khi có sự đồng ý tự nguyện, rõ ràng của chủ thể dữ liệu.
              </p>

              <p>
                <strong>2. Loại dữ liệu thu thập &amp; cơ chế bảo mật:</strong>
              </p>
              <p className="pl-4">
                — Định danh tài khoản: Tên đăng nhập (<code>Username</code>), Mã kết bạn{' '}
                <code>DC-XXXXXX</code>, tên hiển thị và tiểu sử tự chọn.
              </p>
              <p className="pl-4">
                — Bảo mật xác thực: Mật khẩu được băm một chiều bằng thuật toán{' '}
                <strong>PBKDF2-SHA256</strong> kèm chuỗi muối (salt) ngẫu nhiên; hệ thống không bao
                giờ lưu trữ mật khẩu dạng văn bản gốc.
              </p>
              <p className="pl-4">
                — Dữ liệu học tập: Điểm Elo, tiến độ bài học, biên bản PGN lịch sử ván cờ, danh
                sách kết bạn và dấu thời gian xác nhận đồng ý pháp lý.
              </p>

              <p>
                <strong>3. Mục đích xử lý duy nhất &amp; Quyền của chủ thể dữ liệu:</strong> Dữ liệu
                chỉ dùng để định danh tài khoản, đồng bộ lộ trình học cờ cá nhân hóa, kết bạn theo
                ID/Username và phân tích chuyên sâu ván đấu. DuckChess tuyệt đối không bán, trao đổi
                hoặc chia sẻ trái phép dữ liệu cá nhân cho bên thứ ba. Người dùng có đầy đủ quyền được
                biết, truy cập, chỉnh sửa, xóa dữ liệu và rút lại sự đồng ý bất kỳ lúc nào ngay tại
                mục Hồ sơ cá nhân.
              </p>
            </section>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3.5 sm:px-7">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D1D5DB] bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#374151] transition hover:bg-[#F3F4F6]"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleAcceptAndClose}
            className="inline-flex items-center gap-2 rounded-lg bg-[#5D9948] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-[#4F853C]"
          >
            <CheckCircle2 className="h-4 w-4" />
            Đã đọc &amp; Đồng ý văn bản
          </button>
        </div>
      </div>
    </div>
  );
};
