import type { StageMetadata } from '@/shared/types';

export const CURRICULUM_STAGES_A: StageMetadata[] = [
  // =========================================================================
  // CHẶNG 0: 0 → 400 Elo — Nền tảng bàn cờ & Chiếu hết cơ bản
  // =========================================================================
  {
    id: 'stage-0',
    order: 0,
    titleVi: 'Chặng 0: Nền Tảng Bàn Cờ & Chiếu Hết Cơ Bản',
    eloRangeLabel: '0 → 400 Elo',
    minElo: 0,
    maxElo: 400,
    badgeIcon: '🌱',
    descriptionVi:
      'Làm chủ các nước đi đặc biệt (Mã, Tượng, Nhập thành, Bắt Tốt qua đường) và 3 mẫu chiếu hết cơ bản trước khi đấu Bot 400 Elo.',
    accentColor: '#81B64C',
    sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1',
    conceptTags: ['Cách đi quân', 'Nhập thành', 'Chiếu hết cơ bản'],
    boss: {
      id: 'boss-stage-0',
      nameVi: 'Bot Tập Sự An Nhiên',
      elo: 400,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 0',
      introSpeechVi:
        'Chúc mừng bạn xong 7 bài nền tảng! Hãy đấu một ván với Bot 400 Elo để mở khóa Chặng 1 nhé.',
      victorySpeechVi:
        'Xuất sắc! Bạn đã vượt qua Bot Tập Sự 400 Elo và chính thức mở khóa Chặng 1!',
      xpReward: 120,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's0-l1',
        stageId: 'stage-0',
        order: 1,
        titleVi: 'Ải 1: Nước Nhảy Chữ L Của Mã',
        subtitleVi: 'Mã đi hình chữ L và nhảy qua đầu quân khác để ăn Tốt',
        durationMinutes: 2,
        xpReward: 40,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Nước đi của Mã',
        conceptTags: ['Nước đi chữ L', 'Ăn quân'],
        steps: [
          {
            id: 's0-l1-1',
            fen: '7k/8/8/4p3/8/3N4/8/K7 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Mã đi theo hình chữ L (2 ô dọc kèm 1 ô ngang) và có một Tốt Đen đang sơ hở, bạn sẽ đi nước nào?',
            coachMood: 'happy',
            expectedMovesUci: ['d3e5'],
            hintPieceVi: 'Hãy dùng Mã [d3]!',
            hintVi: 'Nhảy Mã từ [d3] theo hình chữ L lên ăn gọn Tốt Đen ở [e5]!',
            successFeedbackVi:
              'Chuẩn xác! Mã đi 2 ô dọc kèm 1 ô ngang và luôn đổi màu ô sau mỗi nước.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy quan sát hình chữ L từ vị trí quân Mã để bắt quân Tốt Đen đang đứng lẻ loi.',
            highlightSquares: ['d3', 'e5'],
            arrowUci: 'd3e5',
          },
        ],
      },
      {
        id: 's0-l2',
        stageId: 'stage-0',
        order: 2,
        titleVi: 'Ải 2: Đường Chéo Dài Của Tượng',
        subtitleVi: 'Tượng trượt dọc đường chéo dài để bắt Xe đối phương',
        durationMinutes: 2,
        xpReward: 40,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Nước đi của Tượng',
        conceptTags: ['Đường chéo', 'Ăn quân'],
        steps: [
          {
            id: 's0-l2-1',
            fen: '7k/8/5r2/8/8/2B5/8/K7 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Tượng trượt xa trên đường chéo cùng màu ô và có một Xe Đen chưa ai bảo vệ, bạn sẽ xử lý thế nào?',
            coachMood: 'happy',
            expectedMovesUci: ['c3f6'],
            hintPieceVi: 'Hãy dùng Tượng [c3]!',
            hintVi: 'Đưa Tượng [c3] trượt dọc đường chéo ô sáng lên ăn gọn Xe Đen ở [f6]!',
            successFeedbackVi:
              'Tuyệt vời! Bạn vừa dùng Tượng ăn gọn quân Xe 5 điểm từ xa.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy nhìn dọc đường chéo ô sáng để tìm quân Đen giá trị cao đang bị bỏ hở.',
            highlightSquares: ['c3', 'f6'],
            arrowUci: 'c3f6',
          },
        ],
      },
      {
        id: 's0-l3',
        stageId: 'stage-0',
        order: 3,
        titleVi: 'Ải 3: Nhập Thành An Toàn',
        subtitleVi: 'Đưa Vua vào góc an toàn và kích hoạt Xe cùng một lượt',
        durationMinutes: 2,
        xpReward: 50,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Luật nhập thành',
        conceptTags: ['Nhập thành', 'An toàn Vua'],
        steps: [
          {
            id: 's0-l3-1',
            fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
            orientation: 'white',
            instructionVi:
              'Đường giữa Vua [e1] và Xe [h1] đã thông thoáng, bạn sẽ đi nước nào để nhập thành cánh Vua an toàn?',
            coachMood: 'thinking',
            expectedMovesUci: ['e1g1'],
            hintPieceVi: 'Hãy dùng Vua [e1]!',
            hintVi: 'Kéo Vua từ [e1] sang [g1] (hoặc thả lên Xe [h1]) để nhập thành cánh Vua!',
            successFeedbackVi:
              'Hoàn hảo! Vua đã vào góc [g1] an toàn còn Xe [h1] tự động nhảy sang [f1].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Khi nhập thành cánh Vua, Vua bước sang phải 2 ô về phía Xe [h1].',
            highlightSquares: ['e1', 'g1', 'h1'],
            arrowUci: 'e1g1',
          },
        ],
      },
      {
        id: 's0-l4',
        stageId: 'stage-0',
        order: 4,
        titleVi: 'Ải 4: Luật Bắt Tốt Qua Đường',
        subtitleVi: 'Bắt ngay Tốt đối phương vừa tiến 2 ô lên ngang hàng',
        durationMinutes: 3,
        xpReward: 50,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Bắt Tốt qua đường',
        conceptTags: ['Bắt Tốt qua đường', 'Luật đặc biệt'],
        steps: [
          {
            id: 's0-l4-1',
            fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
            orientation: 'white',
            instructionVi:
              'Tốt Đen vừa vọt 2 ô từ [d7] xuống [d5] nằm ngay sát Tốt [e5], bạn sẽ áp dụng luật bắt Tốt qua đường thế nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['e5d6'],
            hintPieceVi: 'Hãy dùng Tốt [e5]!',
            hintVi:
              'Đưa Tốt [e5] ăn chéo lên ô trống [d6] để bắt Tốt Đen [d5] qua đường ngay lượt này!',
            successFeedbackVi:
              'Chính xác! Luật bắt Tốt qua đường chỉ dùng được ngay lượt kế tiếp sau khi Tốt đối phương tiến 2 ô.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Bắt Tốt qua đường là nước Tốt ăn chéo vào ô mà Tốt Đen [d5] vừa bước vượt qua.',
            highlightSquares: ['e5', 'd5', 'd6'],
            arrowUci: 'e5d6',
          },
        ],
      },
      {
        id: 's0-l5',
        stageId: 'stage-0',
        order: 5,
        titleVi: 'Ải 5: Đòn Hậu Áp Sát Chiếu Hết',
        subtitleVi: 'Đưa Hậu áp sát chiếu hết khi có Vua mình bảo vệ phía sau',
        durationMinutes: 2,
        xpReward: 60,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Hậu chiếu hết',
        conceptTags: ['Hậu áp sát', 'Chiếu hết 1 nước'],
        steps: [
          {
            id: 's0-l5-1',
            fen: '4k3/Q7/4K3/8/8/8/8/8 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Trắng [e6] đã áp sát hỗ trợ trước mặt Vua Đen [e8], đâu là nước phối hợp chiếu hết ngay trong 1 nước?',
            coachMood: 'celebrate',
            expectedMovesUci: ['a7e7'],
            hintPieceVi: 'Hãy dùng Hậu [a7]!',
            hintVi:
              'Đưa Hậu từ [a7] sang [e7] áp sát chiếu hết Vua Đen [e8] nhờ có Vua [e6] bảo vệ!',
            successFeedbackVi:
              'Chiếu hết! Vua Đen không thể ăn Hậu [e7] vì đã có Vua Trắng [e6] bảo vệ.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm ô ngay sát mặt Vua Đen [e8] đang được Vua Trắng [e6] che chở.',
            highlightSquares: ['a7', 'e7', 'e6', 'e8'],
            arrowUci: 'a7e7',
          },
        ],
      },
      {
        id: 's0-l6',
        stageId: 'stage-0',
        order: 6,
        titleVi: 'Ải 6: Chiếu Hết Thang Máy Hai Xe',
        subtitleVi: 'Hai Xe luân phiên khóa hàng ngang ép Vua Đen lên mép bàn cờ',
        durationMinutes: 3,
        xpReward: 70,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Chiếu hết hai Xe',
        conceptTags: ['Thang máy hai Xe', 'Chiếu hết 2 nước'],
        steps: [
          {
            id: 's0-l6-1',
            fen: '8/3k4/R7/8/8/8/8/1R2K3 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe [a6] đã khóa chặt hàng ngang số 6 không để Vua Đen [d7] tiến xuống, bạn sẽ đi nước nào để ép Vua Đen lùi lên hàng cuối?',
            coachMood: 'thinking',
            expectedMovesUci: ['b1b7'],
            opponentReplyUci: 'd7e8',
            hintPieceVi: 'Hãy dùng Xe [b1]!',
            hintVi: 'Đưa Xe từ [b1] thẳng lên [b7] chiếu Vua, buộc Vua Đen [d7] phải lùi lên hàng 8!',
            successFeedbackVi:
              'Chuẩn xác! Vua Đen hết đường xuống nên buộc phải lùi lên [e8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Xe [a6] cần giữ hàng 6, hãy tìm cách chiếu Vua Đen ở hàng ngang số 7.',
            highlightSquares: ['b1', 'b7', 'a6'],
            arrowUci: 'b1b7',
          },
          {
            id: 's0-l6-2',
            fen: '4k3/1R6/R7/8/8/8/8/4K3 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Xe [b7] đã cắt đường thoát xuống hàng 7 của Vua Đen [e8], đâu là nước chiếu hết kết thúc ván cờ?',
            coachMood: 'celebrate',
            expectedMovesUci: ['a6a8'],
            hintPieceVi: 'Hãy dùng Xe [a6]!',
            hintVi:
              'Đưa Xe từ [a6] tiến lên [a8] khóa nốt hàng ngang số 8 để chiếu hết Vua Đen [e8]!',
            successFeedbackVi:
              'Chiếu hết! Phối hợp hai Xe luân phiên khóa hàng giúp thắng gọn mọi tàn cuộc này.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy giữ nguyên Xe [b7] khóa hàng 7 và tấn công thẳng vào hàng ngang số 8.',
            highlightSquares: ['a6', 'a8', 'b7', 'e8'],
            arrowUci: 'a6a8',
          },
        ],
      },
      {
        id: 's0-l7',
        stageId: 'stage-0',
        order: 7,
        titleVi: 'Ải 7: Chiếu Hết Hàng Ngang Cuối',
        subtitleVi: 'Khai thác Vua Đen bị kẹt cứng sau hàng Tốt của chính mình',
        durationMinutes: 3,
        xpReward: 70,
        isFree: true,
        sourceRef: 'Giáo trình Cờ Vua Chuẩn Quốc Tế — Cấp 1 · Chiếu hết hàng cuối',
        conceptTags: ['Hàng ngang cuối', 'Chiếu hết 1 nước'],
        steps: [
          {
            id: 's0-l7-1',
            fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [g8] đang bị kẹt kín sau ba Tốt [f7], [g7], [h7], bạn sẽ khai thác điểm yếu hàng ngang cuối thế nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d1d8'],
            hintPieceVi: 'Hãy dùng Xe [d1]!',
            hintVi:
              'Đưa Xe từ [d1] lao thẳng lên [d8] chiếu hết Vua Đen đang kẹt ở hàng ngang cuối!',
            successFeedbackVi:
              'Chiếu hết hàng cuối! Bạn đã hoàn thành Chặng 0 và sẵn sàng đấu Bot 400 Elo!',
            wrongMoveFeedbackVi:
              'Chưa đúng! Vua Đen không có ô thoát ở hàng 7, hãy tìm nước chiếu thẳng trên hàng ngang số 8.',
            highlightSquares: ['d1', 'd8', 'g8'],
            arrowUci: 'd1d8',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 1: 400 → 700 Elo — Nguyên tắc khai cuộc & Phá bẫy đầu ván
  // =========================================================================
  {
    id: 'stage-1',
    order: 1,
    titleVi: 'Chặng 1: Nguyên Tắc Sinh Tồn & Phá Bẫy Đầu Ván',
    eloRangeLabel: '400 → 700 Elo',
    minElo: 400,
    maxElo: 700,
    badgeIcon: '🛡️',
    descriptionVi:
      'Nắm vững nguyên tắc mở cờ, trừng phạt Hậu ra sớm, phá bẫy chiếu hết 4 nước và thành thạo ba cách thoát chiếu Ăn – Chắn – Chạy.',
    accentColor: '#5C8BB0',
    sourceRef: 'Giáo trình Khai Cuộc Căn Bản',
    conceptTags: ['Nguyên tắc mở cờ', 'Phá bẫy đầu ván', 'An toàn Vua'],
    boss: {
      id: 'boss-stage-1',
      nameVi: 'Bot Phòng Thủ Kiên Cố',
      elo: 650,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 1',
      introSpeechVi:
        'Hãy đấu với Bot 650 Elo! Nhớ chiếm trung tâm, đưa Mã và Tượng ra sớm rồi nhập thành an toàn nhé.',
      victorySpeechVi:
        'Tuyệt vời! Bạn đã hạ Bot 650 Elo và chính thức bước vào Chặng 2 Chiến thuật Sơ cấp!',
      xpReward: 150,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's1-l1',
        stageId: 'stage-1',
        order: 1,
        titleVi: 'Ải 1: Chiếm Trung Tâm Nước Đầu',
        subtitleVi: 'Đẩy Tốt cột Vua lên trung tâm để mở đường cho Tượng và Hậu',
        durationMinutes: 2,
        xpReward: 50,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Kiểm soát trung tâm',
        conceptTags: ['Chiếm trung tâm', 'Mở đường phát triển'],
        steps: [
          {
            id: 's1-l1-1',
            fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            orientation: 'white',
            instructionVi:
              'Ở nước đầu tiên, Trắng cần chiếm trung tâm đồng thời mở rộng đường chéo của Tượng [f1] và Hậu [d1], bạn sẽ đi nước nào?',
            coachMood: 'happy',
            expectedMovesUci: ['e2e4'],
            opponentReplyUci: 'e7e5',
            hintPieceVi: 'Hãy dùng Tốt [e2]!',
            hintVi:
              'Đẩy Tốt từ [e2] tiến 2 ô lên [e4] để kiểm soát trung tâm và giải phóng Tượng, Hậu!',
            successFeedbackVi:
              'Rất chuẩn! Đen đáp trả bằng Tốt lên [e5] để cùng tranh chấp khu trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Nước mở màn chuẩn nhất ở đây là chiếm ngay trung tâm bằng quân Tốt cột Vua bước 2 ô.',
            highlightSquares: ['e2', 'e4', 'd5', 'f5'],
            arrowUci: 'e2e4',
          },
        ],
      },
      {
        id: 's1-l2',
        stageId: 'stage-1',
        order: 2,
        titleVi: 'Ải 2: Phát Triển Mã Trước Tượng',
        subtitleVi: 'Đưa Mã lên [f3] vừa ra quân nhanh vừa uy hiếp Tốt [e5]',
        durationMinutes: 2,
        xpReward: 50,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Thứ tự phát triển quân',
        conceptTags: ['Phát triển Mã', 'Lợi nhịp phát triển'],
        steps: [
          {
            id: 's1-l2-1',
            fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
            orientation: 'white',
            instructionVi:
              'Tốt Đen [e5] ở trung tâm chưa có quân bảo vệ, bạn sẽ phát triển quân nhẹ cánh Vua thế nào để vừa uy hiếp Tốt đó vừa dọn đường nhập thành?',
            coachMood: 'happy',
            expectedMovesUci: ['g1f3'],
            opponentReplyUci: 'b8c6',
            hintPieceVi: 'Hãy dùng Mã [g1]!',
            hintVi:
              'Nhảy Mã từ [g1] lên [f3] để tấn công Tốt Đen [e5] và sớm chuẩn bị nhập thành!',
            successFeedbackVi:
              'Chuẩn xác! Nước Mã lên [f3] buộc Đen phải nhảy Mã lên [c6] giữ Tốt [e5].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy phát triển quân Mã cánh Vua hướng vào trung tâm để gây sức ép lên Tốt [e5].',
            highlightSquares: ['g1', 'f3', 'e5'],
            arrowUci: 'g1f3',
          },
        ],
      },
      {
        id: 's1-l3',
        stageId: 'stage-1',
        order: 3,
        titleVi: 'Ải 3: Trừng Phạt Hậu Ra Sớm',
        subtitleVi: 'Ra quân nhẹ đuổi Hậu Đen để giành lợi nhịp phát triển và tạo đòn đôi',
        durationMinutes: 3,
        xpReward: 65,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Lợi nhịp phát triển',
        conceptTags: ['Trừng phạt Hậu sớm', 'Lợi nhịp phát triển'],
        steps: [
          {
            id: 's1-l3-1',
            fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3',
            orientation: 'white',
            instructionVi:
              'Hậu Đen ra trận quá sớm ở [h4] đang nhòm ngó Tốt [e4], bạn sẽ đi nước nào để vừa bảo vệ trung tâm vừa phản công đuổi Hậu?',
            coachMood: 'thinking',
            expectedMovesUci: ['g1f3'],
            opponentReplyUci: 'h4f6',
            hintPieceVi: 'Hãy dùng Mã [g1]!',
            hintVi:
              'Nhảy Mã từ [g1] lên [f3] để vừa giữ vững Tốt [e4] vừa buộc Hậu Đen [h4] phải tháo chạy!',
            successFeedbackVi:
              'Tuyệt vời! Bạn đạt lợi nhịp phát triển Mã trong khi Hậu Đen mất lượt chạy về [f6].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước phát triển quân nhẹ cánh Vua vừa che chở Tốt [e4] vừa tấn công thẳng Hậu [h4].',
            highlightSquares: ['g1', 'f3', 'h4'],
            arrowUci: 'g1f3',
          },
          {
            id: 's1-l3-2',
            fen: 'rnb1kbnr/pppp1ppp/5q2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4',
            orientation: 'white',
            instructionVi:
              'Hậu Đen vừa lùi về [f6] trong khi ô [c7] của Đen rất yếu, bạn sẽ làm gì tiếp theo để vừa đuổi Hậu vừa dọa chĩa đôi Vua và Xe?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c3d5'],
            hintPieceVi: 'Hãy dùng Mã [c3]!',
            hintVi:
              'Nhảy Mã từ [c3] lên [d5] vừa tấn công Hậu [f6] vừa dọa nhảy vào [c7] chĩa đôi Vua và Xe!',
            successFeedbackVi:
              'Quá hay! Hậu Đen bị đuổi chạy vất vả còn hai Mã Trắng đã làm chủ trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm ô trung tâm mạnh nhất giúp quân Mã cánh Hậu uy hiếp cả Hậu [f6] lẫn ô yếu [c7].',
            highlightSquares: ['c3', 'd5', 'f6', 'c7'],
            arrowUci: 'c3d5',
          },
        ],
      },
      {
        id: 's1-l4',
        stageId: 'stage-1',
        order: 4,
        titleVi: 'Ải 4: Phá Bẫy Chiếu Hết 4 Nước',
        subtitleVi: 'Chặn đứng âm mưu phối hợp Hậu và Tượng đánh thẳng vào ô yếu [f7]',
        durationMinutes: 3,
        xpReward: 70,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Phòng thủ ô yếu f7',
        conceptTags: ['Phá bẫy 4 nước', 'Bảo vệ ô f7'],
        steps: [
          {
            id: 's1-l4-1',
            fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
            orientation: 'black',
            instructionVi:
              'Bạn cầm quân Đen: Hậu [h5] và Tượng [c4] của Trắng đang phối hợp dọa chiếu hết tại [f7], bạn sẽ xử lý thế nào để chắn đường và đuổi Hậu?',
            coachMood: 'warning',
            expectedMovesUci: ['g7g6'],
            opponentReplyUci: 'h5f3',
            hintPieceVi: 'Hãy dùng Tốt [g7]!',
            hintVi:
              'Đẩy Tốt Đen từ [g7] xuống [g6] để khóa đường chéo tới [f7] và ép Hậu Trắng [h5] phải lùi!',
            successFeedbackVi:
              'Chuẩn xác! Tốt [g6] đã khóa đường tấn công và ép Hậu Trắng lùi về [f3].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Ô [f7] đang bị đe dọa chiếu hết ngay, bạn cần chặn đường ngắm của Hậu [h5] lập tức.',
            highlightSquares: ['g7', 'g6', 'f7'],
            arrowUci: 'g7g6',
          },
          {
            id: 's1-l4-2',
            fen: 'r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4',
            orientation: 'black',
            instructionVi:
              'Hậu Trắng lùi về [f3] nhưng vẫn kết hợp cùng Tượng [c4] nhắm thẳng vào [f7], bạn sẽ đi nước nào để che chắn dứt điểm và phát triển quân?',
            coachMood: 'celebrate',
            expectedMovesUci: ['g8f6'],
            hintPieceVi: 'Hãy dùng Mã [g8]!',
            hintVi:
              'Nhảy Mã Đen từ [g8] lên [f6] để bịt kín đường tấn công vào [f7] và mở đường nhập thành!',
            successFeedbackVi:
              'Xuất sắc! Bẫy chiếu hết 4 nước đã bị hóa giải, còn Đen sẵn sàng nhập thành.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Cột f vẫn đang nguy hiểm, hãy phát triển quân nhẹ cánh Vua ra chắn trước ô [f7].',
            highlightSquares: ['g8', 'f6', 'f7'],
            arrowUci: 'g8f6',
          },
        ],
      },
      {
        id: 's1-l5',
        stageId: 'stage-1',
        order: 5,
        titleVi: 'Ải 5: Bẫy Thí Hậu Chiếu Hết Bằng Mã & Tượng',
        subtitleVi: 'Thí Hậu táo bạo để dùng Tượng và hai Mã vây kín Vua đối phương',
        durationMinutes: 4,
        xpReward: 85,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Bẫy thí Hậu chiếu hết',
        conceptTags: ['Thí Hậu chiếu hết', 'Phối hợp Mã Tượng'],
        steps: [
          {
            id: 's1-l5-1',
            fen: 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6',
            orientation: 'white',
            instructionVi:
              'Đen mải ăn Hậu ở [d1] mà quên mất Vua [e8] đang mỏng manh trước Tượng [c4] và Mã [e5], bạn sẽ tung đòn phản công nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c4f7'],
            opponentReplyUci: 'e8e7',
            hintPieceVi: 'Hãy dùng Tượng [c4]!',
            hintVi:
              'Đưa Tượng [c4] ăn Tốt [f7] chiếu Vua Đen [e8] dưới sự bảo vệ vững chắc của Mã [e5]!',
            successFeedbackVi:
              'Chí mạng! Vua Đen không ăn được Tượng vì vướng Mã [e5], buộc phải tiến lên [e7].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Đừng vội ăn lại Tượng [d1], hãy nhắm thẳng vào điểm yếu chí mạng sát Vua Đen [e8].',
            highlightSquares: ['c4', 'f7', 'e5'],
            arrowUci: 'c4f7',
          },
          {
            id: 's1-l5-2',
            fen: 'rn1q1bnr/ppp1kB1p/3p2p1/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 1 7',
            orientation: 'white',
            instructionVi:
              'Vua Đen đã bị ép bước lên [e7] giữa vòng vây của Tượng [f7] và Mã [e5], đâu là nước chiếu hết ngay lập tức?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c3d5'],
            hintPieceVi: 'Hãy dùng Mã [c3]!',
            hintVi:
              'Nhảy Mã từ [c3] lên [d5] phối hợp cùng Mã [e5] và Tượng [f7] chiếu hết Vua Đen [e7]!',
            successFeedbackVi:
              'Chiếu hết đẹp mắt! Hai Mã cùng Tượng [f7] đã khóa sạch mọi ô thoát của Vua Đen.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Vua Đen [e7] không còn đường lùi, hãy huy động thêm quân Mã còn lại nhảy lên trung tâm chiếu hết.',
            highlightSquares: ['c3', 'd5', 'f7', 'e7'],
            arrowUci: 'c3d5',
          },
        ],
      },
      {
        id: 's1-l6',
        stageId: 'stage-1',
        order: 6,
        titleVi: 'Ải 6: Ba Cách Thoát Chiếu: Ăn – Chắn – Chạy',
        subtitleVi: 'Khi bị chiếu, luôn xét ăn quân chiếu trước khi che chắn hoặc chạy Vua',
        durationMinutes: 2,
        xpReward: 60,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Quy tắc Ăn – Chắn – Chạy',
        conceptTags: ['Ăn – Chắn – Chạy', 'Thoát chiếu chuẩn'],
        steps: [
          {
            id: 's1-l6-1',
            fen: 'r1b1k2r/pppp1ppp/2n1pn2/8/3qP3/5N2/PPPP2PP/RNBQ1RK1 w kq - 0 6',
            orientation: 'white',
            instructionVi:
              'Vua Trắng [g1] đang bị Hậu Đen chiếu trực diện trên đường chéo, theo thứ tự ưu tiên Ăn – Chắn – Chạy thì bạn sẽ xử lý thế nào?',
            coachMood: 'warning',
            expectedMovesUci: ['f3d4'],
            hintPieceVi: 'Hãy dùng Mã [f3]!',
            hintVi:
              'Dùng Mã [f3] ăn gọn Hậu Đen không ai bảo vệ ở [d4] để vừa thoát chiếu vừa thắng lớn!',
            successFeedbackVi:
              'Quá chuẩn! Khi bị chiếu, luôn xét theo thứ tự: Ăn quân chiếu, Che chắn, rồi mới Chạy Vua.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Trước khi nghĩ đến chuyện chạy Vua hay che chắn, hãy kiểm tra xem quân đang chiếu có bị ăn không.',
            highlightSquares: ['f3', 'd4', 'g1'],
            arrowUci: 'f3d4',
          },
        ],
      },
      {
        id: 's1-l7',
        stageId: 'stage-1',
        order: 7,
        titleVi: 'Ải 7: Trừng Phạt Nước Mở Tốt f6 Sớm',
        subtitleVi: 'Khai thác đường chéo hở về phía Vua Đen để chiếu bắt gọn Xe',
        durationMinutes: 3,
        xpReward: 75,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Căn Bản · Điểm yếu đường chéo Vua',
        conceptTags: ['Đường chéo hở', 'Chiếu bắt Xe'],
        steps: [
          {
            id: 's1-l7-1',
            fen: 'rnbqkbnr/pppp2pp/8/4p3/4P3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4',
            orientation: 'white',
            instructionVi:
              'Đen mở Tốt cột f quá sớm làm toang đường chéo bên cánh Vua dẫn tới Vua [e8], bạn sẽ tung nước chiếu nào để khai thác?',
            coachMood: 'thinking',
            expectedMovesUci: ['d1h5'],
            opponentReplyUci: 'g7g6',
            hintPieceVi: 'Hãy dùng Hậu [d1]!',
            hintVi:
              'Đưa Hậu từ [d1] trượt chéo lên [h5] chiếu thẳng Vua Đen [e8] qua đường chéo bỏ trống!',
            successFeedbackVi:
              'Rất sắc! Đen buộc phải đẩy Tốt lên [g6] chắn chiếu để tránh nguy cơ thua nhanh.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Đường chéo ô sáng bên cánh Vua của Đen đang mở toang, hãy tấn công Vua [e8] từ xa.',
            highlightSquares: ['d1', 'h5', 'e8'],
            arrowUci: 'd1h5',
          },
          {
            id: 's1-l7-2',
            fen: 'rnbqkbnr/pppp3p/6p1/4p2Q/4P3/8/PPPP1PPP/RNB1KB1R w KQkq - 0 5',
            orientation: 'white',
            instructionVi:
              'Tốt Đen vừa bước lên [g6] chắn chiếu nhưng lại làm lộ đường chéo tới Xe [h8], bạn sẽ làm gì tiếp theo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['h5e5'],
            hintPieceVi: 'Hãy dùng Hậu [h5]!',
            hintVi:
              'Dùng Hậu [h5] ăn Tốt trung tâm [e5] để vừa chiếu Vua [e8] vừa chĩa thẳng vào Xe [h8]!',
            successFeedbackVi:
              'Hoàn hảo! Đừng bao giờ đẩy Tốt cột f bừa bãi khi Vua còn đứng ở trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm quân Tốt Đen nào mà khi ăn vào sẽ tạo đòn tấn công kép lên cả Vua [e8] và Xe [h8].',
            highlightSquares: ['h5', 'e5', 'e8', 'h8'],
            arrowUci: 'h5e5',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 2: 700 → 950 Elo — Chiến thuật sơ cấp: Đòn đôi, Ghim & Xiên
  // =========================================================================
  {
    id: 'stage-2',
    order: 2,
    titleVi: 'Chặng 2: Chiến Thuật Sơ Cấp — Đòn Đôi, Ghim & Xiên',
    eloRangeLabel: '700 → 950 Elo',
    minElo: 700,
    maxElo: 950,
    badgeIcon: '⚔️',
    descriptionVi:
      'Làm chủ 7 đòn chiến thuật cốt lõi: Chĩa đôi bằng Mã, Tốt, Hậu, ghim quân, chồng quân phá ghim, đòn xiên và chiếu đôi.',
    accentColor: '#E58F2A',
    sourceRef: 'Giáo trình Chiến Thuật — Cấp 2',
    conceptTags: ['Chĩa đôi', 'Ghim quân', 'Đòn xiên'],
    boss: {
      id: 'boss-stage-2',
      nameVi: 'Bot Chiến Thuật Ưng Nhãn',
      elo: 900,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 2',
      introSpeechVi:
        'Đã đến lúc thử lửa cùng Bot 900 Elo! Hãy luôn tìm cơ hội chĩa đôi, ghim quân và tung đòn xiên nhé.',
      victorySpeechVi:
        'Ấn tượng lắm! Bạn đã hạ Bot 900 Elo và sẵn sàng tiến lên Chặng 3 Phối hợp đòn đánh!',
      xpReward: 180,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's2-l1',
        stageId: 'stage-2',
        order: 1,
        titleVi: 'Ải 1: Đòn Chĩa Đôi Của Mã',
        subtitleVi: 'Một bước nhảy Mã chiếu Vua và bắt gọn Xe đối phương',
        durationMinutes: 3,
        xpReward: 75,
        isFree: true,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Chĩa đôi bằng Mã',
        conceptTags: ['Chĩa đôi Mã', 'Chiến thuật 2 nước'],
        steps: [
          {
            id: 's2-l1-1',
            fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [e8] và Xe Đen [a8] đang đứng ở khoảng cách rất dễ dính đòn tấn công kép, bạn sẽ đi nước nào?',
            coachMood: 'happy',
            expectedMovesUci: ['d5c7'],
            opponentReplyUci: 'e8d7',
            hintPieceVi: 'Hãy dùng Mã [d5]!',
            hintVi: 'Nhảy Mã từ [d5] vào [c7] để cùng lúc chiếu Vua [e8] và bắt gọn Xe [a8]!',
            successFeedbackVi:
              'Chuẩn xác! Vua Đen buộc phải chạy sang [d7], bỏ mặc Xe [a8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm ô nhảy chữ L giúp quân Mã chiếu Vua [e8] đồng thời uy hiếp Xe [a8].',
            highlightSquares: ['d5', 'c7', 'e8', 'a8'],
            arrowUci: 'd5c7',
          },
          {
            id: 's2-l1-2',
            fen: 'r7/2Nk4/8/8/8/8/8/4K3 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen đã phải chạy sang [d7] để tránh chiếu, bạn sẽ hoàn tất đòn chĩa đôi thế nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c7a8'],
            hintPieceVi: 'Hãy dùng Mã [c7]!',
            hintVi: 'Dùng Mã [c7] nhảy lên ăn gọn quân Xe Đen không ai bảo vệ ở [a8]!',
            successFeedbackVi:
              'Quá gọn! Đòn chĩa đôi của Mã là vũ khí bắt quân cực kỳ lợi hại.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Mục tiêu giá trị cao ở góc bàn cờ đã không còn ai cứu được, hãy thu chiến lợi phẩm.',
            highlightSquares: ['c7', 'a8'],
            arrowUci: 'c7a8',
          },
        ],
      },
      {
        id: 's2-l2',
        stageId: 'stage-2',
        order: 2,
        titleVi: 'Ải 2: Đòn Chĩa Đôi Bằng Tốt Trung Tâm',
        subtitleVi: 'Đẩy Tốt 1 điểm tiến lên bắt chết một trong hai quân nhẹ đối phương',
        durationMinutes: 2,
        xpReward: 70,
        isFree: true,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Chĩa đôi bằng Tốt',
        conceptTags: ['Chĩa đôi Tốt', 'Tấn công trung tâm'],
        steps: [
          {
            id: 's2-l2-1',
            fen: 'r3k2r/pppq1ppp/2npb3/8/3PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 0 7',
            orientation: 'white',
            instructionVi:
              'Mã [c6] và Tượng [e6] của Đen đang đứng ngang hàng ở trung tâm, bạn sẽ đi nước nào để bắt chắc một trong hai quân?',
            coachMood: 'happy',
            expectedMovesUci: ['d4d5'],
            hintPieceVi: 'Hãy dùng Tốt [d4]!',
            hintVi:
              'Đẩy Tốt từ [d4] lên [d5] (có hai Mã bảo vệ) để chĩa đôi Mã [c6] và Tượng [e6]!',
            successFeedbackVi:
              'Tuyệt vời! Tốt [d5] đứng vững và chắc chắn bắt được Mã [c6] hoặc Tượng [e6].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hai quân nhẹ của Đen ở [c6] và [e6] cách nhau đúng 1 cột, rất sợ đòn chĩa đôi bằng Tốt.',
            highlightSquares: ['d4', 'd5', 'c6', 'e6'],
            arrowUci: 'd4d5',
          },
        ],
      },
      {
        id: 's2-l3',
        stageId: 'stage-2',
        order: 3,
        titleVi: 'Ải 3: Đòn Chĩa Đôi Của Hậu',
        subtitleVi: 'Đưa Hậu chiếu Vua từ xa đồng thời nhắm thẳng Xe không ai giữ',
        durationMinutes: 3,
        xpReward: 80,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Chĩa đôi bằng Hậu',
        conceptTags: ['Chĩa đôi Hậu', 'Chiếu bắt Xe'],
        steps: [
          {
            id: 's2-l3-1',
            fen: 'r5k1/3p2pp/8/8/8/8/5PPP/3Q2K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe Đen [a8] đứng trơ trọi ở góc trong khi đường chéo tới Vua [g8] đang hở, bạn sẽ đi nước nào để tung đòn chĩa đôi?',
            coachMood: 'thinking',
            expectedMovesUci: ['d1d5'],
            opponentReplyUci: 'g8h8',
            hintPieceVi: 'Hãy dùng Hậu [d1]!',
            hintVi: 'Đưa Hậu từ [d1] thẳng lên [d5] để vừa chiếu Vua [g8] vừa nhắm bắt Xe [a8]!',
            successFeedbackVi:
              'Rất sắc! Vua Đen phải nép vào góc [h8], bỏ lại Xe [a8] phía bên kia.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm giao điểm trung tâm nơi Hậu vừa chiếu được Vua [g8] vừa ngắm thẳng vào Xe [a8].',
            highlightSquares: ['d1', 'd5', 'g8', 'a8'],
            arrowUci: 'd1d5',
          },
          {
            id: 's2-l3-2',
            fen: 'r6k/3p2pp/8/3Q4/8/8/5PPP/6K1 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen đã nép vào góc [h8] sau nước chiếu, bạn sẽ làm gì tiếp theo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d5a8'],
            hintPieceVi: 'Hãy dùng Hậu [d5]!',
            hintVi: 'Đưa Hậu [d5] trượt dọc đường chéo lên ăn gọn Xe Đen không ai giữ ở [a8]!',
            successFeedbackVi:
              'Mượt mà! Khi thấy quân đối phương đứng lẻ loi, hãy tìm ngay ô chiếu đôi của Hậu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Đòn chĩa đôi đã mở ra cơ hội ăn hơn hẳn một quân nặng ở góc bàn cờ.',
            highlightSquares: ['d5', 'a8'],
            arrowUci: 'd5a8',
          },
        ],
      },
      {
        id: 's2-l4',
        stageId: 'stage-2',
        order: 4,
        titleVi: 'Ải 4: Ghim Quân Tuyệt Đối Trên Đường Chéo',
        subtitleVi: 'Khóa chặt Xe Đen trước mặt Vua khiến quân này không thể di chuyển',
        durationMinutes: 3,
        xpReward: 80,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Ghim quân tuyệt đối',
        conceptTags: ['Ghim tuyệt đối', 'Khóa đường chéo'],
        steps: [
          {
            id: 's2-l4-1',
            fen: '6k1/8/4r3/8/B7/8/8/3K4 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe [e6] và Vua [g8] của Đen đang nằm thẳng hàng trên cùng một đường chéo ô sáng, bạn sẽ đi nước nào để khóa cứng Xe Đen?',
            coachMood: 'thinking',
            expectedMovesUci: ['a4b3'],
            hintPieceVi: 'Hãy dùng Tượng [a4]!',
            hintVi: 'Kéo Tượng từ [a4] về [b3] để ghim tuyệt đối Xe [e6] vào Vua Đen [g8]!',
            successFeedbackVi:
              'Chuẩn xác! Xe Đen [e6] bị khóa cứng vì nếu rời đi sẽ để lộ Vua [g8] bị chiếu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm ô trên đường chéo ô sáng đi xuyên qua cả Xe [e6] lẫn Vua [g8].',
            highlightSquares: ['a4', 'b3', 'e6', 'g8'],
            arrowUci: 'a4b3',
          },
        ],
      },
      {
        id: 's2-l5',
        stageId: 'stage-2',
        order: 5,
        titleVi: 'Ải 5: Chồng Quân Công Phá Quân Bị Ghim',
        subtitleVi: 'Đẩy thêm Tốt giá trị thấp lên bắt chết quân Mã đang bị ghim cứng',
        durationMinutes: 3,
        xpReward: 85,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Công phá quân bị ghim',
        conceptTags: ['Chồng quân', 'Khai thác quân ghim'],
        steps: [
          {
            id: 's2-l5-1',
            fen: '4k3/pp4pp/4n3/8/3P4/8/PP3PPP/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Mã Đen [e6] đã bị Xe [e1] ghim cứng trước mặt Vua [e8] nên không thể di chuyển, bạn sẽ làm gì để công phá quân bị ghim này?',
            coachMood: 'thinking',
            expectedMovesUci: ['d4d5'],
            opponentReplyUci: 'e8d8',
            hintPieceVi: 'Hãy dùng Tốt [d4]!',
            hintVi:
              'Đẩy Tốt từ [d4] lên [d5] để dồn thêm quân nhỏ uy hiếp quân Mã [e6] đang bị ghim!',
            successFeedbackVi:
              'Tuyệt vời! Mã [e6] không được phép nhảy đi nên Vua Đen đành chạy sang [d8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Thay vì đổi Xe lấy Mã, hãy dồn thêm một quân giá trị nhỏ hơn lên tấn công Mã [e6].',
            highlightSquares: ['d4', 'd5', 'e6', 'e1'],
            arrowUci: 'd4d5',
          },
          {
            id: 's2-l5-2',
            fen: '3k4/pp4pp/4n3/3P4/8/8/PP3PPP/4R1K1 w - - 1 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen đành chạy sang [d8] và không thể cứu quân Mã đang bị vây ép, bạn sẽ kết thúc pha công phá thế nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d5e6'],
            hintPieceVi: 'Hãy dùng Tốt [d5]!',
            hintVi:
              'Dùng Tốt [d5] ăn chéo sang [e6] để thu gọn quân Mã Đen chỉ với một quân Tốt!',
            successFeedbackVi:
              'Xuất sắc! Nhớ nguyên tắc: ghim quân xong hãy dồn thêm quân nhỏ lên công phá!',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy ăn quân Mã Đen bằng quân có giá trị nhỏ nhất để giữ ưu thế vật chất tối đa.',
            highlightSquares: ['d5', 'e6'],
            arrowUci: 'd5e6',
          },
        ],
      },
      {
        id: 's2-l6',
        stageId: 'stage-2',
        order: 6,
        titleVi: 'Ải 6: Đòn Xiên Chiếu Vua Bắt Hậu',
        subtitleVi: 'Chiếu Vua từ xa trên đường chéo để bắt gọn Hậu đứng phía sau',
        durationMinutes: 3,
        xpReward: 90,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Đòn xiên đường chéo',
        conceptTags: ['Đòn xiên', 'Chiếu bắt Hậu'],
        steps: [
          {
            id: 's2-l6-1',
            fen: '4q3/8/2k5/8/8/8/2B5/3K4 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [c6] và Hậu Đen [e8] đang đứng thẳng hàng trên cùng đường chéo ô sáng, bạn sẽ đi nước nào để tung đòn xiên từ xa?',
            coachMood: 'thinking',
            expectedMovesUci: ['c2a4'],
            opponentReplyUci: 'c6d6',
            hintPieceVi: 'Hãy dùng Tượng [c2]!',
            hintVi:
              'Đưa Tượng từ [c2] lên [a4] chiếu Vua [c6] ở cự ly an toàn, xuyên thẳng tới Hậu [e8] phía sau!',
            successFeedbackVi:
              'Chính xác! Vua Đen [c6] buộc phải né sang [d6], để lộ Hậu [e8] phía sau.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy chiếu Vua [c6] trên đường chéo ô sáng ở một ô mà Vua Đen không thể ăn lại.',
            highlightSquares: ['c2', 'a4', 'c6', 'e8'],
            arrowUci: 'c2a4',
          },
          {
            id: 's2-l6-2',
            fen: '4q3/8/3k4/8/B7/8/8/3K4 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen buộc phải né sang [d6] và bỏ trống đường chéo phía sau, bạn sẽ đi nước nào tiếp theo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['a4e8'],
            hintPieceVi: 'Hãy dùng Tượng [a4]!',
            hintVi: 'Đưa Tượng [a4] trượt thẳng dọc đường chéo lên ăn gọn Hậu Đen ở [e8]!',
            successFeedbackVi:
              'Quá bén! Đòn xiên buộc quân lớn phía trước phải tránh ra, bỏ mặc quân phía sau.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Quân lớn nhất của Đen phía sau Vua vừa bị lộ hoàn toàn trên đường chéo.',
            highlightSquares: ['a4', 'e8'],
            arrowUci: 'a4e8',
          },
        ],
      },
      {
        id: 's2-l7',
        stageId: 'stage-2',
        order: 7,
        titleVi: 'Ải 7: Chiếu Mở & Chiếu Đôi Bắt Hậu',
        subtitleVi: 'Nhảy Mã mở đường chiếu cho Xe đồng thời chiếu đôi bắt gọn Hậu Đen',
        durationMinutes: 3,
        xpReward: 95,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Thuật — Cấp 2 · Chiếu mở & Chiếu đôi',
        conceptTags: ['Chiếu mở', 'Chiếu đôi bắt Hậu'],
        steps: [
          {
            id: 's2-l7-1',
            fen: '4k3/ppp4p/6p1/7q/4N3/8/PPP2PPP/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe [e1] đang ngắm Vua [e8] qua lưng Mã [e4] trong khi Hậu Đen đứng hớ hênh ở [h5], bạn sẽ tung đòn kết hợp nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['e4f6'],
            opponentReplyUci: 'e8f8',
            hintPieceVi: 'Hãy dùng Mã [e4]!',
            hintVi:
              'Nhảy Mã từ [e4] lên [f6] để tung đòn chiếu đôi cùng Xe [e1] và trực tiếp bắt Hậu [h5]!',
            successFeedbackVi:
              'Đỉnh cao! Khi bị chiếu đôi, đối phương bắt buộc phải chạy Vua chứ không kịp cứu Hậu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước mở đường chiếu của Xe [e1] sao cho chính quân vừa đi cũng chiếu Vua và dọa Hậu [h5].',
            highlightSquares: ['e4', 'f6', 'e1', 'h5'],
            arrowUci: 'e4f6',
          },
          {
            id: 's2-l7-2',
            fen: '5k2/ppp4p/5Np1/7q/8/8/PPP2PPP/4R1K1 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Trước đòn chiếu đôi, Vua Đen bắt buộc phải chạy sang [f8] mà không kịp cứu Hậu, bạn sẽ làm gì tiếp theo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['f6h5'],
            hintPieceVi: 'Hãy dùng Mã [f6]!',
            hintVi: 'Dùng Mã [f6] nhảy sang ăn gọn Hậu Đen đang đứng ở [h5]!',
            successFeedbackVi:
              'Hoàn hảo! Bạn đã nắm trọn 7 đòn chiến thuật Chặng 2 — hãy đấu Bot 900 Elo!',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hậu Đen bên cánh phải đã hoàn toàn không có cách nào thoát khỏi tầm bắt.',
            highlightSquares: ['f6', 'h5'],
            arrowUci: 'f6h5',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 3: 950 → 1150 Elo — Phối hợp đòn đánh & Phá vỡ phòng tuyến
  // =========================================================================
  {
    id: 'stage-3',
    order: 3,
    titleVi: 'Chặng 3: Phối Hợp Chiến Thuật & Phá Vỡ Phòng Tuyến',
    eloRangeLabel: '950 → 1150 Elo',
    minElo: 950,
    maxElo: 1150,
    badgeIcon: '🧩',
    descriptionVi:
      'Nâng tầm phối hợp liên hoàn: Tiêu diệt quân bảo vệ, đánh lạc hướng, thu hút Vua, cắt đường giữ, cối xay gió, vây bắt quân và chiếu trung gian.',
    accentColor: '#9b59b6',
    sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3',
    conceptTags: ['Dẹp quân bảo vệ', 'Đánh lạc hướng', 'Chiếu trung gian'],
    boss: {
      id: 'boss-stage-3',
      nameVi: 'Bot Bậc Thầy Phối Hợp',
      elo: 1100,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 3',
      introSpeechVi:
        'Bot 1100 Elo giữ quân rất chặt. Hãy dùng đòn dẹp quân bảo vệ, đánh lạc hướng và chiếu trung gian để thắng nhé!',
      victorySpeechVi:
        'Tuyệt đỉnh! Bạn đã vượt qua Bot 1100 Elo và mở khóa Chặng 4 Khai cuộc Quốc tế!',
      xpReward: 200,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's3-l1',
        stageId: 'stage-3',
        order: 1,
        titleVi: 'Ải 1: Tiêu Diệt Quân Bảo Vệ',
        subtitleVi: 'Đổi bỏ chốt bảo vệ duy nhất trước khi ăn trọn quân không còn ai giữ',
        durationMinutes: 3,
        xpReward: 85,
        isFree: true,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Dẹp quân bảo vệ',
        conceptTags: ['Dẹp quân bảo vệ', 'Phối hợp 2 nước'],
        steps: [
          {
            id: 's3-l1-1',
            fen: '6k1/3r1ppp/5n2/6B1/8/7P/5PP1/3R2K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe Đen [d7] đang nằm trong tầm ngắm của Xe [d1] nhưng còn Mã [f6] bảo vệ, bạn sẽ xử lý mắt xích phòng thủ này thế nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['g5f6'],
            opponentReplyUci: 'g7f6',
            hintPieceVi: 'Hãy dùng Tượng [g5]!',
            hintVi:
              'Đưa Tượng [g5] ăn thẳng Mã [f6] để tiêu diệt quân bảo vệ duy nhất của Xe Đen [d7]!',
            successFeedbackVi:
              'Chính xác! Tốt Đen ăn lại [f6], để lại Xe [d7] hoàn toàn mất người bảo vệ.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Nếu ăn Xe [d7] ngay sẽ bị lỗ quân, hãy loại bỏ quân Đen đang canh giữ ô [d7] trước.',
            highlightSquares: ['g5', 'f6', 'd7'],
            arrowUci: 'g5f6',
          },
          {
            id: 's3-l1-2',
            fen: '6k1/3r1p1p/5p2/8/8/7P/5PP1/3R2K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Tốt Đen vừa ăn lại ở [f6] khiến quân Xe trên cột d không còn ai che chở, bạn sẽ đi nước nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d1d7'],
            hintPieceVi: 'Hãy dùng Xe [d1]!',
            hintVi: 'Đưa Xe từ [d1] lao thẳng lên ăn trọn Xe Đen không còn bảo vệ ở [d7]!',
            successFeedbackVi:
              'Hoàn hảo! Bạn đổi Tượng lấy Mã rồi thắng trọn thêm một quân Xe.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Chốt giữ duy nhất đã biến mất, hãy thu hoạch ngay quân nặng của Đen trên cột d.',
            highlightSquares: ['d1', 'd7'],
            arrowUci: 'd1d7',
          },
        ],
      },
      {
        id: 's3-l2',
        stageId: 'stage-3',
        order: 2,
        titleVi: 'Ải 2: Đánh Lạc Hướng Quân Canh Hàng Cuối',
        subtitleVi: 'Thí Hậu kéo Xe Đen rời chốt canh rồi đưa Xe dưới lên chiếu hết',
        durationMinutes: 3,
        xpReward: 95,
        isFree: true,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Đánh lạc hướng',
        conceptTags: ['Đánh lạc hướng', 'Chiếu hết hàng cuối'],
        steps: [
          {
            id: 's3-l2-1',
            fen: '2r3k1/5ppp/1q6/8/4Q3/7P/5PP1/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [g8] bị kẹt ở hàng cuối và chỉ có duy nhất Xe [c8] canh gác trước sức ép từ Hậu [e4] cùng Xe [e1], bạn sẽ phá chốt canh này thế nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['e4e8'],
            opponentReplyUci: 'c8e8',
            hintPieceVi: 'Hãy dùng Hậu [e4]!',
            hintVi:
              'Thí Hậu từ [e4] lao lên [e8] chiếu Vua để đánh lạc hướng Xe [c8] vào tầm ăn của Xe [e1]!',
            successFeedbackVi:
              'Tuyệt đẹp! Xe Đen [c8] buộc phải ăn Hậu ở [e8] và lọt thẳng vào tầm ngắm của Xe [e1].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hàng ngang số 8 của Đen bị quá tải, hãy mạnh dạn thí quân trên cột e để lôi Xe [c8] rời vị trí.',
            highlightSquares: ['e4', 'e8', 'e1', 'c8'],
            arrowUci: 'e4e8',
          },
          {
            id: 's3-l2-2',
            fen: '4r1k1/5ppp/1q6/8/8/7P/5PP1/4R1K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Xe Đen vừa bị hút sang cột e trên hàng ngang cuối và không còn quân nào hỗ trợ, đâu là nước chiếu hết?',
            coachMood: 'celebrate',
            expectedMovesUci: ['e1e8'],
            hintPieceVi: 'Hãy dùng Xe [e1]!',
            hintVi: 'Đưa Xe [e1] lao thẳng lên ăn Xe Đen ở [e8] để chiếu hết Vua Đen [g8]!',
            successFeedbackVi:
              'Chiếu hết mãn nhãn! Một pha thí Hậu đánh lạc hướng hàng ngang cuối cực sắc.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hàng ngang cuối của Vua Đen [g8] đã hoàn toàn sụp đổ trên cột mở e.',
            highlightSquares: ['e1', 'e8', 'g8'],
            arrowUci: 'e1e8',
          },
        ],
      },
      {
        id: 's3-l3',
        stageId: 'stage-3',
        order: 3,
        titleVi: 'Ải 3: Thí Quân Thu Hút Vua Vào Bẫy Chĩa Đôi',
        subtitleVi: 'Thí Xe kéo Vua Đen bước đúng vào ô chĩa đôi của Mã để bắt gọn Hậu',
        durationMinutes: 4,
        xpReward: 95,
        isFree: false,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Đòn thu hút',
        conceptTags: ['Thu hút Vua', 'Thí Xe bắt Hậu'],
        steps: [
          {
            id: 's3-l3-1',
            fen: '5k2/5ppp/q7/3N4/8/8/5PPP/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Mã [d5] đang chực chờ tung đòn chĩa đôi bắt Hậu [a6] nếu dụ được Vua Đen [f8] bước sang bên trái, bạn sẽ tạo bẫy thu hút thế nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['e1e8'],
            opponentReplyUci: 'f8e8',
            hintPieceVi: 'Hãy dùng Xe [e1]!',
            hintVi:
              'Thí Xe từ [e1] lên [e8] chiếu Vua, buộc Vua Đen [f8] phải ăn sang đúng ô bị Mã chĩa đôi!',
            successFeedbackVi:
              'Rất sắc! Vua Đen không còn đường nào khác ngoài việc ăn Xe và bước vào ô [e8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước thí quân chiếu buộc Vua Đen [f8] phải bước vào tầm chĩa đôi với Hậu [a6].',
            highlightSquares: ['e1', 'e8', 'f8', 'a6'],
            arrowUci: 'e1e8',
          },
          {
            id: 's3-l3-2',
            fen: '4k3/5ppp/q7/3N4/8/8/5PPP/6K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen đã dính bẫy bước vào [e8] cùng tầm nhảy với Hậu [a6], bạn sẽ đi nước nào để thu hoạch Hậu Đen?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d5c7'],
            hintPieceVi: 'Hãy dùng Mã [d5]!',
            hintVi:
              'Nhảy Mã từ [d5] vào [c7] để cùng lúc chiếu Vua [e8] và bắt gọn Hậu Đen [a6]!',
            successFeedbackVi:
              'Quá cao tay! Bạn thí Xe 5 điểm để bắt gọn Hậu 9 điểm nhờ đòn thu hút Vua.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Vua [e8] và Hậu [a6] đã nằm đúng vị trí hoàn hảo của một cú nhảy chữ L tấn công kép.',
            highlightSquares: ['d5', 'c7', 'e8', 'a6'],
            arrowUci: 'd5c7',
          },
        ],
      },
      {
        id: 's3-l4',
        stageId: 'stage-3',
        order: 4,
        titleVi: 'Ải 4: Đòn Cắt Đứt Đường Bảo Vệ',
        subtitleVi: 'Đặt Mã vào đúng giao điểm để khóa đường phòng thủ của cả Xe lẫn Tượng',
        durationMinutes: 4,
        xpReward: 100,
        isFree: false,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Cắt đường bảo vệ',
        conceptTags: ['Cắt đường bảo vệ', 'Khóa giao điểm'],
        steps: [
          {
            id: 's3-l4-1',
            fen: '6k1/5ppp/1Q6/3rN3/b7/7P/5PP1/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Xe Đen [d5] canh ô chiếu hết [d8] còn Tượng [a4] canh ô chiếu hết [e8], bạn sẽ làm thế nào để cắt đứt cả hai tuyến phòng thủ cùng lúc?',
            coachMood: 'thinking',
            expectedMovesUci: ['e5d7'],
            hintPieceVi: 'Hãy dùng Mã [e5]!',
            hintVi:
              'Nhảy Mã từ [e5] vào giao điểm [d7] để bịt cùng lúc đường canh của Xe [d5] lẫn Tượng [a4]!',
            successFeedbackVi:
              'Nước cờ tuyệt diệu! Đen lấy Xe ăn Mã thì hở [e8], lấy Tượng ăn Mã thì hở [d8] bị chiếu hết!',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm ô giao nhau giữa cột dọc của Xe [d5] và đường chéo của Tượng [a4] để đặt quân chắn vào đó.',
            highlightSquares: ['e5', 'd7', 'd5', 'a4'],
            arrowUci: 'e5d7',
          },
        ],
      },
      {
        id: 's3-l5',
        stageId: 'stage-3',
        order: 5,
        titleVi: 'Ải 5: Đòn Cối Xay Gió Chiếu Mở Liên Hoàn',
        subtitleVi: 'Dùng tia chiếu mở của Tượng [f6] để Xe càn quét hàng ngang số 7 bắt Hậu',
        durationMinutes: 4,
        xpReward: 100,
        isFree: false,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Cối xay gió chiếu mở',
        conceptTags: ['Cối xay gió', 'Chiếu mở bắt Hậu'],
        steps: [
          {
            id: 's3-l5-1',
            fen: '7k/pq3pR1/4pB1p/8/8/8/5PPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Tượng [f6] đang ngắm Vua [h8] qua lưng Xe [g7], bạn sẽ làm gì tiếp theo?',
            coachMood: 'thinking',
            expectedMovesUci: ['g7f7'],
            opponentReplyUci: 'h8g8',
            hintPieceVi: 'Hãy dùng Xe [g7]!',
            hintVi: 'Dùng Xe [g7] ăn Tốt [f7] tung chiếu mở và thông đường tới Hậu [b7]!',
            successFeedbackVi:
              'Tuyệt vời! Vua Đen [h8] bị Tượng [f6] chiếu nên phải chạy sang [g8], không kịp cứu Hậu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm cách mở đường cho Tượng [f6] chiếu Vua đồng thời dọn đường bắt Hậu [b7].',
            highlightSquares: ['g7', 'f7', 'f6', 'b7'],
            arrowUci: 'g7f7',
          },
          {
            id: 's3-l5-2',
            fen: '6k1/pq3R2/4pB1p/8/8/8/5PPP/6K1 w - - 1 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen vừa chạy sang [g8] sau đòn chiếu mở và hàng ngang số 7 đã thông suốt, bạn sẽ làm gì tiếp theo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['f7b7'],
            hintPieceVi: 'Hãy dùng Xe [f7]!',
            hintVi: 'Đưa Xe từ [f7] càn quét ngang sang [b7] ăn gọn Hậu Đen!',
            successFeedbackVi:
              'Quá uy lực! Đòn cối xay gió chiếu mở khiến đối phương chỉ biết chạy Vua chịu trận.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hàng ngang số 7 đã mở thông hoàn toàn về phía Hậu Đen bên cánh trái.',
            highlightSquares: ['f7', 'b7'],
            arrowUci: 'f7b7',
          },
        ],
      },
      {
        id: 's3-l6',
        stageId: 'stage-3',
        order: 6,
        titleVi: 'Ải 6: Dùng Tốt Vây Bắt Chết Tượng',
        subtitleVi: 'Đẩy hàng Tốt khép kín toàn bộ đường rút lui của Tượng đối phương',
        durationMinutes: 3,
        xpReward: 90,
        isFree: false,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Vây bắt quân',
        conceptTags: ['Vây bắt quân', 'Tốt khóa Tượng'],
        steps: [
          {
            id: 's3-l6-1',
            fen: 'r2qkbnr/3b1ppp/p2p4/1ppQ4/4P3/1B6/PPP2PPP/RNB1K2R b KQkq - 5 11',
            orientation: 'black',
            instructionVi:
              'Bạn cầm quân Đen: Tượng Trắng [b3] đã bị các Tốt [a6], [b5], [d6] bịt kín đường lùi, bạn sẽ đi nước nào để vây bắt chết quân Tượng này?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c5c4'],
            hintPieceVi: 'Hãy dùng Tốt [c5]!',
            hintVi:
              'Đẩy Tốt Đen từ [c5] tiến xuống [c4] để nhốt chặt và bắt chết Tượng Trắng [b3]!',
            successFeedbackVi:
              'Chính xác! Tượng Trắng [b3] đã bị hàng Tốt Đen vây kín không còn ô thoát nào.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Tượng Trắng [b3] không còn ô thoát nào phía sau, hãy khép nốt vòng vây bằng hàng Tốt cánh Hậu.',
            highlightSquares: ['c5', 'c4', 'b3', 'b5'],
            arrowUci: 'c5c4',
          },
        ],
      },
      {
        id: 's3-l7',
        stageId: 'stage-3',
        order: 7,
        titleVi: 'Ải 7: Nước Chiếu Trung Gian Xen Giữa',
        subtitleVi: 'Xen một nước chiếu bất ngờ trước khi ăn Hậu để lời nguyên một Hậu',
        durationMinutes: 4,
        xpReward: 100,
        isFree: false,
        sourceRef: 'Giáo trình Phối Hợp Đòn Đánh — Cấp 3 · Chiếu trung gian',
        conceptTags: ['Chiếu trung gian', 'Xen nước bắt Hậu'],
        steps: [
          {
            id: 's3-l7-1',
            fen: '3r2k1/5ppp/8/3q4/8/3Q3P/5PP1/4R1K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Hậu Trắng [d3] đang đối mặt Hậu Đen [d5] có Xe [d8] bảo vệ, thay vì đổi Hậu ngang điểm thì bạn sẽ xen nước chiếu trung gian nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['e1e8'],
            opponentReplyUci: 'd8e8',
            hintPieceVi: 'Hãy dùng Xe [e1]!',
            hintVi:
              'Đưa Xe từ [e1] lao lên [e8] chiếu Vua trước, buộc Xe Đen [d8] phải bỏ mặc Hậu [d5]!',
            successFeedbackVi:
              'Sắc bén! Xe Đen [d8] buộc phải sang [e8] ăn Xe, bỏ rơi Hậu [d5] không ai giữ.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Nếu ăn Hậu [d5] ngay thì Xe [d8] sẽ ăn lại, hãy tung một nước chiếu ở hàng cuối trước.',
            highlightSquares: ['e1', 'e8', 'd8', 'd5'],
            arrowUci: 'e1e8',
          },
          {
            id: 's3-l7-2',
            fen: '4r1k1/5ppp/8/3q4/8/3Q3P/5PP1/6K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Xe Đen đã phải chạy sang cột e để đỡ nước chiếu hàng cuối và bỏ rơi quân chủ lực ở trung tâm, bạn sẽ kết thúc đòn phối hợp thế nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d3d5'],
            hintPieceVi: 'Hãy dùng Hậu [d3]!',
            hintVi:
              'Đưa Hậu từ [d3] tiến lên ăn trọn Hậu Đen không còn ai bảo vệ ở [d5]!',
            successFeedbackVi:
              'Xuất sắc! Nhờ xen nước chiếu trung gian, pha đổi Hậu ngang điểm đã thành thắng lớn!',
            wrongMoveFeedbackVi:
              'Chưa đúng! Quân lớn nhất của Đen ở trung tâm đã hoàn toàn mất chốt bảo vệ sau nước chiếu trung gian.',
            highlightSquares: ['d3', 'd5'],
            arrowUci: 'd3d5',
          },
        ],
      },
    ],
  },
];
