import type { EndgameDrillEntry } from '@/shared/types';

export const ENDGAME_DRILLS: EndgameDrillEntry[] = [
  {
    id: 'eg-kq-vs-k',
    titleVi: 'Vua và Hậu chiếu hết Vua đơn độc',
    categoryLabelVi: 'Chiếu hết cơ bản',
    difficultyElo: 500,
    goalType: 'win',
    goalBadgeVi: 'Chiếu hết giành thắng lợi',
    fen: '8/8/8/4k3/8/8/3Q4/4K3 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 18,
    coachIntroVi:
      'Hãy dùng Hậu thu hẹp "chiếc hộp" ép Vua Đen sát mép bàn cờ ở khoảng cách bước đi quân Mã, sau đó đưa Vua Trắng tiến lên phối hợp chiếu hết — cẩn thận đừng ép quá sát làm Hòa Pat (Stalemate)!',
    keyTechniqueVi: [
      'Đặt Hậu cách Vua đối phương một bước nhảy chữ L của Mã để tự động thu hẹp chiếc hộp mỗi khi Vua Đen lùi.',
      'Khi Vua Đen đã bị khóa chặt ở hàng 8 hoặc cột a/h, dừng đẩy Hậu sát góc để tránh Hòa Pat.',
      'Đưa Vua Trắng tiến lên đối diện Vua Đen rồi tung đòn chiếu hết quyết định.',
    ],
    hintVi:
      'Đi Qf2 hoặc Qe3+ giữ khoảng cách chữ L với Vua Đen ở e5 để từng bước ép Vua Đen lùi về mép bàn cờ!',
  },
  {
    id: 'eg-kr-vs-k',
    titleVi: 'Vua và Xe ép góc chiếu hết Vua',
    categoryLabelVi: 'Chiếu hết cơ bản',
    difficultyElo: 700,
    goalType: 'win',
    goalBadgeVi: 'Chiếu hết giành thắng lợi',
    fen: '8/8/3k4/8/8/3K4/8/R7 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 22,
    coachIntroVi:
      'Xe không thể đơn độc ép Vua đối phương như Hậu: hãy dùng Xe dựng hàng rào cắt đường ngay từ nước đầu tiên, rồi dùng Thế Đối Vua phối hợp ép Vua Đen lùi dần về hàng cuối!',
    keyTechniqueVi: [
      'Dùng Xe cắt ngang hàng 5 (1.Ra5!) ngăn không cho Vua Đen bước lên trung tâm.',
      'Đưa Vua Trắng tiến sát giữ khoảng cách chữ L; khi Vua Đen buộc phải bước vào Thế Đối Vua trực diện, lập tức chiếu Xe đẩy lùi Vua Đen thêm 1 hàng.',
      'Nếu Vua Đen áp sát đe dọa Xe, chuyển nhanh Xe sang cánh đối diện trên cùng hàng rào và giữ thêm một nước chờ khi cần.',
    ],
    hintVi:
      'Bắt đầu bằng 1.Ra5! để khóa chặt Vua Đen từ hàng 6 đến hàng 8, sau đó đưa Vua Trắng lên Kd4 phối hợp ép biên!',
  },
  {
    id: 'eg-kp-opposition',
    titleVi: 'Thế Đối Vua hộ tống Tốt phong cấp',
    categoryLabelVi: 'Tàn cuộc Tốt cốt lõi',
    difficultyElo: 950,
    goalType: 'win',
    goalBadgeVi: 'Phong cấp & chiến thắng',
    fen: '8/8/4k3/8/3K4/4P3/8/8 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 22,
    coachIntroVi:
      'Quy tắc vàng của tàn cuộc Vua + Tốt: "Vua phải đi trước mở đường cho Tốt!". Nếu vội đẩy Tốt e4 ngay bạn sẽ bị cầm hòa — hãy chiếm Thế Đối Vua trước để mở đường lên các ô chìa khóa d6, e6, f6!',
    keyTechniqueVi: [
      'Chiếm Thế Đối Vua trực diện bằng 1.Ke4! (hai Vua đứng đối mặt cách nhau 1 ô trống) khiến Vua Đen buộc phải nhường đường.',
      'Vòng Vua Trắng sang sườn ngược với hướng lùi của Vua Đen (1...Kd6 thì 2.Kf5!; 1...Kf6 thì 2.Kd5!) để chiếm các ô chìa khóa hàng 6.',
      'Chỉ đẩy Tốt tiến lên sau khi Vua Trắng đã làm chủ hoàn toàn lộ trình phong cấp tới ô e8.',
    ],
    hintVi:
      'Tuyệt đối đừng đẩy 1.e4?? (Đen sẽ đi 1...Kd6! cầm hòa). Hãy đi 1.Ke4! chiếm Thế Đối Vua trực diện buộc Vua Đen phải tránh đường!',
  },
  {
    id: 'eg-outside-passed-pawn',
    titleVi: 'Tốt thông xa đánh lạc hướng Vua đối phương',
    categoryLabelVi: 'Chiến lược tàn cuộc Tốt',
    difficultyElo: 1150,
    goalType: 'win',
    goalBadgeVi: 'Đánh lạc hướng & thắng cờ',
    fen: '8/8/3k2p1/7p/P2K3P/6P1/8/8 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 26,
    coachIntroVi:
      'Quân Tốt thông xa ở cột a là "mồi nhử chiến lược" vô giá! Hãy đẩy Tốt a tiến lên buộc Vua Đen phải bỏ rơi cánh Vua chạy sang bắt nó, rồi lập tức phi Vua Trắng sang quét sạch hai Tốt g6–h5!',
    keyTechniqueVi: [
      'Đẩy ngay Tốt thông xa 1.a5! (rồi a6) làm mồi nhử kéo Vua Đen rời khỏi khu vực trung tâm sang tận biên cánh Hậu.',
      'Ngay khi Vua Đen bị hút sang bắt Tốt cột a, phóng thẳng Vua Trắng Ke5 – Kf6 – Kxg6 – Kxh5 thu hoạch toàn bộ Tốt cánh Vua.',
      'Hộ tống cặp Tốt thông cánh Vua g–h băng băng về đích phong Hậu khi Vua Đen ở quá xa không kịp quay về.',
    ],
    hintVi:
      'Đẩy 1.a5! ngay lập tức để ép Vua Đen phải chạy sang cánh Hậu cứu nguy, mở toang con đường Ke5–Kf6–Kxg6 cho Vua Trắng!',
  },
  {
    id: 'eg-lucena-bridge',
    titleVi: 'Kỹ thuật Bắc Cầu Lucena (Xe + Tốt thắng Xe)',
    categoryLabelVi: 'Tàn cuộc Xe kinh điển',
    difficultyElo: 1450,
    goalType: 'win',
    goalBadgeVi: 'Bắc cầu phong Hậu thắng cờ',
    fen: '3K4/3P1k2/8/8/8/8/r7/4R3 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 26,
    coachIntroVi:
      'Vua Trắng đang đứng chắn ngay ô phong cấp d8 của Tốt mình, còn Xe Đen chực chờ chiếu liên hoàn từ phía sau. Hãy dựng "Cây Cầu Lucena" trên hàng thứ 4 trước khi đưa Vua bước ra theo hình zích-zắc!',
    keyTechniqueVi: [
      'Đi 1.Re4! dựng sẵn nhịp cầu chờ trên hàng thứ 4 trước khi nhấc Vua rời khỏi ô phong cấp d8 (trong khi vẫn cắt không cho Vua Đen sang cột e).',
      'Đưa Vua Trắng thoát ra từ d8 và tiến zích-zắc về phía Xe Đen: Kc7 -> Kd6 -> Kc6 -> Kd5 để nhường ô d8 cho Tốt.',
      'Ngay khi Vua chạm hàng 5 (Kd5) và bị chiếu lần tiếp theo, kéo Xe về Rd4! che chắn hoàn toàn mưa chiếu để Tốt d7 phong Hậu thắng cờ.',
    ],
    hintVi:
      'Đi nước 1.Re4! (đặt viên gạch đầu tiên cho Cây Cầu trên hàng 4), sau đó mới bước Vua ra 2.Kc7 tiến dần xuống hàng 5 rồi kéo Rd4 chắn chiếu!',
  },
  {
    id: 'eg-philidor-draw',
    titleVi: 'Phòng thủ Hàng Ba Philidor (Xe cầm hòa Xe + Tốt)',
    categoryLabelVi: 'Tàn cuộc Xe kinh điển',
    difficultyElo: 1500,
    goalType: 'draw',
    goalBadgeVi: 'Phòng thủ cầm hòa thành công',
    fen: '8/1r6/R7/3kp3/8/8/8/4K3 w - - 0 1',
    playerSide: 'w',
    targetMaxMoves: 26,
    coachIntroVi:
      'Bạn đang kém 1 Tốt trong tàn cuộc Xe, nhưng Vua Đen chưa vượt qua được hàng 4! Hãy áp dụng tuyệt kỹ Phòng Thủ Hàng Ba của Philidor để chặn đứng Vua Đen rồi chuyển Xe ra phía sau chiếu vĩnh viễn!',
    keyTechniqueVi: [
      'Kéo ngay Xe về chốt chặn trên Hàng Ba (1.Ra3!) để cắt đứt hoàn toàn đường tiến của Vua Đen xuống hàng 3.',
      'Kiên nhẫn giữ Vua Trắng đứng chắn trước mặt Tốt đối phương (e1/e2) và chỉ di chuyển Xe chờ đợi dọc trên Hàng Ba.',
      'Khoảnh khắc Đen buộc phải đẩy Tốt xuống hàng 3 (...e3) để mở chỗ cho Vua tiến lên, lập tức phóng Xe xuống đáy bàn cờ (Ra8!) chiếu liên hoàn từ phía sau vì Vua Đen không còn Tốt che chắn!',
    ],
    hintVi:
      'Đưa Xe về chốt chặn ngang bằng 1.Ra3! Giữ chặt Xe trên hàng 3 cho tới khi Đen đẩy Tốt ...e3, lúc đó phóng ngay Ra8! để chiếu liên tục từ hàng 8!',
  },
];
