import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Scale, ShieldCheck, X } from 'lucide-react';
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
  const [activeDoc, setActiveDoc] = useState<'terms' | 'privacy'>(initialDoc);

  useEffect(() => {
    if (open) {
      setActiveDoc(initialDoc);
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
    onAcceptBoth?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="duckchess-legal-title"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#3B3936] bg-[#262421] text-[#EBEBEB] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3B3936] bg-[#21201D] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#81B64C]/15 text-[#81B64C] border border-[#81B64C]/30">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="duckchess-legal-title" className="text-base font-extrabold text-white">
                  Pháp lý & Bảo vệ dữ liệu DuckChess
                </h2>
                <span className="rounded bg-[#302E2B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F5C563] border border-[#3B3936]">
                  v{CONSENT_VERSION_VN}
                </span>
              </div>
              <p className="text-xs text-[#A7A6A2]">
                Tuân thủ pháp luật Việt Nam hiện hành về giao dịch điện tử & dữ liệu cá nhân
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-[#A7A6A2] transition hover:bg-[#302E2B] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2 Tabs */}
        <div className="grid grid-cols-2 border-b border-[#3B3936] bg-[#21201D]/60 px-4 pt-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveDoc('terms')}
            className={`flex items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-xs sm:text-sm font-bold transition ${
              activeDoc === 'terms'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-[#A7A6A2] hover:text-[#EBEBEB]'
            }`}
          >
            <FileText className="h-4 w-4 text-[#81B64C]" />
            <span>Điều khoản sử dụng dịch vụ DuckChess</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('privacy')}
            className={`flex items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-xs sm:text-sm font-bold transition ${
              activeDoc === 'privacy'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-[#A7A6A2] hover:text-[#EBEBEB]'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-[#F5C563]" />
            <span>Chính sách bảo vệ dữ liệu cá nhân</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs sm:text-[13px] leading-relaxed text-[#D4D3CF]">
          {activeDoc === 'terms' ? (
            <>
              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">
                  1. Giá trị pháp lý của thỏa thuận điện tử (Luật Giao dịch điện tử số 20/2023/QH15)
                </h3>
                <p className="mt-1.5">
                  Căn cứ <strong>Điều 34 và Điều 35 Luật Giao dịch điện tử số 20/2023/QH15</strong>,
                  việc người dùng chủ động đánh dấu xác nhận đồng ý trước khi đăng ký hoặc sử dụng
                  tài khoản DuckChess cấu thành thông điệp dữ liệu xác lập thỏa thuận sử dụng dịch vụ
                  hợp pháp, có giá trị ràng buộc quyền và nghĩa vụ giữa người học và nền tảng.
                </p>
              </div>

              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">
                  2. An toàn, văn minh mạng & chống gian lận (Luật An ninh mạng số 24/2018/QH14)
                </h3>
                <p className="mt-1.5">
                  Theo <strong>Điều 8 và Điều 26 Luật An ninh mạng số 24/2018/QH14</strong>, người
                  dùng cam kết giữ gìn môi trường học thuật văn minh; nghiêm cấm sử dụng ngôn từ
                  vi phạm pháp luật ở tên hiển thị/trạng thái, nghiêm cấm tấn công kỹ thuật, can
                  thiệp trái phép cơ sở dữ liệu hoặc dùng phần mềm/engine hỗ trợ gian lận nhằm làm
                  sai lệch hệ thống định vị năng lực học tập.
                </p>
              </div>

              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">
                  3. Quy định điểm ảo Elo/XP & bảo vệ người dưới 16 tuổi (Nghị định 147/2024/NĐ-CP)
                </h3>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-4">
                  <li>
                    Tuân thủ <strong>Điều 57 Nghị định 147/2024/NĐ-CP</strong>: Điểm xếp hạng{' '}
                    <strong>Elo</strong> và điểm kinh nghiệm <strong>XP</strong> trên DuckChess chỉ
                    phục vụ mục đích đo lường, mở khóa bài học và xếp hạng học tập nội bộ;{' '}
                    <strong className="text-[#F5C563]">
                      tuyệt đối không có giá trị tài sản và không quy đổi thành tiền mặt, thẻ thanh
                      toán hay hiện vật
                    </strong>{' '}
                    dưới bất kỳ hình thức nào.
                  </li>
                  <li>
                    <strong>Bảo vệ người học dưới 16 tuổi & sức khỏe:</strong> Học viên dưới 16 tuổi
                    được khuyến nghị tham gia học tập dưới sự hướng dẫn của cha mẹ hoặc người giám
                    hộ. DuckChess khuyến nghị thời lượng rèn luyện hợp lý{' '}
                    <strong>dưới 180 phút/ngày</strong> để bảo đảm sức khỏe thị lực và thể chất.
                  </li>
                </ul>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">
                  1. Cơ sở pháp lý & nguyên tắc xử lý (Luật số 91/2025/QH15 & Nghị định 13/2023/NĐ-CP)
                </h3>
                <p className="mt-1.5">
                  Chính sách phiên bản <strong>{CONSENT_VERSION_VN}</strong> được xây dựng theo{' '}
                  <strong>Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15</strong> và{' '}
                  <strong>Điều 9, Điều 11, Điều 13 Nghị định 13/2023/NĐ-CP</strong>. Dữ liệu chỉ
                  được xử lý sau khi có sự đồng ý tự nguyện, rõ ràng bằng hành động tích chọn riêng
                  biệt của chủ thể dữ liệu.
                </p>
              </div>

              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">2. Loại dữ liệu thu thập & cơ chế bảo mật</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    Định danh tài khoản: <code>Username</code>, Mã kết bạn <code>DC-XXXXXX</code>,
                    tên hiển thị và tiểu sử tự chọn.
                  </li>
                  <li>
                    Bảo mật xác thực: Mật khẩu được băm một chiều bằng thuật toán{' '}
                    <strong>scrypt</strong> kèm chuỗi muối (salt) ngẫu nhiên; hệ thống không bao giờ
                    lưu trữ mật khẩu dạng văn bản gốc.
                  </li>
                  <li>
                    Dữ liệu học tập: Điểm Elo, tiến độ bài học, biên bản PGN lịch sử ván cờ, danh
                    sách kết bạn và dấu thời gian xác nhận đồng ý pháp lý.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3.5">
                <h3 className="font-bold text-white">
                  3. Mục đích xử lý duy nhất & Quyền của chủ thể dữ liệu
                </h3>
                <p className="mt-1.5">
                  Dữ liệu chỉ dùng để định danh tài khoản, đồng bộ lộ trình học cờ cá nhân hóa, kết
                  bạn theo ID/Username và phân tích chuyên sâu ván đấu. DuckChess{' '}
                  <strong className="text-[#81B64C]">
                    tuyệt đối không bán, trao đổi hoặc chia sẻ trái phép dữ liệu cá nhân
                  </strong>{' '}
                  cho bên thứ ba. Người dùng có đầy đủ <strong>quyền được biết, truy cập, chỉnh sửa,
                  xóa dữ liệu và rút lại sự đồng ý bất kỳ lúc nào</strong> ngay tại mục Hồ sơ cá nhân.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#3B3936] bg-[#21201D] px-5 py-3.5">
          <button type="button" onClick={onClose} className="btn-chess-secondary px-4 py-2 text-xs sm:text-sm">
            Đóng (Esc)
          </button>
          <button
            type="button"
            onClick={handleAcceptAndClose}
            className="btn-chess-primary px-4 py-2 text-xs sm:text-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            Đã đọc & Đồng ý cả hai văn bản
          </button>
        </div>
      </div>
    </div>
  );
};
