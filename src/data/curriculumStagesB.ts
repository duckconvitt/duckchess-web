import type { StageMetadata } from '@/shared/types';

export const CURRICULUM_STAGES_B: StageMetadata[] = [
  // =========================================================================
  // CHẶNG 4: 1150 → 1350 Elo — Hệ Thống Khai Cuộc Thực Chiến
  // =========================================================================
  {
    id: 'stage-4',
    order: 4,
    titleVi: 'Chặng 4: Hệ Thống Khai Cuộc Thực Chiến',
    eloRangeLabel: '1150 → 1350 Elo',
    minElo: 1150,
    maxElo: 1350,
    badgeIcon: '📖',
    descriptionVi:
      'Làm chủ các thế khai cuộc bài bản cho cả Trắng và Đen: Khai cuộc Ý, Tây Ban Nha, Bẫy giữ Tốt cánh Hậu, Hệ thống Tượng f4 và các đòn phòng thủ phản công.',
    accentColor: '#1BACA6',
    sourceRef: 'Giáo trình Khai Cuộc Thực Chiến',
    conceptTags: ['Khai cuộc bài bản', 'Kiểm soát trung tâm', 'Phản công chủ động'],
    boss: {
      id: 'boss-stage-4',
      nameVi: 'Bot Cao Thủ Khai Cuộc',
      elo: 1300,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 4',
      introSpeechVi:
        'Hãy vận dụng các nguyên tắc phát triển quân và phản công trung tâm vừa học để vượt qua Bot 1300 Elo nhé!',
      victorySpeechVi:
        'Xuất sắc! Bạn đã đánh bại Bot 1300 Elo bằng khai cuộc bài bản — Chặng 5 Tuyệt Kỹ Chiếu Hết đang chờ!',
      xpReward: 220,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's4-l1',
        stageId: 'stage-4',
        order: 1,
        titleVi: 'Ải 1: Khai Cuộc Ý — Tượng c4 & Đẩy Tốt c3-d4',
        subtitleVi: 'Đưa Tượng ngắm vào ô yếu f7 rồi chuẩn bị xây cặp Tốt trung tâm vững chắc',
        durationMinutes: 3,
        xpReward: 90,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Khai cuộc Ý',
        conceptTags: ['Khai cuộc Ý', 'Trung tâm c3-d4'],
        steps: [
          {
            id: 's4-l1-1',
            fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
            orientation: 'white',
            instructionVi:
              'Trong Khai cuộc Ý, Trắng muốn phát triển Tượng nhắm thẳng vào điểm yếu [f7] của Đen. Bạn sẽ đi nước nào?',
            coachMood: 'happy',
            expectedMovesUci: ['f1c4'],
            opponentReplyUci: 'f8c5',
            hintPieceVi: 'Hãy dùng Tượng [f1]!',
            hintVi:
              'Đưa Tượng [f1] phát triển lên [c4] kiểm soát trung tâm và ngắm thẳng vào điểm yếu [f7]!',
            successFeedbackVi:
              'Chuẩn xác! Đen cũng đưa Tượng lên [c5] để giữ thế cân bằng ở trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy phát triển quân Tượng cánh Vua nhắm thẳng vào điểm yếu [f7] của Đen.',
            highlightSquares: ['f1', 'c4', 'f7'],
            arrowUci: 'f1c4',
          },
          {
            id: 's4-l1-2',
            fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
            orientation: 'white',
            instructionVi:
              'Để chuẩn bị chiếm trọn trung tâm ở ô [d4] nước sau mà vẫn có Tốt yểm trợ, Trắng nên xây bàn đạp bằng nước nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c2c3'],
            hintPieceVi: 'Hãy dùng Tốt [c2]!',
            hintVi:
              'Đẩy Tốt [c2] lên [c3] làm bàn đạp vững chắc yểm trợ nước dâng Tốt chiếm trung tâm [d4]!',
            successFeedbackVi:
              'Rất bài bản! Kế hoạch đẩy Tốt [c3] rồi [d4] giúp Trắng làm chủ hoàn toàn khu vực trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa chuẩn! Hãy tạo bàn đạp Tốt ở cột [c] trước để nước sau chiếm lĩnh ô [d4] thật vững chắc.',
            highlightSquares: ['c2', 'c3', 'd4'],
            arrowUci: 'c2c3',
          },
        ],
      },
      {
        id: 's4-l2',
        stageId: 'stage-4',
        order: 2,
        titleVi: 'Ải 2: Khai Cuộc Tây Ban Nha — Tượng b5 Ép Mã c6',
        subtitleVi: 'Đưa Tượng lên b5 gây sức ép lên quân Mã đang bảo vệ Tốt trung tâm e5',
        durationMinutes: 3,
        xpReward: 90,
        isFree: true,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Khai cuộc Tây Ban Nha',
        conceptTags: ['Khai cuộc Tây Ban Nha', 'Gây sức ép trung tâm'],
        steps: [
          {
            id: 's4-l2-1',
            fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
            orientation: 'white',
            instructionVi:
              'Trong Khai cuộc Tây Ban Nha, Trắng muốn phát triển Tượng gây sức ép trực tiếp lên Mã [c6] đang giữ Tốt [e5]. Bạn chọn nước nào?',
            coachMood: 'happy',
            expectedMovesUci: ['f1b5'],
            opponentReplyUci: 'a7a6',
            hintPieceVi: 'Hãy dùng Tượng [f1]!',
            hintVi:
              'Đưa Tượng [f1] tiến lên [b5] uy hiếp trực tiếp Mã [c6] đang bảo vệ Tốt trung tâm [e5]!',
            successFeedbackVi:
              'Chính xác! Đen đẩy Tốt [a7] xuống [a6] để tra hỏi hướng rút lui của Tượng Trắng.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy phát triển Tượng cánh Vua vượt qua trung tâm để gây sức ép trực tiếp lên Mã [c6].',
            highlightSquares: ['f1', 'b5', 'c6', 'e5'],
            arrowUci: 'f1b5',
          },
        ],
      },
      {
        id: 's4-l3',
        stageId: 'stage-4',
        order: 3,
        titleVi: 'Ải 3: Bẫy Tham Giữ Tốt Cánh Hậu (d4 - c4)',
        subtitleVi: 'Phá vỡ chuỗi Tốt bảo vệ c4 của Đen để mở đường chéo bắt gọn Xe góc bàn',
        durationMinutes: 4,
        xpReward: 105,
        isFree: false,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Bẫy giữ Tốt cánh Hậu',
        conceptTags: ['Phá chuỗi Tốt', 'Bẫy bắt Xe góc'],
        steps: [
          {
            id: 's4-l3-1',
            fen: 'rnbqkbnr/p1p1pppp/8/1p6/2pP4/4P3/PP3PPP/RNBQKBNR w KQkq - 0 4',
            orientation: 'white',
            instructionVi:
              'Đen vừa tham giữ Tốt [c4] bằng Tốt [b5]. Bạn sẽ đi nước nào để công kích ngay vào chân chuỗi Tốt [b5] của Đen?',
            coachMood: 'thinking',
            expectedMovesUci: ['a2a4'],
            opponentReplyUci: 'c7c6',
            hintPieceVi: 'Hãy dùng Tốt [a2]!',
            hintVi:
              'Đẩy Tốt [a2] lên [a4] công kích trực diện chân Tốt [b5] nhằm phá vỡ chuỗi Tốt cánh Hậu!',
            successFeedbackVi:
              'Rất hay! Đen ngoan cố đẩy Tốt [c7] xuống [c6] giữ [b5] và tự bước thẳng vào bẫy.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước Tốt biên cánh Hậu công kích thẳng vào mắt xích [b5] của Đen.',
            highlightSquares: ['a2', 'a4', 'b5'],
            arrowUci: 'a2a4',
          },
          {
            id: 's4-l3-2',
            fen: 'rnbqkbnr/p3pppp/2p5/1p6/P1pP4/4P3/1P3PPP/RNBQKBNR w KQkq - 0 5',
            orientation: 'white',
            instructionVi:
              'Đen ngoan cố giữ chuỗi Tốt bằng Tốt [c6]. Bạn sẽ đi nước nào để ép quân ở [c6] rời chỗ và mở toang đường chéo [h1-a8]?',
            coachMood: 'thinking',
            expectedMovesUci: ['a4b5'],
            opponentReplyUci: 'c6b5',
            hintPieceVi: 'Hãy dùng Tốt [a4]!',
            hintVi:
              'Dùng Tốt [a4] ăn [b5] ép Tốt [c6] ăn lại và bỏ hở hoàn toàn đường chéo dài dẫn tới Xe [a8]!',
            successFeedbackVi:
              'Chuẩn bài! Đen ăn lại [b5] và để hở hoàn toàn đường chéo dẫn thẳng tới Xe [a8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy đổi Tốt ở cánh Hậu để kéo Tốt [c6] rời khỏi đường chéo dài [h1-a8].',
            highlightSquares: ['a4', 'b5', 'a8'],
            arrowUci: 'a4b5',
          },
          {
            id: 's4-l3-3',
            fen: 'rnbqkbnr/p3pppp/8/1p6/2pP4/4P3/1P3PPP/RNBQKBNR w KQkq - 0 6',
            orientation: 'white',
            instructionVi:
              'Đường chéo lớn dẫn tới Xe Đen [a8] đã mở toang! Bạn sẽ đi nước nào để nhắm bắt ngay quân Xe đang kẹt cứng trong góc?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d1f3'],
            hintPieceVi: 'Hãy dùng Hậu [d1]!',
            hintVi:
              'Đưa Hậu [d1] lên [f3] chiếm lĩnh đường chéo dài và dọa bắt gọn Xe Đen đang kẹt ở [a8]!',
            successFeedbackVi:
              'Tuyệt đẹp! Đen không thể cứu Xe [a8] mà không mất thêm quân nhẹ ở cánh Hậu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy triển khai quân chủ lực mạnh nhất chiếm ngay đường chéo dài nhắm thẳng vào Xe [a8].',
            highlightSquares: ['d1', 'f3', 'a8'],
            arrowUci: 'd1f3',
          },
        ],
      },
      {
        id: 's4-l4',
        stageId: 'stage-4',
        order: 4,
        titleVi: 'Ải 4: Hệ Thống Tượng f4 & Kim Tự Tháp Tốt',
        subtitleVi: 'Đưa Tượng ra ngoài chuỗi Tốt sớm rồi khóa chắc trung tâm bằng Tốt e3',
        durationMinutes: 2,
        xpReward: 85,
        isFree: false,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Hệ thống Tượng f4',
        conceptTags: ['Phát triển Tượng f4', 'Kim tự tháp Tốt'],
        steps: [
          {
            id: 's4-l4-1',
            fen: 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq - 2 3',
            orientation: 'white',
            instructionVi:
              'Tượng [f4] đã đứng thoáng ngoài chuỗi Tốt. Bạn sẽ đi nước nào để củng cố vững chắc Tốt [d4] đồng thời mở lối phát triển Tượng [f1]?',
            coachMood: 'happy',
            expectedMovesUci: ['e2e3'],
            hintPieceVi: 'Hãy dùng Tốt [e2]!',
            hintVi:
              'Đẩy Tốt [e2] lên [e3] xây khung kim tự tháp bảo vệ Tốt [d4] và mở đường phát triển Tượng [f1]!',
            successFeedbackVi:
              'Hoàn hảo! Khung Tốt hình kim tự tháp giúp Trắng có thế trận vô cùng vững chắc và dễ triển khai.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy củng cố chân Tốt trung tâm [d4] để hoàn thiện cấu trúc kim tự tháp vững chắc.',
            highlightSquares: ['e2', 'e3', 'd4', 'f4'],
            arrowUci: 'e2e3',
          },
        ],
      },
      {
        id: 's4-l5',
        stageId: 'stage-4',
        order: 5,
        titleVi: 'Ải 5: Phòng Thủ Phản Công Bằng Tốt c5',
        subtitleVi: 'Dùng Tốt cột c đổi lấy Tốt cột d để chiếm ưu thế trung tâm và mở cột phản công',
        durationMinutes: 4,
        xpReward: 105,
        isFree: false,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Phản công bằng Tốt c5',
        conceptTags: ['Phản công bằng Tốt c5', 'Đổi Tốt cánh lấy trung tâm'],
        steps: [
          {
            id: 's4-l5-1',
            fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            orientation: 'black',
            instructionVi:
              'Trắng vừa mở Tốt trung tâm [e4]. Cầm Đen, bạn sẽ đi nước Tốt cánh Hậu nào lên hai ô để kiểm soát ô [d4] và phản công bất đối xứng?',
            coachMood: 'happy',
            expectedMovesUci: ['c7c5'],
            opponentReplyUci: 'g1f3',
            hintPieceVi: 'Hãy dùng Tốt [c7]!',
            hintVi:
              'Đẩy Tốt [c7] xuống [c5] kiểm soát ngay ô trung tâm [d4] và tạo thế phản công chủ động từ cánh Hậu!',
            successFeedbackVi:
              'Rất tốt! Trắng nhảy Mã lên [f3] để chuẩn bị đẩy tiếp Tốt mở trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy mở Tốt cột [c] lên hai ô để kiểm soát ô [d4] và tranh chấp trung tâm từ cánh Hậu.',
            highlightSquares: ['c7', 'c5', 'd4'],
            arrowUci: 'c7c5',
          },
          {
            id: 's4-l5-2',
            fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
            orientation: 'black',
            instructionVi:
              'Để kiểm soát chắc ô trung tâm [e5] và mở đường phát triển Tượng [c8] mà vẫn giữ thế trận linh hoạt, Đen nên đi nước nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['d7d6'],
            opponentReplyUci: 'd2d4',
            hintPieceVi: 'Hãy dùng Tốt [d7]!',
            hintVi:
              'Đẩy Tốt [d7] xuống [d6] kiểm soát chặt ô [e5] và mở đường chéo phát triển Tượng [c8]!',
            successFeedbackVi:
              'Chuẩn bài! Trắng lập tức đẩy Tốt lên [d4] để mở cuộc đấu ở trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy mở nhẹ Tốt cột [d] một bước để kiểm soát ô [e5] và giải phóng đường chéo của Tượng [c8].',
            highlightSquares: ['d7', 'd6'],
            arrowUci: 'd7d6',
          },
          {
            id: 's4-l5-3',
            fen: 'rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3',
            orientation: 'black',
            instructionVi:
              'Trắng vừa mở cuộc đấu Tốt ở trung tâm tại [d4]. Đen nên đi nước nào để đổi Tốt cánh, chiếm ưu thế trung tâm và mở thông cột [c]?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c5d4'],
            hintPieceVi: 'Hãy dùng Tốt [c5]!',
            hintVi:
              'Dùng Tốt cánh [c5] ăn ngay Tốt trung tâm [d4] để chiếm ưu thế số lượng Tốt trung tâm và mở cột [c]!',
            successFeedbackVi:
              'Xuất sắc! Đen vừa đổi được Tốt cánh lấy Tốt trung tâm vừa có cột [c] thông thoáng để phản công.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy đổi ngay Tốt cánh cột [c] lấy Tốt trung tâm [d4] để mở đường phản công.',
            highlightSquares: ['c5', 'd4'],
            arrowUci: 'c5d4',
          },
        ],
      },
      {
        id: 's4-l6',
        stageId: 'stage-4',
        order: 6,
        titleVi: 'Ải 6: Phòng Thủ Vững Chắc c6 - d5 & Mở Tượng',
        subtitleVi: 'Dùng Tốt c6 yểm trợ nước đẩy d5 rồi đưa Tượng c8 thoát ra ngoài chuỗi Tốt',
        durationMinutes: 3,
        xpReward: 95,
        isFree: false,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Phòng thủ c6-d5',
        conceptTags: ['Trung tâm c6-d5', 'Mở Tượng ô sáng'],
        steps: [
          {
            id: 's4-l6-1',
            fen: 'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2',
            orientation: 'black',
            instructionVi:
              'Đã có Tốt [c6] làm điểm tựa vững chắc, Đen nên đi nước nào để lập tức thách thức trực diện cặp Tốt trung tâm của Trắng?',
            coachMood: 'happy',
            expectedMovesUci: ['d7d5'],
            opponentReplyUci: 'e4e5',
            hintPieceVi: 'Hãy dùng Tốt [d7]!',
            hintVi:
              'Đẩy Tốt [d7] xuống [d5] dưới sự bảo vệ của Tốt [c6] để tranh chấp sòng phẳng khu vực trung tâm!',
            successFeedbackVi:
              'Chính xác! Trắng đẩy Tốt lên [e5] nhằm lấn thêm không gian ở trung tâm.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tận dụng sự yểm trợ của Tốt [c6] để dâng Tốt cột [d] lên hai ô tranh chấp trung tâm.',
            highlightSquares: ['d7', 'd5', 'c6'],
            arrowUci: 'd7d5',
          },
          {
            id: 's4-l6-2',
            fen: 'rnbqkbnr/pp2pppp/2p5/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3',
            orientation: 'black',
            instructionVi:
              'Trước khi khép kín cấu trúc Tốt ở ô [e6], Đen cần đi nước nào để Tượng ô sáng [c8] thoát ra ngoài chuỗi Tốt và không bị tù túng?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c8f5'],
            hintPieceVi: 'Hãy dùng Tượng [c8]!',
            hintVi:
              'Đưa Tượng ô sáng [c8] ra ngoài chuỗi Tốt tại [f5] kiểm soát đường chéo thoáng trước khi chơi Tốt [e6]!',
            successFeedbackVi:
              'Tuyệt vời! Tượng [f5] đứng thoáng ngoài chuỗi Tốt giúp thế trận phòng thủ của Đen cực kỳ vững chắc.',
            wrongMoveFeedbackVi:
              'Khoan đóng kín ô [e6] làm kẹt Tượng! Hãy phát triển Tượng ô sáng ra ngoài chuỗi Tốt trên đường chéo thoáng trước.',
            highlightSquares: ['c8', 'f5'],
            arrowUci: 'c8f5',
          },
        ],
      },
      {
        id: 's4-l7',
        stageId: 'stage-4',
        order: 7,
        titleVi: 'Ải 7: Phá Đòn Đánh Ô f7 Trong Phòng Thủ Hai Mã',
        subtitleVi: 'Chặn đường chéo của Tượng c4 bằng Tốt d5 rồi nhảy Mã a5 giành lại thế chủ động',
        durationMinutes: 4,
        xpReward: 105,
        isFree: false,
        sourceRef: 'Giáo trình Khai Cuộc Thực Chiến · Phá đòn đánh ô f7',
        conceptTags: ['Bảo vệ ô f7', 'Phản công Mã a5'],
        steps: [
          {
            id: 's4-l7-1',
            fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
            orientation: 'black',
            instructionVi:
              'Mã [g5] và Tượng [c4] của Trắng đang phối hợp dọa đánh úp điểm yếu [f7] bắt đôi Hậu và Xe! Đen nên đi nước nào để cắt đứt ngay đường chéo nguy hiểm này?',
            coachMood: 'warning',
            expectedMovesUci: ['d7d5'],
            opponentReplyUci: 'e4d5',
            hintPieceVi: 'Hãy dùng Tốt [d7]!',
            hintVi:
              'Đẩy Tốt [d7] xuống [d5] chắn ngang đường chéo của Tượng [c4] và bảo vệ kịp thời điểm yếu [f7]!',
            successFeedbackVi:
              'Chuẩn xác! Trắng buộc phải lấy Tốt [e4] ăn [d5] để mở lại đường ngắm của Tượng.',
            wrongMoveFeedbackVi:
              'Nguy hiểm! Hãy dựng ngay rào chắn ở trung tâm để bịt kín đường chéo tấn công của Tượng [c4] vào [f7].',
            highlightSquares: ['d7', 'd5', 'c4', 'f7'],
            arrowUci: 'd7d5',
          },
          {
            id: 's4-l7-2',
            fen: 'r1bqkb1r/ppp2ppp/2n2n2/3Pp1N1/2B5/8/PPPP1PPP/RNBQK2R b KQkq - 0 5',
            orientation: 'black',
            instructionVi:
              'Ăn lại vào [d5] ngay sẽ sập bẫy đòn thí ở [f7]! Đen nên đi nước phản công nào ở cánh Hậu để đánh bật Tượng chủ lực [c4] của Trắng?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c6a5'],
            hintPieceVi: 'Hãy dùng Mã [c6]!',
            hintVi:
              'Nhảy Mã [c6] sang [a5] tấn công trực tiếp Tượng [c4], phá tan đợt công kích của Trắng và giành lại chủ động!',
            successFeedbackVi:
              'Rất tỉnh táo! Nước Mã [a5] đánh bật Tượng chủ lực của Trắng và giúp Đen giành lại quyền chủ động.',
            wrongMoveFeedbackVi:
              'Cẩn thận bẫy thí quân ở [f7]! Thay vì ăn lại [d5], hãy phản công ngay vào quân Tượng nguy hiểm ở [c4].',
            highlightSquares: ['c6', 'a5', 'c4'],
            arrowUci: 'c6a5',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 5: 1350 → 1500 Elo — Tuyệt Kỹ Chiếu Hết Thực Chiến
  // =========================================================================
  {
    id: 'stage-5',
    order: 5,
    titleVi: 'Chặng 5: Tuyệt Kỹ Chiếu Hết Thực Chiến',
    eloRangeLabel: '1350 → 1500 Elo',
    minElo: 1350,
    maxElo: 1500,
    badgeIcon: '🔥',
    descriptionVi:
      'Rèn phản xạ dứt điểm sắc bén với 7 đòn sát cuộc kinh điển: chiếu hết nghẹt góc bàn, phối hợp Xe và Mã, thí Hậu mở đường và thí Tượng phá thành.',
    accentColor: '#FA412D',
    sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết',
    conceptTags: ['Đòn chiếu hết', 'Thí Hậu mở đường', 'Phá thành Vua'],
    boss: {
      id: 'boss-stage-5',
      nameVi: 'Bot Cao Thủ Công Thành',
      elo: 1450,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 5',
      introSpeechVi:
        'Bot 1450 Elo tấn công Vua rất sắc bén. Hãy giữ vững phòng tuyến và tung đòn chiếu hết thật chuẩn xác!',
      victorySpeechVi:
        'Tuyệt vời! Bạn đã hạ gục Bot 1450 Elo bằng kỹ năng sát cuộc sắc bén — sẵn sàng bước vào Chặng 6 Chiến Lược Trung Cuộc!',
      xpReward: 250,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's5-l1',
        stageId: 'stage-5',
        order: 1,
        titleVi: 'Ải 1: Chiếu Hết Nghẹt Góc Bàn Cờ (3 Nước)',
        subtitleVi: 'Chiếu đôi ép Vua vào góc, thí Hậu bịt lối thoát rồi dùng Mã chiếu hết nghẹt',
        durationMinutes: 5,
        xpReward: 130,
        isFree: true,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Chiếu hết nghẹt',
        conceptTags: ['Chiếu hết nghẹt', 'Chiếu đôi', 'Thí Hậu 3 nước'],
        steps: [
          {
            id: 's5-l1-1',
            fen: '5rk1/5Npp/8/3Q4/8/8/5PPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Hậu [d5] đang nhắm thẳng đường chéo vào Vua Đen [g8]. Bạn sẽ đi nước nào để tung đòn chiếu đôi, ép Vua Đen phải lùi vào góc [h8]?',
            coachMood: 'thinking',
            expectedMovesUci: ['f7h6'],
            opponentReplyUci: 'g8h8',
            hintPieceVi: 'Hãy dùng Mã [f7]!',
            hintVi:
              'Nhảy Mã [f7] sang [h6] mở đường Hậu [d5] tung đòn chiếu đôi, buộc Vua Đen phải lùi vào góc [h8]!',
            successFeedbackVi:
              'Chính xác! Vì bị cả Mã lẫn Hậu chiếu cùng lúc, Vua Đen buộc phải lùi vào góc [h8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước chiếu mở tạo đòn chiếu đôi cùng Hậu [d5] để ép Vua Đen lùi vào góc [h8].',
            highlightSquares: ['f7', 'h6', 'd5', 'g8'],
            arrowUci: 'f7h6',
          },
          {
            id: 's5-l1-2',
            fen: '5r1k/6pp/7N/3Q4/8/8/5PPP/6K1 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen [h8] đang kẹt trong góc cạnh Xe [f8] và có Mã [h6] rình sẵn. Bạn sẽ đi nước nào để ép Xe Đen phải tự bịt kín ô thở cuối cùng của Vua?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d5g8'],
            opponentReplyUci: 'f8g8',
            hintPieceVi: 'Hãy dùng Hậu [d5]!',
            hintVi:
              'Đưa Hậu [d5] thí thẳng vào [g8] chiếu Vua! Nhờ Mã [h6] bảo vệ, Xe [f8] buộc phải ăn về tự nhốt kín Vua!',
            successFeedbackVi:
              'Quá đẹp mắt! Xe Đen ăn Hậu ở [g8] và tự bịt kín lối thoát duy nhất của Vua mình.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm đòn thí quân táo bạo có Mã [h6] bảo vệ để ép Xe Đen tự chặn kín lối thoát của Vua.',
            highlightSquares: ['d5', 'g8', 'h6', 'f8'],
            arrowUci: 'd5g8',
          },
          {
            id: 's5-l1-3',
            fen: '6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 3',
            orientation: 'white',
            instructionVi:
              'Vua Đen [h8] đã bị chính Xe và hai Tốt nhà vây kín không còn lối thở! Bạn sẽ đi nước nào để tung đòn chiếu hết nghẹt ngay lập tức?',
            coachMood: 'celebrate',
            expectedMovesUci: ['h6f7'],
            hintPieceVi: 'Hãy dùng Mã [h6]!',
            hintVi:
              'Nhảy Mã [h6] vào [f7] hoàn tất đòn chiếu hết nghẹt khi Vua Đen [h8] bị chính quân nhà vây kín!',
            successFeedbackVi:
              'Chiếu hết nghẹt hoàn hảo! Vua Đen không còn một ô trống nào giữa Xe và hai Tốt của chính mình.',
            wrongMoveFeedbackVi:
              'Gần xong rồi! Vua Đen [h8] không còn một ô chạy nào, hãy tung nước chiếu từ xa để dứt điểm ngay.',
            highlightSquares: ['h6', 'f7', 'h8'],
            arrowUci: 'h6f7',
          },
        ],
      },
      {
        id: 's5-l2',
        stageId: 'stage-5',
        order: 2,
        titleVi: 'Ải 2: Phối Hợp Mã & Xe Chiếu Hết Cột Biên',
        subtitleVi: 'Mã e7 khóa đường chạy ngang, thí Hậu mở cột h rồi kéo Xe sang chiếu hết',
        durationMinutes: 4,
        xpReward: 115,
        isFree: true,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Mã & Xe cột biên',
        conceptTags: ['Phối hợp Mã - Xe', 'Thí Hậu mở cột h'],
        steps: [
          {
            id: 's5-l2-1',
            fen: 'r6k/4N1pp/8/7Q/8/3R4/5PPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Mã [e7] đã khóa chặt hai ô thoát [g8] và [g6] của Vua Đen [h8]. Bạn sẽ đi nước táo bạo nào để phá toang cột biên và ép Vua Đen lộ diện?',
            coachMood: 'celebrate',
            expectedMovesUci: ['h5h7'],
            opponentReplyUci: 'h8h7',
            hintPieceVi: 'Hãy dùng Hậu [h5]!',
            hintVi:
              'Thí Hậu [h5] ăn thẳng Tốt [h7] chiếu Vua, ép Vua Đen bước ra cột biên mở đường Xe dứt điểm!',
            successFeedbackVi:
              'Rất quyết đoán! Vua Đen buộc phải ăn Hậu lên [h7] và đứng phơi mình trên cột biên.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Mã [e7] đã khóa kín đường ngang, hãy tìm đòn thí quân phá vỡ lá chắn cột biên của Vua Đen.',
            highlightSquares: ['h5', 'h7', 'e7'],
            arrowUci: 'h5h7',
          },
          {
            id: 's5-l2-2',
            fen: 'r7/4N1pk/8/8/8/3R4/5PPP/6K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen [h7] đang phơi mình trên cột biên mở toang trong khi Mã [e7] khóa hết đường lùi ngang. Bạn sẽ đi nước nào để chiếu hết ngay?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d3h3'],
            hintPieceVi: 'Hãy dùng Xe [d3]!',
            hintVi:
              'Kéo Xe [d3] ngang sang [h3] chiếu hết Vua Đen [h7] đang bị Mã [e7] khóa cứng trên cột biên!',
            successFeedbackVi:
              'Chiếu hết gọn gàng! Mã [e7], Tốt Đen [g7] và Xe [h3] đã khóa kín mọi đường sống của Vua Đen.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Cột [h] đã mở toang hoàn toàn, hãy điều quân nặng sang cột biên để chiếu hết Vua Đen.',
            highlightSquares: ['d3', 'h3', 'e7', 'h7'],
            arrowUci: 'd3h3',
          },
        ],
      },
      {
        id: 's5-l3',
        stageId: 'stage-5',
        order: 3,
        titleVi: 'Ải 3: Xe & Mã Kết Liễu Vua Góc Bàn Cờ',
        subtitleVi: 'Mã đứng chéo cách góc vừa bảo vệ Xe vừa chặn đường thoát của Vua đối phương',
        durationMinutes: 2,
        xpReward: 95,
        isFree: false,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Xe & Mã góc bàn',
        conceptTags: ['Xe & Mã góc bàn', 'Phối hợp sát cuộc'],
        steps: [
          {
            id: 's5-l3-1',
            fen: '7k/R7/5N2/8/8/8/5PPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [h8] kẹt trong góc bàn cờ và Mã [f6] đã canh giữ chặt ô thoát [g8]. Bạn sẽ đi nước phối hợp nào để chiếu hết trong một nước?',
            coachMood: 'celebrate',
            expectedMovesUci: ['a7h7'],
            hintPieceVi: 'Hãy dùng Xe [a7]!',
            hintVi:
              'Đưa Xe [a7] áp sát vào [h7] chiếu hết Vua Đen [h8] dưới sự bảo vệ hoàn hảo của Mã [f6]!',
            successFeedbackVi:
              'Chuẩn xác! Chỉ cần một Xe và một Mã phối hợp ăn ý là đủ khóa chết Vua đối phương ở góc bàn cờ.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tận dụng ô ngay sát Vua Đen [h8] đang được Mã [f6] bảo vệ để tung nước chiếu hết.',
            highlightSquares: ['a7', 'h7', 'f6', 'h8'],
            arrowUci: 'a7h7',
          },
        ],
      },
      {
        id: 's5-l4',
        stageId: 'stage-5',
        order: 4,
        titleVi: 'Ải 4: Thí Hậu Mở Hai Đường Chéo Cặp Tượng',
        subtitleVi: 'Phá hàng Tốt che chắn Vua nhập thành xa rồi dùng cặp Tượng đan chéo chiếu hết',
        durationMinutes: 4,
        xpReward: 120,
        isFree: false,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Cặp Tượng đan chéo',
        conceptTags: ['Cặp Tượng đan chéo', 'Thí Hậu phá thành'],
        steps: [
          {
            id: 's5-l4-1',
            fen: '2kr4/pp1n1ppp/2p5/3Q4/5B2/8/4BPPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Tượng [f4] đã cắt đứt đường chạy sang [b8] của Vua Đen [c8]. Bạn sẽ đi nước công phá nào để xé toạc hàng Tốt che chắn và mở nốt đường chéo còn lại?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d5c6'],
            opponentReplyUci: 'b7c6',
            hintPieceVi: 'Hãy dùng Hậu [d5]!',
            hintVi:
              'Thí Hậu [d5] ăn thẳng Tốt [c6] chiếu Vua, ép Tốt [b7] ăn lên làm lộ toang đường chéo tới Vua [c8]!',
            successFeedbackVi:
              'Xuất sắc! Tốt [b7] buộc phải ăn lên [c6], để lộ đường chéo [a6-c8] không ai che chắn.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm đòn thí quân táo bạo phá vỡ mắt xích Tốt che chắn trước mặt Vua Đen [c8].',
            highlightSquares: ['d5', 'c6', 'f4', 'e2'],
            arrowUci: 'd5c6',
          },
          {
            id: 's5-l4-2',
            fen: '2kr4/p2n1ppp/2p5/8/5B2/8/4BPPP/6K1 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Đường chéo dẫn thẳng vào Vua Đen [c8] đã mở toang bên cạnh Tượng [f4]! Bạn sẽ đi nước nào để khép lưới chiếu hết bằng cặp Tượng đan chéo?',
            coachMood: 'celebrate',
            expectedMovesUci: ['e2a6'],
            hintPieceVi: 'Hãy dùng Tượng [e2]!',
            hintVi:
              'Đưa Tượng [e2] tiến chéo lên [a6] phối hợp cùng Tượng [f4] đan chéo chiếu hết Vua Đen [c8]!',
            successFeedbackVi:
              'Chiếu hết ngoạn mục! Hai quân Tượng cắt chéo như lưỡi kéo khóa sạch mọi lối thoát của Vua Đen.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Đường chéo vào Vua Đen [c8] đã trống trải, hãy kích hoạt quân Tượng còn lại để chiếu hết.',
            highlightSquares: ['e2', 'a6', 'f4', 'c8'],
            arrowUci: 'e2a6',
          },
        ],
      },
      {
        id: 's5-l5',
        stageId: 'stage-5',
        order: 5,
        titleVi: 'Ải 5: Thí Hậu Mở Cột Chiếu Hết Vua Giữa Bàn',
        subtitleVi: 'Thí Hậu kéo Mã phòng thủ rời chốt để Xe và Tượng dứt điểm ở hàng ngang cuối',
        durationMinutes: 4,
        xpReward: 125,
        isFree: false,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Xe & Tượng công Vua',
        conceptTags: ['Thí Hậu mở cột', 'Xe & Tượng chiếu hết'],
        steps: [
          {
            id: 's5-l5-1',
            fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
            orientation: 'white',
            instructionVi:
              'Vua Đen [e8] kẹt giữa bàn và chỉ còn Mã [d7] canh giữ tử huyệt [d8]. Bạn sẽ đi nước nào để đánh lạc hướng Mã [d7] rời khỏi vị trí phòng thủ?',
            coachMood: 'celebrate',
            expectedMovesUci: ['b3b8'],
            opponentReplyUci: 'd7b8',
            hintPieceVi: 'Hãy dùng Hậu [b3]!',
            hintVi:
              'Thí Hậu [b3] lao thẳng lên [b8] chiếu Vua, ép Mã [d7] phải ăn sang và bỏ trống hoàn toàn ô [d8]!',
            successFeedbackVi:
              'Tuyệt vời! Mã [d7] buộc phải ăn Hậu ở [b8], bỏ trống hoàn toàn ô tử huyệt [d8].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm nước chiếu thí quân ở hàng ngang cuối để kéo Mã [d7] rời khỏi nhiệm vụ giữ ô [d8].',
            highlightSquares: ['b3', 'b8', 'd7', 'd1'],
            arrowUci: 'b3b8',
          },
          {
            id: 's5-l5-2',
            fen: '1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17',
            orientation: 'white',
            instructionVi:
              'Mã Đen đã bị kéo ra góc bàn cờ và Tượng [g5] đang kiểm soát hàng cuối! Bạn sẽ đi nước nào dọc cột mở để chiếu hết Vua Đen [e8]?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d1d8'],
            hintPieceVi: 'Hãy dùng Xe [d1]!',
            hintVi:
              'Đưa Xe [d1] tiến thẳng lên [d8] chiếu hết Vua Đen [e8] dưới sự bảo vệ của Tượng [g5]!',
            successFeedbackVi:
              'Chiếu hết chuẩn mực! Xe cột mở kết hợp Tượng đường chéo đã trừng phạt Vua Đen chưa kịp nhập thành.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Cột [d] đã thông suốt và có Tượng [g5] yểm trợ ở hàng cuối, hãy dứt điểm Vua Đen [e8] ngay.',
            highlightSquares: ['d1', 'd8', 'g5', 'e8'],
            arrowUci: 'd1d8',
          },
        ],
      },
      {
        id: 's5-l6',
        stageId: 'stage-5',
        order: 6,
        titleVi: 'Ải 6: Đòn Thí Tượng Phá Thành Ô h7',
        subtitleVi: 'Thí Tượng vào h7 kéo Vua đối phương ra ngoài rồi nhảy Mã g5 phối hợp cùng Hậu',
        durationMinutes: 4,
        xpReward: 115,
        isFree: false,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Thí Tượng phá thành',
        conceptTags: ['Thí Tượng ô h7', 'Công thành cánh Vua'],
        steps: [
          {
            id: 's5-l6-1',
            fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQ1RK1 w - - 2 8',
            orientation: 'white',
            instructionVi:
              'Thành Vua Đen [g8] đang vắng bóng Mã bảo vệ ở [f6], trong khi Tượng, Mã và Hậu Trắng đều sẵn sàng xung trận. Bạn sẽ mở màn phá thành bằng nước nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d3h7'],
            opponentReplyUci: 'g8h7',
            hintPieceVi: 'Hãy dùng Tượng [d3]!',
            hintVi:
              'Thí Tượng [d3] ăn thẳng Tốt [h7] chiếu Vua, phá toang lớp vỏ bảo vệ và kéo Vua Đen ra ngoài!',
            successFeedbackVi:
              'Đòn phá thành dũng mãnh! Vua Đen ăn Tượng lên [h7] và bị kéo hẳn ra ngoài khoảng trống.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Khi thành Vua Đen thiếu quân bảo vệ ở [f6], hãy tìm đòn thí quân phá vỡ ngay ô [h7].',
            highlightSquares: ['d3', 'h7', 'f3', 'e5'],
            arrowUci: 'd3h7',
          },
          {
            id: 's5-l6-2',
            fen: 'rnbq1r2/pppn1ppk/4p3/3pP3/1b1P4/2N2N2/PPP2PPP/R1BQ1RK1 w - - 0 9',
            orientation: 'white',
            instructionVi:
              'Vua Đen [h7] vừa bị kéo hẳn ra ngoài thành! Bạn sẽ đi nước chiếu tiếp theo nào để vừa truy kích Vua Đen vừa mở thông đường chéo của Hậu [d1]?',
            coachMood: 'celebrate',
            expectedMovesUci: ['f3g5'],
            hintPieceVi: 'Hãy dùng Mã [f3]!',
            hintVi:
              'Nhảy Mã [f3] lên [g5] chiếu truy kích Vua Đen [h7] đồng thời mở đường giúp Hậu [d1] lao lên công sát!',
            successFeedbackVi:
              'Phối hợp sắc lẹm! Nước sau Hậu lao lên [h5] sẽ tạo thế công sát không thể chống đỡ.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tiếp tục chiếu ép Vua Đen [h7] bằng quân nhẹ đồng thời mở thông đường xuất kích của Hậu [d1].',
            highlightSquares: ['f3', 'g5', 'h7', 'd1'],
            arrowUci: 'f3g5',
          },
        ],
      },
      {
        id: 's5-l7',
        stageId: 'stage-5',
        order: 7,
        titleVi: 'Ải 7: Chiếu Hết Vua Bị Hai Xe Nhà Kẹp Cứng',
        subtitleVi: 'Tận dụng hai Xe đối phương đứng sát kẹp kín đường ngang để Hậu chiếu hết trực diện',
        durationMinutes: 2,
        xpReward: 100,
        isFree: false,
        sourceRef: 'Giáo trình Tuyệt Kỹ Chiếu Hết · Hậu chiếu trực diện',
        conceptTags: ['Hai Xe tự kẹp Vua', 'Hậu chiếu hết'],
        steps: [
          {
            id: 's5-l7-1',
            fen: '3rkr2/pp4pp/8/8/8/7Q/5PPP/6K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Đen [e8] bị hai Xe [d8] và [f8] kẹp cứng hai bên! Bạn sẽ đi nước nào để chiếu thẳng cột [e] và khóa sạch hai ô thoát [d7], [f7]?',
            coachMood: 'celebrate',
            expectedMovesUci: ['h3e6'],
            hintPieceVi: 'Hãy dùng Hậu [h3]!',
            hintVi:
              'Đưa Hậu [h3] chéo lên [e6] chiếu hết trực diện khi hai Xe Đen [d8] và [f8] đã tự chặn đường thoát của Vua!',
            successFeedbackVi:
              'Chiếu hết gọn gàng! Hậu [e6] vừa chiếu thẳng cột [e] vừa khóa sạch hai ô thoát [d7] và [f7].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy chiếm ô trung tâm trên cột [e] để vừa chiếu thẳng Vua [e8] vừa khóa kín hai ô [d7] và [f7].',
            highlightSquares: ['h3', 'e6', 'd8', 'f8', 'e8'],
            arrowUci: 'h3e6',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 6: 1500 → 1650 Elo — Tư Duy Chiến Lược Trung Cuộc
  // =========================================================================
  {
    id: 'stage-6',
    order: 6,
    titleVi: 'Chặng 6: Tư Duy Chiến Lược Trung Cuộc',
    eloRangeLabel: '1500 → 1650 Elo',
    minElo: 1500,
    maxElo: 1650,
    badgeIcon: '♟️',
    descriptionVi:
      'Nâng tầm tư duy thế trận: làm chủ cột mở và hàng ngang số 7, đóng chốt Mã tiền đồn, đổi Tượng tù, công phá cấu trúc Tốt, thí quân chiến lược và đổi Hậu khi hơn quân.',
    accentColor: '#3B82F6',
    sourceRef: 'Giáo trình Chiến Lược Trung Cuộc',
    conceptTags: ['Chiến lược trung cuộc', 'Cấu trúc Tốt', 'Tiền đồn trung tâm'],
    boss: {
      id: 'boss-stage-6',
      nameVi: 'Bot Chiến Lược Gia Bàn Cờ',
      elo: 1600,
      titleVi: 'Thực chiến Tốt nghiệp Chặng 6',
      introSpeechVi:
        'Bot 1600 Elo phòng thủ rất chặt chẽ. Hãy kiên nhẫn tích lũy ưu thế cột mở, tiền đồn và cấu trúc Tốt để chiến thắng!',
      victorySpeechVi:
        'Đẳng cấp cao thủ! Bạn đã vượt qua Bot 1600 Elo — chỉ còn Chặng 7 Tinh Hoa Tàn Cuộc cuối cùng!',
      xpReward: 280,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's6-l1',
        stageId: 'stage-6',
        order: 1,
        titleVi: 'Ải 1: Cặp Xe Làm Chủ Hàng Ngang Số 7',
        subtitleVi: 'Chiếm độc quyền cột mở c rồi đưa Xe xâm nhập hàng ngang số 7 uy hiếp hàng Tốt',
        durationMinutes: 3,
        xpReward: 110,
        isFree: true,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Cột mở & Hàng 7',
        conceptTags: ['Chiếm cột mở', 'Xe hàng ngang số 7'],
        steps: [
          {
            id: 's6-l1-1',
            fen: 'r3r1k1/pp3ppp/3p4/4p3/4P3/3P4/PP3PPP/R4RK1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Cột [c] là cột mở duy nhất thông suốt trên bàn cờ hiện tại. Bạn sẽ đi nước nào để giành quyền kiểm soát tuyến đường huyết mạch này trước đối thủ?',
            coachMood: 'thinking',
            expectedMovesUci: ['a1c1'],
            opponentReplyUci: 'e8d8',
            hintPieceVi: 'Hãy dùng Xe [a1]!',
            hintVi:
              'Kéo Xe [a1] sang [c1] chiếm độc quyền cột mở duy nhất và chuẩn bị xâm nhập sâu vào trận địa Đen!',
            successFeedbackVi:
              'Chính xác! Đen rút Xe về [d8] thụ động và nhường trọn cột mở [c] cho cặp Xe của bạn.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Trong thế cờ có cột mở duy nhất, hãy điều quân nặng ra chiếm lĩnh cột [c] ngay lập tức.',
            highlightSquares: ['a1', 'c1', 'c7'],
            arrowUci: 'a1c1',
          },
          {
            id: 's6-l1-2',
            fen: 'r2r2k1/pp3ppp/3p4/4p3/4P3/3P4/PP3PPP/2R2RK1 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Trắng đã làm chủ cột mở [c] trong khi Đen co cụm thụ động. Bạn sẽ đi nước nào để xâm nhập hàng ngang số 7 và uy hiếp trực tiếp hàng Tốt Đen?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c1c7'],
            hintPieceVi: 'Hãy dùng Xe [c1]!',
            hintVi:
              'Đưa Xe [c1] tiến thẳng xuống [c7] chiếm giữ hàng ngang số 7, dọa bắt Tốt [b7] và ép chặt thế trận Đen!',
            successFeedbackVi:
              'Tuyệt vời! Xe chiếm hàng ngang số 7 vừa dọa ăn Tốt [b7] vừa kìm hãm toàn bộ thế trận của Đen.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Khi đã độc chiếm cột mở, hãy thọc sâu ngay xuống hàng ngang số 7 để uy hiếp hàng Tốt đối phương.',
            highlightSquares: ['c1', 'c7', 'b7'],
            arrowUci: 'c1c7',
          },
        ],
      },
      {
        id: 's6-l2',
        stageId: 'stage-6',
        order: 2,
        titleVi: 'Ải 2: Đóng Chốt Mã Ở Tiền Đồn Trung Tâm d5',
        subtitleVi: 'Đặt Mã vào ô mạnh trung tâm d5 nơi không còn Tốt đối phương nào có thể xua đuổi',
        durationMinutes: 3,
        xpReward: 105,
        isFree: true,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Tiền đồn Mã',
        conceptTags: ['Tiền đồn Mã', 'Ô mạnh d5'],
        steps: [
          {
            id: 's6-l2-1',
            fen: '3r2k1/pp2bppp/3p4/8/4P3/2N5/PPP2PPP/3R2K1 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Đen không còn Tốt ở cột [c] lẫn cột [e] để canh giữ ô mạnh phía trước Tốt [d6]. Bạn sẽ đi nước nào để đóng chốt quân nhẹ vững chắc ngay giữa trung tâm?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c3d5'],
            hintPieceVi: 'Hãy dùng Mã [c3]!',
            hintVi:
              'Nhảy Mã [c3] lên tiền đồn trung tâm [d5] được Tốt [e4] bảo vệ và không một Tốt Đen nào xua đuổi được!',
            successFeedbackVi:
              'Nước đi chiến lược tuyệt đẹp! Mã ở [d5] được Tốt [e4] bảo vệ chặt, khống chế trung tâm và uy hiếp ngay Tượng [e7].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy đặt quân nhẹ vào ô tiền đồn trung tâm ngay phía trước Tốt Đen [d6] nơi có Tốt [e4] bảo vệ.',
            highlightSquares: ['c3', 'd5', 'e4', 'e7'],
            arrowUci: 'c3d5',
          },
        ],
      },
      {
        id: 's6-l3',
        stageId: 'stage-6',
        order: 3,
        titleVi: 'Ải 3: Đổi Bỏ Tượng Tù Bị Tốt Nhà Chặn Đường',
        subtitleVi: 'Chủ động đưa Tượng bị chuỗi Tốt nhà cản lối ra đổi lấy Tượng mạnh của đối phương',
        durationMinutes: 3,
        xpReward: 110,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Đổi Tượng tù',
        conceptTags: ['Đổi Tượng tù', 'Đổi quân chiến lược'],
        steps: [
          {
            id: 's6-l3-1',
            fen: '2r2rk1/pp1bbppp/4p3/3pP3/3P4/1PP2N2/P4PPP/2B1R1K1 w - - 0 16',
            orientation: 'white',
            instructionVi:
              'Chuỗi Tốt [c3-d4-e5] nằm trên ô tối khiến Tượng [c1] bị tù túng. Bạn sẽ đi nước nào để chủ động gạ đổi quân Tượng tù này với Tượng mạnh [e7] của Đen?',
            coachMood: 'thinking',
            expectedMovesUci: ['c1a3'],
            hintPieceVi: 'Hãy dùng Tượng [c1]!',
            hintVi:
              'Đưa Tượng [c1] ra đường chéo thoáng tại [a3] để gạ đổi lấy quân Tượng hoạt động mạnh [e7] của Đen!',
            successFeedbackVi:
              'Rất sắc sảo! Sau khi đổi Tượng, Mã [f3] linh hoạt của bạn sẽ chiếm ưu thế lớn trước Tượng tù [d7] của Đen.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy tìm đường chéo bên cánh Hậu để gạ đổi quân Tượng ô tối bị tù túng lấy Tượng [e7] của Đen.',
            highlightSquares: ['c1', 'a3', 'e7', 'd7'],
            arrowUci: 'c1a3',
          },
        ],
      },
      {
        id: 's6-l4',
        stageId: 'stage-6',
        order: 4,
        titleVi: 'Ải 4: Dùng Ít Tốt Đánh Phá Cấu Trúc Tốt Cánh Hậu',
        subtitleVi: 'Đẩy Tốt b4 lên b5 công kích chuỗi ba Tốt cánh Hậu của Đen để tạo điểm yếu lâu dài',
        durationMinutes: 3,
        xpReward: 110,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Đánh phá cấu trúc Tốt',
        conceptTags: ['Đánh phá cấu trúc Tốt', 'Tạo điểm yếu cánh Hậu'],
        steps: [
          {
            id: 's6-l4-1',
            fen: '2r3k1/ppqn1ppp/2p1p3/3p4/1P1P4/2NQ4/P4PPP/1R4K1 w - - 0 20',
            orientation: 'white',
            instructionVi:
              'Hai Tốt cánh Hậu của Trắng đang đối đầu cấu trúc ba Tốt của Đen. Bạn sẽ đi nước công phá nào để ép ô [c6] hoặc [d5] của Đen bộc lộ điểm yếu cố định?',
            coachMood: 'thinking',
            expectedMovesUci: ['b4b5'],
            hintPieceVi: 'Hãy dùng Tốt [b4]!',
            hintVi:
              'Đẩy Tốt [b4] lên [b5] công kích thẳng vào mắt xích [c6], làm rạn nứt cấu trúc Tốt cánh Hậu của Đen!',
            successFeedbackVi:
              'Chuẩn xác! Dù Đen ăn Tốt hay giữ nguyên, cánh Hậu Đen đều bộc lộ Tốt yếu để Xe Trắng tập trung khai thác.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy dâng mũi nhọn cánh Hậu lên áp sát và đánh vỡ mắt xích Tốt [c6] của Đen.',
            highlightSquares: ['b4', 'b5', 'c6'],
            arrowUci: 'b4b5',
          },
        ],
      },
      {
        id: 's6-l5',
        stageId: 'stage-6',
        order: 5,
        titleVi: 'Ải 5: Đòn Thí Tốt Đột Phá Phong Cấp',
        subtitleVi: 'Thí hai Tốt liên tiếp trong thế ba đối ba để mở đường cho Tốt còn lại băng lên phong Hậu',
        durationMinutes: 4,
        xpReward: 125,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Thí Tốt đột phá',
        conceptTags: ['Đột phá chuỗi Tốt', 'Thí Tốt phong cấp'],
        steps: [
          {
            id: 's6-l5-1',
            fen: '8/ppp5/5k2/PPP5/8/8/5K2/8 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Ba Tốt [a5-b5-c5] đối mặt ba Tốt Đen khi Vua Đen [f6] đứng quá xa cánh Hậu. Bạn sẽ thí mũi nhọn nào trước để làm rạn nứt bức tường ba Tốt của Đen?',
            coachMood: 'thinking',
            expectedMovesUci: ['b5b6'],
            opponentReplyUci: 'a7b6',
            hintPieceVi: 'Hãy dùng Tốt [b5]!',
            hintVi:
              'Đẩy thí Tốt giữa [b5] lên [b6] buộc một trong hai Tốt biên của Đen phải ăn vào và để lộ kẽ hở đột phá!',
            successFeedbackVi:
              'Chính xác! Đen lấy Tốt [a7] ăn [b6], mở ra kẽ hở quyết định cho nước thí Tốt thứ hai.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Muốn xuyên thủng hàng rào ba Tốt đối diện, hãy thí quân đứng chính giữa ở cột [b] trước.',
            highlightSquares: ['b5', 'b6', 'a7', 'c7'],
            arrowUci: 'b5b6',
          },
          {
            id: 's6-l5-2',
            fen: '8/1pp5/1p3k2/P1P5/8/8/5K2/8 w - - 0 2',
            orientation: 'white',
            instructionVi:
              'Tốt Đen [a7] vừa ăn lên [b6]. Nếu ăn lại ngay thì Đen kịp giữ hàng rào — bạn sẽ tung nước thí thứ hai nào để chắc chắn tạo Tốt thông phong Hậu?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c5c6'],
            hintPieceVi: 'Hãy dùng Tốt [c5]!',
            hintVi:
              'Đẩy tiếp Tốt [c5] lên [c6]! Nếu Đen ăn sang [c6] thì Tốt [a5] sẽ băng thẳng một mạch lên phong Hậu!',
            successFeedbackVi:
              'Đột phá sắc bén! Đen không thể ngăn cản cả hai mũi Tốt cột [a] và cột [c] tiến lên phong Hậu.',
            wrongMoveFeedbackVi:
              'Đừng ăn lại ở [b6] vội! Hãy tung tiếp đòn đột phá ở cột [c] để kéo nốt Tốt [b7] rời khỏi đường cản Tốt [a5].',
            highlightSquares: ['c5', 'c6', 'a5'],
            arrowUci: 'c5c6',
          },
        ],
      },
      {
        id: 's6-l6',
        stageId: 'stage-6',
        order: 6,
        titleVi: 'Ải 6: Thí Xe Đổi Mã Để Diệt Trụ Cột Phòng Thủ',
        subtitleVi: 'Hy sinh Xe ăn Mã c3 làm vỡ vụn hàng Tốt che chắn trước Vua nhập thành xa của Trắng',
        durationMinutes: 4,
        xpReward: 120,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Thí Xe phá thành',
        conceptTags: ['Thí Xe đổi Mã', 'Phá thành cánh Hậu'],
        steps: [
          {
            id: 's6-l6-1',
            fen: '2r2rk1/pp2ppbp/3p1np1/q7/4P3/2N1BP2/PPPQ2PP/2KR3R b - - 0 14',
            orientation: 'black',
            instructionVi:
              'Vua Trắng [c1] chỉ dựa vào Mã [c3] và hàng Tốt mỏng phía trước, trong khi Tượng Đen [g7] và Hậu [a5] đã ngắm sẵn. Cầm Đen, bạn sẽ tung đòn phá thành nào?',
            coachMood: 'celebrate',
            expectedMovesUci: ['c8c3'],
            hintPieceVi: 'Hãy dùng Xe [c8]!',
            hintVi:
              'Thí Xe [c8] ăn thẳng Mã [c3] xé toạc hàng Tốt che chắn Vua [c1] và mở toang đường chéo của Tượng [g7]!',
            successFeedbackVi:
              'Ra đòn sấm sét! Khi Tốt ăn lại [c3], Hậu Đen tràn xuống [a2] phối hợp cùng Tượng [g7] vây khốn Vua Trắng.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Đừng ngại hy sinh chất để tiêu diệt trụ cột phòng thủ [c3] ngay trước mặt Vua Trắng [c1].',
            highlightSquares: ['c8', 'c3', 'g7', 'a5'],
            arrowUci: 'c8c3',
          },
        ],
      },
      {
        id: 's6-l7',
        stageId: 'stage-6',
        order: 7,
        titleVi: 'Ải 7: Đổi Hậu Đơn Giản Hóa Khi Đang Hơn Quân',
        subtitleVi: 'Chủ động đổi Hậu khi đã hơn trọn một Mã để dập tắt mọi hy vọng phản công của đối thủ',
        durationMinutes: 2,
        xpReward: 105,
        isFree: false,
        sourceRef: 'Giáo trình Chiến Lược Trung Cuộc · Đơn giản hóa thế cờ',
        conceptTags: ['Đơn giản hóa', 'Đổi Hậu thắng chắc'],
        steps: [
          {
            id: 's6-l7-1',
            fen: '6k1/pp3ppp/5q2/1N6/3Q4/8/PP3PPP/6K1 w - - 0 28',
            orientation: 'white',
            instructionVi:
              'Trắng đang hơn trọn một quân Mã [b5], nhưng Đen vẫn giữ Hậu [f6] rình rập chiếu dây dưa. Bạn sẽ đi nước thực dụng nào để dập tắt mọi cơ hội phản công?',
            coachMood: 'happy',
            expectedMovesUci: ['d4f6'],
            hintPieceVi: 'Hãy dùng Hậu [d4]!',
            hintVi:
              'Đưa Hậu [d4] đổi ngay Hậu Đen [f6] để đơn giản hóa thế cờ và chuyển về tàn cuộc hơn Mã thắng chắc!',
            successFeedbackVi:
              'Rất thực dụng và bản lĩnh! Khi đã hơn quân rõ rệt, đổi Hậu là cách nhanh nhất để dập tắt phản công.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Khi đã hơn trọn một quân nhẹ, hãy chủ động đổi ngay quân chủ lực mạnh nhất của đối phương.',
            highlightSquares: ['d4', 'f6', 'b5'],
            arrowUci: 'd4f6',
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CHẶNG 7: 1650 → 1800+ Elo — Tinh Hoa Tàn Cuộc & Chung Kết Học Viện
  // =========================================================================
  {
    id: 'stage-7',
    order: 7,
    titleVi: 'Chặng 7: Tinh Hoa Tàn Cuộc & Chung Kết Học Viện',
    eloRangeLabel: '1650 → 1800+ Elo',
    minElo: 1650,
    maxElo: 1850,
    badgeIcon: '👑',
    descriptionVi:
      'Làm chủ các kỹ thuật tàn cuộc cốt lõi: Quy tắc hình vuông bắt Tốt thông, Đối Vua mở đường, Nước chờ ép thế, Bắc cầu Xe hàng 4, Phòng thủ hàng 6 và Vua + Xe chiếu hết.',
    accentColor: '#F5C563',
    sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc',
    conceptTags: ['Kỹ thuật tàn cuộc', 'Tàn cuộc Tốt & Xe', 'Vua & Xe chiếu hết'],
    boss: {
      id: 'boss-stage-7',
      nameVi: 'Bot Đại Kiện Tướng Học Viện',
      elo: 1750,
      titleVi: 'Trận Chung Kết Học Viện ChessTutor',
      introSpeechVi:
        'Chào mừng đến thử thách cuối cùng: Bot 1750 Elo! Hãy kết hợp trọn vẹn khai cuộc, chiến thuật, chiến lược và tàn cuộc để đăng quang!',
      victorySpeechVi:
        'Chúc mừng nhà vô địch Học Viện ChessTutor! Bạn đã hoàn thành xuất sắc toàn bộ 8 Chặng, 56 Bài học và 8 trận Boss đỉnh cao!',
      xpReward: 400,
      initialTimeSec: 300,
      incrementSec: 1,
    },
    lessons: [
      {
        id: 's7-l1',
        stageId: 'stage-7',
        order: 1,
        titleVi: 'Ải 1: Quy Tắc Hình Vuông Đuổi Bắt Tốt Thông',
        subtitleVi: 'Nhẩm nhanh vùng hình vuông phong cấp để đưa Vua bước vào kịp thời chặn bắt Tốt thông',
        durationMinutes: 3,
        xpReward: 115,
        isFree: true,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Quy tắc hình vuông',
        conceptTags: ['Quy tắc hình vuông', 'Đuổi bắt Tốt thông'],
        steps: [
          {
            id: 's7-l1-1',
            fen: '8/k7/8/4K3/p7/8/8/8 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Tốt thông Đen [a4] chỉ còn 3 bước tới ô phong cấp [a1]! Vua Trắng [e5] phải đi nước duy nhất nào ngay bây giờ để kịp bước vào vùng hình vuông truy đuổi?',
            coachMood: 'thinking',
            expectedMovesUci: ['e5d4'],
            hintPieceVi: 'Hãy dùng Vua [e5]!',
            hintVi:
              'Đưa Vua [e5] bước chéo xuống góc [d4] lọt vào hình vuông phong cấp để kịp bắt gọn Tốt Đen [a4]!',
            successFeedbackVi:
              'Chuẩn xác! Chỉ có bước vào góc [d4] mới giúp Vua Trắng đuổi kịp trước khi Tốt Đen chạm ô phong cấp [a1].',
            wrongMoveFeedbackVi:
              'Chưa đúng! Phải đi chéo rút ngắn cả cột lẫn hàng ngay lập tức, nếu đi thẳng Tốt Đen [a4] sẽ kịp phong Hậu.',
            highlightSquares: ['e5', 'd4', 'a4', 'a1'],
            arrowUci: 'e5d4',
          },
        ],
      },
      {
        id: 's7-l2',
        stageId: 'stage-7',
        order: 2,
        titleVi: 'Ải 2: Kỹ Thuật Đối Vua Mở Đường Phong Cấp',
        subtitleVi: 'Đưa Vua đi trước Tốt chiếm hàng ngang trọng yếu rồi mới hộ tống Tốt tiến xuống',
        durationMinutes: 3,
        xpReward: 120,
        isFree: true,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Đối Vua mở đường',
        conceptTags: ['Kỹ thuật Đối Vua', 'Vua đi trước Tốt'],
        steps: [
          {
            id: 's7-l2-1',
            fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Trong tàn cuộc Vua và Tốt, Vua phải mở đường phía trước Tốt [e4]. Bạn sẽ đi nước nào sang cánh trái hàng 6 để ép Vua Đen [e8] nhường lối?',
            coachMood: 'thinking',
            expectedMovesUci: ['e5d6'],
            opponentReplyUci: 'e8d8',
            hintPieceVi: 'Hãy dùng Vua [e5]!',
            hintVi:
              'Đưa Vua [e5] tiến chéo lên ô trọng yếu [d6] ép Vua Đen lùi bước và mở hành lang an toàn phía trước Tốt!',
            successFeedbackVi:
              'Tuyệt vời! Vua Trắng đã chiếm hàng ngang số 6 và kiểm soát hoàn toàn các ô tiến quân phía trước.',
            wrongMoveFeedbackVi:
              'Đừng vội dâng Tốt! Hãy để Vua mở đường lên ô trọng yếu bên cánh trái hàng ngang số 6 trước.',
            highlightSquares: ['e5', 'd6', 'e7'],
            arrowUci: 'e5d6',
          },
          {
            id: 's7-l2-2',
            fen: '3k4/8/3K4/8/4P3/8/8/8 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Trắng [d6] đã mở sẵn hành lang an toàn phía trước. Bây giờ bạn sẽ đi nước nào để hộ tống quân chủ lực tương lai tiến tới phong cấp?',
            coachMood: 'celebrate',
            expectedMovesUci: ['e4e5'],
            hintPieceVi: 'Hãy dùng Tốt [e4]!',
            hintVi:
              'Đẩy Tốt [e4] tiến lên [e5] theo sát sự hộ tống của Vua [d6] để băng thẳng tới ô phong Hậu!',
            successFeedbackVi:
              'Hoàn hảo! Với Vua Trắng hộ tống phía trước, quân Tốt này chắc chắn sẽ tiến thẳng lên phong Hậu.',
            wrongMoveFeedbackVi:
              'Hành lang phía trước đã được Vua [d6] bảo vệ an toàn, đây là lúc dâng quân ở cột [e] tiến lên phong cấp!',
            highlightSquares: ['e4', 'e5', 'd6'],
            arrowUci: 'e4e5',
          },
        ],
      },
      {
        id: 's7-l3',
        stageId: 'stage-7',
        order: 3,
        titleVi: 'Ải 3: Ép Đối Phương Hết Nước Đi Tốt Để Bắt Tốt',
        subtitleVi: 'Dùng nước chờ Tốt cánh nhường lượt đi, buộc Vua đối phương phải tự rời vị trí bảo vệ Tốt',
        durationMinutes: 4,
        xpReward: 130,
        isFree: false,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Nước chờ ép thế',
        conceptTags: ['Nước đi chờ', 'Ép đối phương rời chốt'],
        steps: [
          {
            id: 's7-l3-1',
            fen: '8/8/8/4pK2/3kP3/8/P7/8 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Hai Vua [f5] và [d4] đang kìm chặt nhau quanh cặp Tốt trung tâm: bên nào dời Vua trước sẽ mất Tốt! Bạn sẽ đi nước chờ nào để nhường lượt và ép Đen tự dời Vua?',
            coachMood: 'thinking',
            expectedMovesUci: ['a2a3', 'a2a4'],
            opponentReplyUci: 'd4c5',
            hintPieceVi: 'Hãy dùng Tốt [a2]!',
            hintVi:
              'Đẩy nhẹ Tốt dự bị [a2] lên [a3] làm nước chờ nhường lượt, buộc Vua Đen [d4] phải tự rời chốt bảo vệ Tốt!',
            successFeedbackVi:
              'Rất sâu sắc! Hết nước đi chờ, Đen buộc phải dời Vua khỏi [d4] và bỏ rơi quân Tốt [e5].',
            wrongMoveFeedbackVi:
              'Đừng dời Vua [f5] kẻo mất Tốt [e4]! Hãy tìm một nước chờ bên cánh trái để ép Đen phải đi Vua trước.',
            highlightSquares: ['a2', 'a3', 'f5', 'd4'],
            arrowUci: 'a2a3',
          },
          {
            id: 's7-l3-2',
            fen: '8/8/8/2k1pK2/4P3/P7/8/8 w - - 1 2',
            orientation: 'white',
            instructionVi:
              'Hết nước chờ, Vua Đen vừa buộc phải lùi sang [c5] và bỏ ngỏ quân Tốt trung tâm [e5]! Bạn sẽ đi nước nào để thu hoạch thành quả và định đoạt ván cờ?',
            coachMood: 'celebrate',
            expectedMovesUci: ['f5e5'],
            hintPieceVi: 'Hãy dùng Vua [f5]!',
            hintVi:
              'Đưa Vua [f5] ăn ngay Tốt Đen [e5] vừa bị bỏ rơi để mở toang đường phong cấp!',
            successFeedbackVi:
              'Xuất sắc! Một nước chờ đúng lúc của Tốt dự bị đã mang về chiến thắng quyết định trong tàn cuộc.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Vua Đen đã phải rời chốt bảo vệ, hãy thu giữ ngay quân Tốt trung tâm [e5] bị bỏ ngỏ.',
            highlightSquares: ['f5', 'e5'],
            arrowUci: 'f5e5',
          },
        ],
      },
      {
        id: 's7-l4',
        stageId: 'stage-7',
        order: 4,
        titleVi: 'Ải 4: Kỹ Thuật Bắc Cầu Xe Hàng Ngang Số 4',
        subtitleVi: 'Chiếu đẩy lùi Vua đối phương rồi đặt Xe ở hàng ngang số 4 làm lá chắn cho Vua nhà bước ra',
        durationMinutes: 4,
        xpReward: 140,
        isFree: false,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Bắc cầu Xe hàng 4',
        conceptTags: ['Bắc cầu Xe hàng 4', 'Tàn cuộc Xe & Tốt'],
        steps: [
          {
            id: 's7-l4-1',
            fen: '5K2/3k1P2/8/8/8/8/r7/7R w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Vua Trắng [f8] đang kẹt ngay trước mặt Tốt [f7] vì Vua Đen [d7] đứng quá gần. Bạn sẽ đi nước chiếu nào trước tiên để ép Vua Đen phải lùi xa sang cột [c]?',
            coachMood: 'thinking',
            expectedMovesUci: ['h1d1'],
            opponentReplyUci: 'd7c7',
            hintPieceVi: 'Hãy dùng Xe [h1]!',
            hintVi:
              'Đưa Xe [h1] sang [d1] chiếu trực diện, ép Vua Đen [d7] lùi sang [c7] và cắt đứt đường áp sát Tốt [f7]!',
            successFeedbackVi:
              'Chính xác! Vua Đen bị đẩy sang [c7] và bị Xe [d1] cắt đứt hoàn toàn đường áp sát Tốt [f7].',
            wrongMoveFeedbackVi:
              'Khoan rời Vua [f8] vội! Hãy chiếu dọc cột [d] trước để đẩy lùi Vua Đen [d7] ra xa quân Tốt [f7].',
            highlightSquares: ['h1', 'd1', 'd7', 'f7'],
            arrowUci: 'h1d1',
          },
          {
            id: 's7-l4-2',
            fen: '5K2/2k2P2/8/8/8/8/r7/3R4 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Vua Đen đã bị cắt sang [c7]. Trước khi Vua Trắng [f8] bước ra, bạn sẽ đi nước nào lên hàng ngang số 4 để dựng sẵn nhịp cầu che chiếu sau này?',
            coachMood: 'celebrate',
            expectedMovesUci: ['d1d4'],
            hintPieceVi: 'Hãy dùng Xe [d1]!',
            hintVi:
              'Đưa Xe [d1] lên [d4] dựng cầu hàng ngang số 4, sẵn sàng kéo sang che chắn mọi nước chiếu khi Vua Trắng bước ra!',
            successFeedbackVi:
              'Kỹ thuật bắc cầu chuẩn mực! Khi Vua Trắng bước ra, Xe [d4] sẽ kéo sang che chắn mọi nước chiếu để Tốt phong Hậu.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Hãy dựng sẵn nhịp cầu ở đúng hàng ngang số 4 trên cột [d] trước khi Vua [f8] bước ra ngoài.',
            highlightSquares: ['d1', 'd4', 'f8', 'f7'],
            arrowUci: 'd1d4',
          },
        ],
      },
      {
        id: 's7-l5',
        stageId: 'stage-7',
        order: 5,
        titleVi: 'Ải 5: Phòng Thủ Xe Hàng Ngang Số 6 Cầm Hòa',
        subtitleVi: 'Đặt Xe chốt chặn hàng ngang số 6 ngăn Vua đối phương tiến lên trước khi Tốt dâng cao',
        durationMinutes: 3,
        xpReward: 130,
        isFree: false,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Phòng thủ Xe hàng 6',
        conceptTags: ['Phòng thủ Xe hàng 6', 'Cầm hòa tàn cuộc Xe'],
        steps: [
          {
            id: 's7-l5-1',
            fen: 'r3k3/1R6/8/4K3/4P3/8/8/8 b - - 0 1',
            orientation: 'black',
            instructionVi:
              'Cầm Đen kém 1 Tốt, chìa khóa cầm hòa là ngăn Vua Trắng [e5] bước lên hàng 6 trước khi Tốt [e4] dâng cao. Bạn sẽ lập chốt chặn bằng nước nào?',
            coachMood: 'thinking',
            expectedMovesUci: ['a8a6'],
            hintPieceVi: 'Hãy dùng Xe [a8]!',
            hintVi:
              'Đưa Xe [a8] xuống chốt giữ hàng ngang số 6 tại [a6] ngăn Vua Trắng tiến lên, sẵn sàng vòng ra sau chiếu hòa!',
            successFeedbackVi:
              'Chuẩn xác! Vua Trắng không thể vượt hàng 6; hễ Tốt đẩy lên [e5], Xe Đen xuống [a1] chiếu từ sau lưng cầm hòa.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Chìa khóa phòng thủ cầm hòa là đặt quân nặng canh giữ chặt hàng ngang số 6 ngay lập tức.',
            highlightSquares: ['a8', 'a6', 'e5'],
            arrowUci: 'a8a6',
          },
        ],
      },
      {
        id: 's7-l6',
        stageId: 'stage-7',
        order: 6,
        titleVi: 'Ải 6: Nguyên Tắc Đặt Xe Sau Lưng Tốt Thông',
        subtitleVi: 'Đưa Xe ra đứng ngay phía sau Tốt thông để tầm kiểm soát mở rộng theo từng bước tiến',
        durationMinutes: 3,
        xpReward: 120,
        isFree: false,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Xe sau lưng Tốt thông',
        conceptTags: ['Xe sau lưng Tốt thông', 'Hộ tống Tốt thông'],
        steps: [
          {
            id: 's7-l6-1',
            fen: '8/5pkp/3r2p1/P7/8/6P1/5PKP/2R5 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Tốt thông [a5] là mũi nhọn chiến thắng của Trắng. Theo nguyên tắc vàng trong tàn cuộc Xe, bạn sẽ đi nước nào để đặt quân yểm trợ ngay sau lưng Tốt [a5]?',
            coachMood: 'happy',
            expectedMovesUci: ['c1a1'],
            hintPieceVi: 'Hãy dùng Xe [c1]!',
            hintVi:
              'Kéo Xe [c1] sang [a1] đứng ngay sau lưng Tốt thông [a5] để tầm kiểm soát mở rộng theo từng bước Tốt tiến!',
            successFeedbackVi:
              'Chính xác! Tốt [a5] càng tiến cao, tầm hoạt động của Xe [a1] càng dài trong khi Xe Đen bị ép lùi thụ động.',
            wrongMoveFeedbackVi:
              'Chưa đúng! Trong tàn cuộc Xe, vị trí mạnh nhất luôn là đứng ngay phía sau lưng quân Tốt thông [a5].',
            highlightSquares: ['c1', 'a1', 'a5'],
            arrowUci: 'c1a1',
          },
        ],
      },
      {
        id: 's7-l7',
        stageId: 'stage-7',
        order: 7,
        titleVi: 'Ải 7: Phối Hợp Vua & Xe Chiếu Hết Chuẩn Xác',
        subtitleVi: 'Đưa Vua khóa đường thoát hàng 7 ép Vua đối phương đối diện trực tiếp rồi dùng Xe chiếu hết',
        durationMinutes: 3,
        xpReward: 150,
        isFree: false,
        sourceRef: 'Giáo trình Tinh Hoa Tàn Cuộc · Vua & Xe chiếu hết',
        conceptTags: ['Chiếu hết Vua & Xe', 'Khóa đường thoát Vua'],
        steps: [
          {
            id: 's7-l7-1',
            fen: '7k/8/5K2/8/8/8/8/R7 w - - 0 1',
            orientation: 'white',
            instructionVi:
              'Nếu chiếu ngay ở hàng 8 thì Vua Đen [h8] sẽ lách thoát xuống [h7]. Bạn sẽ đi nước khép vây nào trước để khóa chặt hàng 7 và ép Vua Đen tự bước sang [g8]?',
            coachMood: 'thinking',
            expectedMovesUci: ['f6g6'],
            opponentReplyUci: 'h8g8',
            hintPieceVi: 'Hãy dùng Vua [f6]!',
            hintVi:
              'Đưa Vua [f6] sang ngang [g6] khóa kín lối thoát hàng 7, buộc Vua Đen [h8] phải bước sang [g8] đối diện Vua Trắng!',
            successFeedbackVi:
              'Tuyệt hảo! Bị khóa sạch đường xuống hàng 7, Vua Đen buộc phải bước sang [g8] đối diện thẳng Vua Trắng.',
            wrongMoveFeedbackVi:
              'Khoan chiếu vội kẻo Vua Đen thoát xuống [h7]! Hãy áp sát Vua trên hàng 6 để khóa sạch đường thoát hàng 7 trước.',
            highlightSquares: ['f6', 'g6', 'h8', 'g8'],
            arrowUci: 'f6g6',
          },
          {
            id: 's7-l7-2',
            fen: '6k1/8/6K1/8/8/8/8/R7 w - - 2 2',
            orientation: 'white',
            instructionVi:
              'Hai Vua [g6] và [g8] đã đứng đối diện khóa chặt mọi đường thoát ở hàng 7! Bạn sẽ đi nước cuối cùng nào để chiếu hết Vua Đen trên hàng ngang cuối?',
            coachMood: 'celebrate',
            expectedMovesUci: ['a1a8'],
            hintPieceVi: 'Hãy dùng Xe [a1]!',
            hintVi:
              'Đưa Xe [a1] tiến thẳng lên [a8] chiếu hết ở hàng ngang cuối khi Vua Trắng [g6] đã khóa kín mọi lối thoát!',
            successFeedbackVi:
              'Chiếu hết hoàn mỹ! Bạn đã hoàn thành trọn vẹn 56 bài học — sẵn sàng bước vào Trận Chung Kết với Bot 1750 Elo!',
            wrongMoveFeedbackVi:
              'Hai Vua đã đối diện khóa chặt hàng 7 rồi — hãy tung đòn chiếu dọc xuống hàng ngang số 8 để dứt điểm ngay!',
            highlightSquares: ['a1', 'a8', 'g6', 'g8'],
            arrowUci: 'a1a8',
          },
        ],
      },
    ],
  },
];
