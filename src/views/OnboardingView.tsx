import React from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { useApp } from '@/state/AppContext';

interface OnboardingViewProps {
  onStartEloTest: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ onStartEloTest }) => {
  const { user, chooseZeroBeginnerTrack } = useApp();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#302E2B] px-4 py-10 text-[#EBEBEB]">
      <div className="w-full max-w-4xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 h-16 w-16 overflow-hidden rounded-2xl border-2 border-[#3B3936] bg-[#21201D] shadow-lg">
            <img
              src="/assets/coach-mascot.jpg"
              alt="Gia sư ChessTutor"
              className="h-full w-full scale-110 object-cover"
            />
          </div>
          <div className="inline-block rounded-full bg-[#262421] border border-[#3B3936] px-3.5 py-1 text-xs font-bold text-[#81B64C]">
            Xin chào, {user?.displayName}!
          </div>
          <h1 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
            Bạn đang ở trình độ Cờ Vua nào?
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#A7A6A2]">
            Chọn đúng điểm bắt đầu để Gia sư sắp xếp bài học vừa sức nhất — giống hệ thống phân
            hạng của Chess.com.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Option 1 */}
          <button
            type="button"
            onClick={chooseZeroBeginnerTrack}
            className="group flex flex-col justify-between rounded-xl border-2 border-[#3B3936] bg-[#262421] p-7 text-left shadow-xl transition hover:-translate-y-1 hover:border-[#81B64C]"
          >
            <div>
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#302E2B] border border-[#3B3936]">
                <ChessPieceSvg color="w" type="p" className="h-12 w-12" />
              </div>
              <span className="rounded bg-[#81B64C]/20 px-2.5 py-1 text-xs font-bold text-[#9fd367]">
                Từ con số 0 · 400 Elo
              </span>
              <h2 className="mt-3 text-2xl font-extrabold text-white">
                Tôi chưa biết gì về Cờ Vua
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A7A6A2]">
                Học từ cách đi từng quân Mã, Tượng, Xe, luật Nhập thành và cách chiếu hết cơ bản
                ngay trên bàn cờ tương tác.
              </p>
            </div>

            <div className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-[#81B64C] transition-transform group-hover:translate-x-1">
              Vào Chặng 0 học ngay <ArrowRight className="h-4 w-4" />
            </div>
          </button>

          {/* Option 2 */}
          <button
            type="button"
            onClick={onStartEloTest}
            className="group flex flex-col justify-between rounded-xl border-2 border-[#3B3936] bg-[#262421] p-7 text-left shadow-xl transition hover:-translate-y-1 hover:border-[#E58F2A]"
          >
            <div>
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#302E2B] border border-[#3B3936]">
                <ChessPieceSvg color="w" type="n" className="h-12 w-12" />
              </div>
              <span className="inline-flex items-center gap-1 rounded bg-[#E58F2A]/20 px-2.5 py-1 text-xs font-bold text-[#F5C563]">
                <Compass className="h-3.5 w-3.5" />
                Định vị Elo Thích ứng · 10 thử thách đa chiều (200 – 1750 Elo)
              </span>
              <h2 className="mt-3 text-2xl font-extrabold text-white">
                Tôi đã biết chơi — Làm Test Elo
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A7A6A2]">
                Chọn mốc quen thuộc ban đầu và giải 10 thử thách thích ứng đo 5 trụ cột tư duy từ
                200 đến 1750 Elo. Có gợi ý từng bước, phân tích điểm mạnh/yếu và mở khóa đúng chặng!
              </p>
            </div>

            <div className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-[#F5C563] transition-transform group-hover:translate-x-1">
              Bắt đầu Định vị Elo ngay <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
