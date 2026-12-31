/**
 * Server-Only Authoritative Tactical Puzzle Bank (316 chess.js-verified unique positions
 * + endless progressive wave dealing).
 *
 * SECURITY CONTRACT ([CRITICAL-01]):
 * - NEVER import this module from `src/` (frontend client bundle).
 * - Client only receives a single sanitized prompt (`toPublicServerPuzzlePrompt`) at a time
 *   with ZERO `solutionUci`, `opponentReplyUci`, `secondSolutionUci`, or static `puzzleId`.
 */

export const PUZZLE_AUTHORITATIVE_BANK = [
  {
    "id": "tp-fork-01",
    "titleVi": "Tốt tiến trung tâm chĩa đôi hai Mã",
    "difficultyElo": 400,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "r5k1/5ppp/3n1n2/8/3PP3/8/5PPP/1R4K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hai Mã Đen ở [d6] và [f6] đang đứng ngang hàng phía trước. Bạn đi nước nào để bắt chắc một Mã?",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Đẩy Tốt [e4] lên [e5] nhờ Tốt [d4] bảo vệ để chĩa đôi cả hai Mã Đen [d6] và [f6]!",
    "solutionUci": [
      "e4e5"
    ],
    "explanationVi": "Tốt tiến lên [e5] tấn công cùng lúc hai Mã Đen, buộc đối phương phải bỏ lại một quân.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-02",
    "titleVi": "Mã nhảy chiếu chĩa đôi Vua và Hậu",
    "difficultyElo": 520,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "4r1k1/p4ppp/8/8/3n4/2Q5/PP3PPP/R5K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [g1] và Hậu Trắng [c3] đang nằm đúng cự ly nhảy chữ L. Bạn tung đòn tấn công đôi thế nào?",
    "hintPieceVi": "Hãy dùng Mã [d4]!",
    "hintVi": "Nhảy Mã [d4] vào [e2] vừa chiếu Vua [g1] vừa chĩa bắt gọn Hậu Trắng [c3]!",
    "solutionUci": [
      "d4e2"
    ],
    "explanationVi": "Mã nhảy [e2] chiếu buộc Vua Trắng phải chạy, giúp Đen ăn gọn Hậu [c3] ở nước sau.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-03",
    "titleVi": "Hậu chiếu hàng cuối bắt gọn Xe lẻ loi",
    "difficultyElo": 640,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/1p3p1p/p5p1/r6n/8/1P1Q3P/P4PP1/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hàng ngang số 8 của Vua Đen đang trống và Xe Đen [a5] đứng không ai giữ. Bạn công kích cả hai điểm thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [d3]!",
    "hintVi": "Đưa Hậu [d3] lao lên [d8] vừa chiếu Vua [g8] vừa ngắm thẳng vào Xe Đen [a5]!",
    "solutionUci": [
      "d3d8"
    ],
    "explanationVi": "Hậu lên [d8] chiếu ép Vua Đen bước lên [g7], mở đường cho Hậu thu gọn Xe [a5].",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-04",
    "titleVi": "Tượng ăn Tốt trung tâm chiếu bắt Xe góc",
    "difficultyElo": 760,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "r5k1/pp3pbp/2n3p1/8/3P4/1P3P2/P5PP/R3N1K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tốt Trắng [d4] đang che đúng giao điểm hướng về cả Vua [g1] lẫn Xe [a1]. Bạn phá toang trục chéo này thế nào?",
    "hintPieceVi": "Hãy dùng Tượng [g7]!",
    "hintVi": "Đưa Tượng [g7] ăn thẳng Tốt [d4] chiếu Vua [g1] đồng thời mở đường bắt Xe Trắng [a1]!",
    "solutionUci": [
      "g7d4"
    ],
    "explanationVi": "Tượng ăn [d4] được Mã [c6] giữ chắc, vừa chiếu Vua vừa bắt chết Xe góc [a1].",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-05",
    "titleVi": "Xe đột nhập hàng bảy chiếu bắt Tượng biên",
    "difficultyElo": 910,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "4r3/b5kp/5pp1/4p3/2P5/1P3N2/5PPP/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [g7] và Tượng Đen [a7] đứng cùng trên hàng ngang số 7. Bạn tung đòn chiếu nào để thu quân?",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Đưa Xe [d1] lao lên [d7] chiếu Vua [g7] đồng thời tấn công trực diện Tượng Đen [a7]!",
    "solutionUci": [
      "d1d7"
    ],
    "explanationVi": "Xe chiếm hàng bảy ở [d7] chiếu buộc Vua Đen né tránh và bỏ lại Tượng [a7].",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-06",
    "titleVi": "Thí Xe hút Vua vào tầm Mã chĩa Hậu",
    "difficultyElo": 1020,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "4r1k1/pp3ppp/2p5/8/1Q1n4/8/PP1P1PPP/5K2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [f1] bị kẹt sát hàng đáy còn Hậu [b4] đứng hở. Bạn ép đối phương bước vào bẫy chĩa đôi thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Đưa Xe [e8] lao xuống [e1] chiếu thí quân ép Vua Trắng ăn vào [e1], rồi nhảy Mã chĩa đôi!",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "f1e1",
    "secondSolutionUci": [
      "d4c2"
    ],
    "explanationVi": "Thí Xe ở [e1] buộc Vua Trắng bước đúng vào tầm Mã nhảy [c2] chiếu bắt gọn Hậu [b4].",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-07",
    "titleVi": "Thí Xe phá góc Vua mở đòn Mã chĩa Hậu",
    "difficultyElo": 1130,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/1p3ppp/p7/3N4/q7/4B3/P5PP/2R3K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [b8] và Hậu Đen [a4] sẽ lọt vào tầm chữ L nếu Vua bị hút rời góc. Bạn mở màn thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Đưa Xe [c1] lên [c8] chiếu thí quân buộc Vua Đen ăn sang [c8], rồi nhảy Mã chiếu bắt Hậu!",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "b8c8",
    "secondSolutionUci": [
      "d5b6"
    ],
    "explanationVi": "Tượng [e3] khóa ô [a7] nên Vua Đen buộc phải ăn Xe [c8], dính ngay đòn Mã nhảy [b6] chiếu bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-08",
    "titleVi": "Đổi Xe triệt quân canh để Mã chĩa Hậu và Xe",
    "difficultyElo": 1240,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "3r4/5p1k/2p3pp/pQ6/1bP1n3/8/P4PPP/R2R2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hai Xe Trắng đang bọc lót chặt chẽ ở hàng đáy. Bạn bóc tách tuyến phòng thủ này thế nào trước?",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Đưa Xe [d8] ăn xuống [d1] chiếu ép Xe [a1] ăn lại, rồi nhảy Mã chĩa đôi Hậu và Xe!",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "a1d1",
    "secondSolutionUci": [
      "e4c3"
    ],
    "explanationVi": "Đổi bớt một Xe ở [d1] làm Xe còn lại mất quân bảo vệ, giúp Mã nhảy [c3] chĩa đôi bắt trọn Xe.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-09",
    "titleVi": "Thí Xe tiêu diệt Mã canh ô chĩa đôi",
    "difficultyElo": 1370,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1q2n1k1/pp3p1p/6p1/3N4/8/8/P4PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Điểm chĩa đôi chí mạng cạnh Vua Đen đang bị Mã [e8] canh giữ. Bạn biến kẻ canh gác thành con mồi thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Đưa Xe [e1] ăn thẳng Mã [e8] chiếu để hút Hậu Đen về [e8], rồi nhảy Mã chiếu bắt Hậu!",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "b8e8",
    "secondSolutionUci": [
      "d5f6"
    ],
    "explanationVi": "Thí Xe diệt Mã [e8] vừa xóa quân canh vừa kéo Hậu Đen vào đúng điểm bị Mã nhảy [f6] chĩa đôi.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-10",
    "titleVi": "Đổi Xe hút Hậu vào đúng điểm Mã chiếu đôi",
    "difficultyElo": 1510,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "5rk1/p5pp/3bp3/7n/8/1P5P/P5P1/1Q3R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [h1] bị kẹt cứng trong góc và Tượng Đen đã khóa chặt ô [h2]. Bạn dụ quân chủ lực Trắng vào bẫy thế nào?",
    "hintPieceVi": "Hãy dùng Xe [f8]!",
    "hintVi": "Đưa Xe [f8] ăn xuống [f1] chiếu buộc Hậu Trắng ăn lên [f1], rồi nhảy Mã chiếu bắt Hậu!",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "b1f1",
    "secondSolutionUci": [
      "h5g3"
    ],
    "explanationVi": "Đổi Xe ở [f1] ép Hậu Trắng bước vào ô sáng cùng màu Vua [h1], dính đòn Mã nhảy [g3] chiếu bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-11",
    "titleVi": "Thí Hậu xóa Xe chắn mở đòn Mã chĩa đôi",
    "difficultyElo": 1660,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/pp1q3p/4p1p1/5r2/3PN3/5Q1P/PP3PP1/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Đen [f5] đang khóa chặt điểm nhảy chiến lược trước mặt Vua Đen. Bạn phá bỏ chốt chặn này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Đưa Hậu [f3] ăn thẳng Xe [f5] ép Tốt Đen ăn lại, rồi nhảy Mã chiếu bắt gọn Hậu [d7]!",
    "solutionUci": [
      "f3f5"
    ],
    "opponentReplyUci": "g6f5",
    "secondSolutionUci": [
      "e4f6"
    ],
    "explanationVi": "Thí Hậu ăn Xe [f5] dọn sạch quân canh ô [f6], cho phép Mã nhảy chiếu thu lại Hậu Đen và lãi trọn một Xe.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-12",
    "titleVi": "Thí Hậu ăn Xe hút Vua ra giữa lưới Mã",
    "difficultyElo": 1830,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/1q3ppp/p2p4/1n6/8/5RP1/PPQ3KP/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Trắng [f3] chỉ được mỗi Vua [g2] bảo vệ còn Hậu [c2] đứng rời rạc. Bạn tung đòn thí quân nào để lật cờ?",
    "hintPieceVi": "Hãy dùng Hậu [b7]!",
    "hintVi": "Đưa Hậu [b7] ăn thẳng Xe [f3] chiếu buộc Vua Trắng ăn lên [f3], rồi nhảy Mã chiếu bắt Hậu!",
    "solutionUci": [
      "b7f3"
    ],
    "opponentReplyUci": "g2f3",
    "secondSolutionUci": [
      "b5d4"
    ],
    "explanationVi": "Thí Hậu diệt Xe [f3] kéo Vua Trắng ra ô trống, để Mã nhảy [d4] chiếu chĩa đôi thu lại Hậu và lãi nguyên một Xe.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-01",
    "titleVi": "Dùng Tốt công kích Mã đang bị ghim dọc",
    "difficultyElo": 415,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4k3/pp4pp/3p4/4n3/8/8/PP3PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Đen [e5] đang bị ghim cứng trước mặt Vua [e8] nên không thể nhúc nhích. Bạn bắt quân Mã này thế nào?",
    "hintPieceVi": "Hãy dùng Tốt [f2]!",
    "hintVi": "Đẩy Tốt [f2] lên [f4] tấn công trực tiếp quân Mã [e5] đang bị ghim không thể chạy!",
    "solutionUci": [
      "f2f4"
    ],
    "explanationVi": "Mã [e5] bị ghim tuyệt đối vào Vua [e8] nên đành đứng yên chịu mất trước nước Tốt tiến lên [f4].",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-02",
    "titleVi": "Tượng ghim chết Xe trên đường chéo tối",
    "difficultyElo": 535,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "8/p3b1kp/1p3pp1/8/3R4/5PP1/PP5P/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Trắng [d4] và Vua Trắng [g1] đang nằm thẳng hàng trên đường chéo tối. Bạn khóa chặt Xe Trắng bằng cách nào?",
    "hintPieceVi": "Hãy dùng Tượng [e7]!",
    "hintVi": "Đưa Tượng [e7] ra [c5] nhờ Tốt [b6] bảo vệ để ghim cứng Xe Trắng [d4] vào Vua [g1]!",
    "solutionUci": [
      "e7c5"
    ],
    "explanationVi": "Tượng ra [c5] được Tốt [b6] giữ chắc, ghim tuyệt đối khiến Xe [d4] không thể chạy thoát.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-03",
    "titleVi": "Xe chiếm cột mở ghim cứng Hậu vào Vua",
    "difficultyElo": 645,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4k3/pp3ppp/2p1q3/8/8/5N2/PP3PPP/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [e6] đang đứng thẳng cột dọc ngay trước Vua Đen [e8] chưa nhập thành. Bạn trừng phạt vị trí này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Đưa Xe [d1] sang [e1] ghim cứng Hậu Đen [e6] vào Vua [e8] nhờ có Mã [f3] canh gác!",
    "solutionUci": [
      "d1e1"
    ],
    "explanationVi": "Xe sang [e1] tạo đòn ghim dọc chí mạng: Hậu Đen không thể rời cột [e] và chỉ đổi được lấy Xe.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-04",
    "titleVi": "Ăn quân miễn phí nhờ Tốt bảo vệ bị ghim",
    "difficultyElo": 765,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "6k1/pp3ppp/3p4/2b3q1/8/6NP/PP3PP1/3Q2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Mã Trắng [g3] tưởng như được Tốt [f2] bảo vệ, nhưng hãy nhìn kỹ đường ngắm của Tượng Đen [c5]. Bạn chớp thời cơ thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [g5]!",
    "hintVi": "Đưa Hậu [g5] ăn thẳng Mã [g3] vì Tốt [f2] đã bị Tượng [c5] ghim cứng vào Vua [g1]!",
    "solutionUci": [
      "g5g3"
    ],
    "explanationVi": "Tốt [f2] bị Tượng [c5] ghim tuyệt đối vào Vua [g1] nên chỉ là quân bảo vệ ảo, giúp Hậu Đen ăn trắng Mã [g3].",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-05",
    "titleVi": "Tượng ghim Hậu Đen trước mặt Vua trung tâm",
    "difficultyElo": 915,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4k2r/1p1q1ppp/p7/8/P7/8/1P2BPPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [d7] đang che ngay trước Vua [e8] trên đường chéo sáng. Bạn tung nước khóa chặt Hậu Đen thế nào?",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Đưa Tượng [e2] lên [b5] nhờ Tốt [a4] bảo vệ để ghim cứng Hậu Đen [d7] vào Vua [e8]!",
    "solutionUci": [
      "e2b5"
    ],
    "explanationVi": "Tượng lên [b5] có Tốt [a4] bảo vệ nên Hậu Đen không thể thoát khỏi đường ghim vào Vua [e8].",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-06",
    "titleVi": "Đổi Xe hút Hậu Trắng vào đường Tượng ghim",
    "difficultyElo": 1030,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "2r2bk1/1p3ppp/8/p7/8/2R5/P4PPP/2Q1K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [e1] vẫn đứng giữa bàn cờ ngay trên đường chéo sau lưng Xe [c3]. Bạn giăng bẫy ghim bắt Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Đưa Xe [c8] ăn xuống Xe [c3] ép Hậu Trắng ăn lên [c3], rồi đưa Tượng ra ghim cứng Hậu!",
    "solutionUci": [
      "c8c3"
    ],
    "opponentReplyUci": "c1c3",
    "secondSolutionUci": [
      "f8b4"
    ],
    "explanationVi": "Đổi Xe ở [c3] hút Hậu Trắng lên đường chéo để Tượng xuống [b4] có Tốt [a5] giữ chắc ghim bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-07",
    "titleVi": "Đổi Xe hút Hậu Đen vào thế Tượng ghim chéo",
    "difficultyElo": 1145,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "2q1k3/p4ppp/2r5/8/P7/8/1P2BPPP/2R3K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Đen [c6] đang che chắn đường chéo sáng dẫn tới Vua [e8]. Bạn dụ quân chủ lực Đen vào thế bị ghim thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Đưa Xe [c1] ăn thẳng Xe [c6] buộc Hậu Đen ăn xuống [c6], rồi đưa Tượng lên ghim bắt Hậu!",
    "solutionUci": [
      "c1c6"
    ],
    "opponentReplyUci": "c8c6",
    "secondSolutionUci": [
      "e2b5"
    ],
    "explanationVi": "Đổi Xe ở [c6] buộc Hậu Đen bước vào đường chéo để Tượng lên [b5] được Tốt [a4] giữ chắc ghim bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-08",
    "titleVi": "Khoét vào góc Vua nhờ Tốt phòng thủ bị ghim",
    "difficultyElo": 1250,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "6k1/1b3ppp/p7/8/7q/7P/PP4P1/3QR2K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tượng Đen [b7] đang ghim cứng Tốt [g2] vào Vua góc [h1]. Bạn khoét thủng lá chắn cánh Vua thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Đưa Hậu [h4] ăn Tốt [h3] chiếu vì Tốt [g2] bị ghim không thể ăn lại, rồi chiếu hết ở [g2]!",
    "solutionUci": [
      "h4h3"
    ],
    "opponentReplyUci": "h1g1",
    "secondSolutionUci": [
      "h3g2"
    ],
    "explanationVi": "Tốt [g2] bị Tượng [b7] ghim tuyệt đối vào Vua [h1] nên Hậu Đen ăn [h3] an toàn rồi dứt điểm ở [g2].",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-09",
    "titleVi": "Đổi Xe hút Hậu Đen lên cột dọc bị ghim chết",
    "difficultyElo": 1380,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3k4/pp1q1ppp/8/3r4/8/2N5/PP3PPP/3RR1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [d8] đứng ngay trên cột dọc sau lưng Hậu [d7] và Xe [d5]. Bạn khai thác sự chồng chéo này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Đưa Xe [d1] ăn thẳng Xe [d5] buộc Hậu Đen ăn lên [d5], rồi kéo Xe còn lại sang ghim chết Hậu!",
    "solutionUci": [
      "d1d5"
    ],
    "opponentReplyUci": "d7d5",
    "secondSolutionUci": [
      "e1d1"
    ],
    "explanationVi": "Đổi Xe ở [d5] kéo Hậu Đen ra đứng trước Vua [d8], để Xe sang [d1] có Mã [c3] giữ chắc ghim bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-10",
    "titleVi": "Đổi Xe hút Hậu Trắng vào trục ghim dọc cột giữa",
    "difficultyElo": 1520,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3rr1k1/pp3pp1/5n1p/8/6q1/3P4/PP2RPPP/3QK3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [e1] chưa kịp nhập thành và chỉ có Xe [e2] che chắn trước mặt. Bạn tạo đòn ghim bắt Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Đưa Xe [e8] ăn xuống Xe [e2] chiếu buộc Hậu Trắng ăn lên [e2], rồi kéo Xe còn lại sang ghim Hậu!",
    "solutionUci": [
      "e8e2"
    ],
    "opponentReplyUci": "d1e2",
    "secondSolutionUci": [
      "d8e8"
    ],
    "explanationVi": "Đổi Xe ở [e2] có Hậu [g4] yểm trợ buộc Hậu Trắng ăn lên, dính ngay đòn Xe sang [e8] ghim bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-11",
    "titleVi": "Thí Hậu công phá góc Vua nhờ Tốt hàng bảy bị ghim",
    "difficultyElo": 1670,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3q2r1/R5pk/p3p2p/5P2/8/4QNR1/PP4PP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Trắng [a7] đang ghim cứng Tốt Đen [g7] vào Vua [h7]. Bạn tung đòn thí quân sấm sét nào để chiếu hết?",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Đưa Hậu [e3] ăn Tốt [h6] chiếu thí quân vì Tốt [g7] bị ghim, rồi kéo Xe sang chiếu hết!",
    "solutionUci": [
      "e3h6"
    ],
    "opponentReplyUci": "h7h6",
    "secondSolutionUci": [
      "g3h3"
    ],
    "explanationVi": "Tốt [g7] bị Xe [a7] ghim cứng vào Vua nên không thể ăn Hậu, buộc Vua Đen ăn lên [h6] và bị Xe chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-12",
    "titleVi": "Chồng Xe phá Tượng rồi khóa cứng Xe trước Vua",
    "difficultyElo": 1825,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3r2k1/pp2bpp1/7p/3r4/N7/8/PPPB2PP/2KR4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [c1] và Tượng [d2] cùng nằm trên đường chéo sáng hướng ra cánh Vua. Bạn bẻ gãy chốt phòng thủ này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Đưa Xe [d5] ăn thẳng Tượng [d2] buộc Xe Trắng ăn lên [d2], rồi đưa Tượng ra ghim chết Xe!",
    "solutionUci": [
      "d5d2"
    ],
    "opponentReplyUci": "d1d2",
    "secondSolutionUci": [
      "e7g5"
    ],
    "explanationVi": "Thí Xe ăn Tượng [d2] kéo Xe Trắng vào đường ghim tuyệt đối của Tượng [g5], giúp Đen bắt chết Xe ở nước sau.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-01",
    "titleVi": "Xe chiếu dọc xuyên qua Vua bắt Xe sau lưng",
    "difficultyElo": 410,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "4r3/5ppp/8/4k3/8/8/5PPP/R5K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [e5] và Xe Đen [e8] đang đứng thẳng hàng trên cột giữa. Bạn tung nước chiếu nào để thu gọn Xe Đen?",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Đưa Xe [a1] sang [e1] chiếu xiên Vua [e5], buộc Vua né sang bên để ăn Xe [e8]!",
    "solutionUci": [
      "a1e1"
    ],
    "explanationVi": "Xe chiếu dọc cột [e] buộc Vua Đen phải tránh đường, bỏ mặc Xe [e8] phía sau bị ăn gọn.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-02",
    "titleVi": "Tượng chiếu xiên chéo bắt trọn Xe góc",
    "difficultyElo": 530,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/p5kp/2p1bpp1/8/8/5KP1/PP5P/7R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [f3] đang đứng che ngay trước Xe góc [h1] trên đường chéo lớn. Bạn đâm xuyên trục chéo này thế nào?",
    "hintPieceVi": "Hãy dùng Tượng [e6]!",
    "hintVi": "Đưa Tượng [e6] vào [d5] chiếu xiên Vua [f3] nhờ Tốt [c6] giữ chắc, rồi ăn Xe [h1]!",
    "solutionUci": [
      "e6d5"
    ],
    "explanationVi": "Tượng vào [d5] chiếu xuyên qua Vua Trắng [f3] xuống thẳng Xe góc [h1] phía sau.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-03",
    "titleVi": "Hậu chiếu xiên ngang thu gọn Hậu đối phương",
    "difficultyElo": 640,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/p7/1p5p/1q3k2/8/6P1/PP5P/3Q2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [f5] đang đứng chắn trước Hậu Đen [b5] trên cùng hàng ngang số 5. Bạn tung nước chiếu nào để bắt Hậu?",
    "hintPieceVi": "Hãy dùng Hậu [d1]!",
    "hintVi": "Đưa Hậu [d1] vọt lên [h5] chiếu xiên ngang Vua [f5], buộc Vua tránh đường để ăn Hậu [b5]!",
    "solutionUci": [
      "d1h5"
    ],
    "explanationVi": "Hậu lên [h5] chiếu dọc hàng ngang số 5 ép Vua Đen rời trục, để lộ Hậu [b5] phía sau.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-04",
    "titleVi": "Xe cắt ngang hàng hai xiên Vua bắt Xe",
    "difficultyElo": 770,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "7r/6k1/p4pp1/8/5P2/1P4P1/R4K2/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [f2] và Xe Trắng [a2] đang lộ diện trên cùng hàng ngang số 2. Bạn khai thác đường ngang trống này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [h8]!",
    "hintVi": "Đưa Xe [h8] lao xuống [h2] chiếu xiên Vua [f2], buộc Vua tránh ra để thu gọn Xe [a2]!",
    "solutionUci": [
      "h8h2"
    ],
    "explanationVi": "Xe xuống [h2] chiếu xuyên qua Vua Trắng [f2] sang tận cánh Hậu để bắt gọn Xe [a2].",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-05",
    "titleVi": "Tượng chiếu xiên đường chéo lớn bắt trọn Xe góc",
    "difficultyElo": 910,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r7/5p1p/p3p1p1/3k4/8/P1P5/1P2BPPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [d5] đã tiến ra giữa bàn cờ ngay trên đường chéo lớn trước Xe [a8]. Bạn đâm xuyên đường chéo này thế nào?",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Đưa Tượng [e2] lên [f3] chiếu xiên Vua [d5] nhờ Tốt [g2] bảo vệ để bắt gọn Xe góc [a8]!",
    "solutionUci": [
      "e2f3"
    ],
    "explanationVi": "Tượng lên [f3] chiếu buộc Vua Đen [d5] phải né khỏi đường chéo dài, bỏ lại Xe [a8] phía sau.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-06",
    "titleVi": "Đổi Xe ép Vua bước ra cột biên dính đòn xiên Hậu",
    "difficultyElo": 1025,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "4r3/pb3kpQ/3p4/8/8/1P6/P2P1P2/4R1K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [h7] đang xâm nhập sâu trên cột biên không có lối lùi. Bạn ép Vua Trắng tự bước ra trước Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Đưa Xe [e8] ăn xuống [e1] chiếu buộc Vua Trắng lên [h2], rồi tạt Xe sang [h1] chiếu xiên bắt Hậu!",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "g1h2",
    "secondSolutionUci": [
      "e1h1"
    ],
    "explanationVi": "Đổi Xe chiếu ở [e1] đẩy Vua Trắng ra [h2], để Xe sang [h1] có Tượng [b7] yểm trợ chiếu xiên bắt Hậu [h7].",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-07",
    "titleVi": "Đổi Xe dồn Vua Đen ra biên chịu đòn xiên dọc",
    "difficultyElo": 1140,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "4r1k1/p2p1p2/1p6/8/8/3P4/PB3KPq/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [h2] đang đứng chơ vơ ở cuối cột biên. Bạn buộc Vua Đen bước ra đúng trục ngắm dọc thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Đưa Xe [e1] ăn thẳng Xe [e8] chiếu buộc Vua Đen xuống [h7], rồi tạt Xe sang [h8] chiếu xiên!",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "g8h7",
    "secondSolutionUci": [
      "e8h8"
    ],
    "explanationVi": "Đòn đổi Xe ở [e8] đẩy Vua Đen ra [h7], giúp Xe sang [h8] được Tượng [b2] giữ chắc chiếu xiên bắt Hậu [h2].",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-08",
    "titleVi": "Chiếu hàng đáy đẩy Vua lên trục ngang dính đòn xiên",
    "difficultyElo": 1245,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "3r3r/6k1/p4pp1/8/6n1/1P6/Q3PP2/3R1K2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [a2] đang đứng lẻ loi trên hàng ngang số 2. Bạn dồn Vua Trắng bước lên cùng hàng ngang với Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Đưa Xe [d8] ăn xuống [d1] chiếu ép Vua Trắng lên [g2], rồi đưa Xe còn lại xuống chiếu xiên ngang!",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "f1g2",
    "secondSolutionUci": [
      "h8h2"
    ],
    "explanationVi": "Đổi Xe ở [d1] ép Vua Trắng bước lên [g2], mở hàng ngang số 2 cho Xe xuống [h2] có Mã [g4] giữ chắc chiếu xiên bắt Hậu.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-09",
    "titleVi": "Chồng Xe ép Vua Đen bước xuống hàng bảy dính đòn xiên",
    "difficultyElo": 1375,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "4rk2/q4p1p/1bP5/p7/8/3R4/P3RPPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen đứng lẻ loi ở [a7] còn cặp Xe Trắng đã chồng cột [e]. Bạn phối hợp ba Xe thế nào để bắt gọn Hậu Đen?",
    "hintPieceVi": "Hãy dùng Xe [e2]!",
    "hintVi": "Đưa Xe [e2] ăn thẳng Xe [e8] chiếu buộc Vua Đen xuống [g7], rồi đưa Xe [d3] lên [d7] chiếu xiên!",
    "solutionUci": [
      "e2e8"
    ],
    "opponentReplyUci": "f8g7",
    "secondSolutionUci": [
      "d3d7"
    ],
    "explanationVi": "Đổi Xe ở [e8] đẩy Vua Đen xuống [g7], mở toang hàng ngang số 7 cho Xe lên [d7] chiếu xiên bắt Hậu [a7].",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-10",
    "titleVi": "Chồng Xe ép Vua Trắng bước lên hàng hai dính đòn xiên",
    "difficultyElo": 1515,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "4r1k1/p3rppp/3r4/8/P7/1Bp5/Q4P1P/4RK2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng đứng chơ vơ ở [a2] trong khi cặp Xe Đen đã làm chủ cột [e]. Bạn ép Vua Trắng bước lên trục ngang thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e7]!",
    "hintVi": "Đưa Xe [e7] ăn xuống Xe [e1] chiếu ép Vua Trắng lên [g2], rồi đưa Xe [d6] xuống [d2] chiếu xiên!",
    "solutionUci": [
      "e7e1"
    ],
    "opponentReplyUci": "f1g2",
    "secondSolutionUci": [
      "d6d2"
    ],
    "explanationVi": "Đổi Xe ở [e1] buộc Vua Trắng bước lên [g2], mở đường cho Xe Đen xuống [d2] chiếu xiên bắt trọn Hậu [a2].",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-11",
    "titleVi": "Đổi Xe góc dồn Vua vào đúng đường Tượng chiếu xiên Hậu",
    "difficultyElo": 1665,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r1k5/1pp3p1/7p/7B/8/5P1q/1P4PP/R5K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [c8] bị hai Tốt nhà chặn sườn còn Hậu Đen dâng sâu ở [h3]. Bạn phối hợp Xe và Tượng bắt Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Đưa Xe [a1] ăn thẳng Xe [a8] chiếu buộc Vua Đen ra [d7], rồi đưa Tượng xuống [g4] chiếu xiên!",
    "solutionUci": [
      "a1a8"
    ],
    "opponentReplyUci": "c8d7",
    "secondSolutionUci": [
      "h5g4"
    ],
    "explanationVi": "Đổi Xe ở [a8] ép Vua Đen bước ra [d7], nằm thẳng hàng với Hậu [h3] trước cú chiếu xiên của Tượng ở [g4].",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-12",
    "titleVi": "Đổi Xe góc ép Vua Trắng bước vào trục Tượng xiên Hậu",
    "difficultyElo": 1820,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r5k1/1p4pp/5p1Q/8/7b/7P/1PP3P1/R1K5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [c1] bị kẹt sau hai Tốt cánh Hậu trong khi Hậu Trắng đứng lẻ loi ở [h6]. Bạn giăng đòn xiên quyết định thế nào?",
    "hintPieceVi": "Hãy dùng Xe [a8]!",
    "hintVi": "Đưa Xe [a8] ăn xuống [a1] chiếu ép Vua Trắng ra [d2], rồi đưa Tượng lên [g5] chiếu xiên!",
    "solutionUci": [
      "a8a1"
    ],
    "opponentReplyUci": "c1d2",
    "secondSolutionUci": [
      "h4g5"
    ],
    "explanationVi": "Đổi Xe ở [a1] dồn Vua Trắng lên [d2], tạo đường chéo hoàn hảo cho Tượng lên [g5] chiếu xiên thu gọn Hậu [h6].",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-01",
    "titleVi": "Nhấc Tượng chiếu mở bắt gọn Hậu Đen",
    "difficultyElo": 430,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4k3/pp3ppp/8/2q5/8/4B3/PP3PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Tượng Trắng [e3] đang đứng chắn giữa Xe [e1] và Vua Đen [e8], còn Hậu Đen ở ngay [c5]. Bạn dứt điểm thế nào?",
    "hintPieceVi": "Hãy dùng Tượng [e3]!",
    "hintVi": "Đưa Tượng [e3] ăn thẳng Hậu Đen [c5] để mở đường cho Xe [e1] chiếu Vua [e8]!",
    "solutionUci": [
      "e3c5"
    ],
    "explanationVi": "Tượng ăn Hậu [c5] đồng thời mở cột [e] cho Xe chiếu Vua, khiến Đen không kịp ăn lại Tượng.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-02",
    "titleVi": "Mã rời trục chiếu mở thu trọn Hậu Trắng",
    "difficultyElo": 585,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4r1k1/pp3ppp/8/8/4n3/8/PP1Q1PPP/4K2R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Mã Đen [e4] đang chắn đường ngắm của Xe [e8] xuống Vua Trắng [e1]. Bạn tung đòn chiếu mở thế nào để bắt Hậu [d2]?",
    "hintPieceVi": "Hãy dùng Mã [e4]!",
    "hintVi": "Nhảy Mã [e4] ăn thẳng Hậu Trắng [d2] đồng thời mở cột [e] cho Xe [e8] chiếu Vua [e1]!",
    "solutionUci": [
      "e4d2"
    ],
    "explanationVi": "Mã ăn Hậu [d2] tạo đòn chiếu mở bằng Xe [e8], buộc Vua Trắng phải đỡ chiếu trước nên mất trắng Hậu.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-03",
    "titleVi": "Mã ăn Tốt chiếu mở rình bắt Hậu góc biên",
    "difficultyElo": 720,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4k3/qp3ppp/2p5/4N3/8/8/PP3PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Trắng [e1] đang ngắm thẳng Vua Đen [e8] xuyên qua Mã [e5], còn Hậu Đen nằm ở [a7]. Bạn phối hợp bắt Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Nhảy Mã [e5] ăn Tốt [c6] mở đường cho Xe [e1] chiếu Vua đồng thời ngắm bắt Hậu [a7]!",
    "solutionUci": [
      "e5c6"
    ],
    "explanationVi": "Mã ăn [c6] mở cột [e] chiếu Vua Đen, buộc Vua phải chạy và bỏ mặc Hậu [a7] cho Mã thu gọn.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-04",
    "titleVi": "Tốt tiến chiếu mở bằng Tượng đồng thời bắt Hậu",
    "difficultyElo": 830,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "r5k1/pb3ppp/1p6/8/4p3/8/PP1Q1P1P/R6K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tốt Đen [e4] đang che đường chéo lớn từ Tượng [b7] xuống Vua góc [h1]. Bạn kích hoạt hỏa lực ẩn này thế nào?",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Đẩy Tốt [e4] xuống [e3] mở đường cho Tượng [b7] chiếu Vua [h1] đồng thời tấn công Hậu [d2]!",
    "solutionUci": [
      "e4e3"
    ],
    "explanationVi": "Tốt xuống [e3] vừa mở đường chéo cho Tượng chiếu Vua [h1] vừa đe dọa ăn thẳng Hậu Trắng [d2].",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-05",
    "titleVi": "Chiếu đôi bằng Mã và Xe khóa cứng Vua trung tâm",
    "difficultyElo": 940,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "3qkb2/3p1pBp/4N3/8/8/6P1/5PKP/q3R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Trắng [e1] đang bị đe dọa nhưng Vua Đen [e8] lại bị vây kín bởi quân nhà. Bạn tung cú chiếu đôi chiếu hết thế nào?",
    "hintPieceVi": "Hãy dùng Mã [e6]!",
    "hintVi": "Nhảy Mã [e6] vào [c7] tạo đòn chiếu đôi cùng Xe [e1] khiến Vua Đen [e8] không còn ô thoát!",
    "solutionUci": [
      "e6c7"
    ],
    "explanationVi": "Trước đòn chiếu đôi của Mã [c7] và Xe [e1], Đen không thể ăn Xe mà Vua [e8] cũng hết sạch đường chạy.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-06",
    "titleVi": "Phối hợp Xe và Tượng chiếu mở tước đoạt Hậu",
    "difficultyElo": 1080,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "6k1/1b3p1p/p2Q2p1/6r1/8/1P2P3/P5PP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Đen [g5] và Tượng [b7] đang hội tụ hỏa lực vào điểm yếu [g2] trước Vua Trắng. Bạn mở máy quét bắt Hậu [d6] thế nào?",
    "hintPieceVi": "Hãy dùng Xe [g5]!",
    "hintVi": "Đưa Xe [g5] ăn xuống [g2] chiếu ép Vua vào góc [h1], rồi kéo Xe sang chiếu mở bắt Hậu!",
    "solutionUci": [
      "g5g2"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "g2d2"
    ],
    "explanationVi": "Sau khi ép Vua Trắng vào góc [h1], Xe Đen tạt sang [d2] mở đường cho Tượng chiếu Vua và bắt gọn Hậu [d6].",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-07",
    "titleVi": "Xe công phá cánh Vua rồi chiếu mở thu gọn Hậu",
    "difficultyElo": 1210,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/p5pp/1p2p3/8/6R1/3q2P1/PB3P1P/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Trắng [g4] và Tượng [b2] đang nhắm thẳng vào ô [g7] trước mặt Vua Đen. Bạn tung liên hoàn chiếu mở bắt Hậu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [g4]!",
    "hintVi": "Đưa Xe [g4] ăn Tốt [g7] chiếu ép Vua vào [h8], rồi kéo Xe sang chiếu mở bắt Hậu [d3]!",
    "solutionUci": [
      "g4g7"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "g7d7"
    ],
    "explanationVi": "Xe ăn [g7] dồn Vua Đen vào góc [h8], rồi tạt sang [d7] mở đường cho Tượng chiếu Vua để ăn gọn Hậu [d3].",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-08",
    "titleVi": "Đột phá góc Vua rồi tung chiếu đôi dứt điểm",
    "difficultyElo": 1330,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "6k1/1b3ppp/p5r1/8/5b2/3Q4/PP3PPP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hai Tượng Đen cùng Xe [g6] đã chĩa mũi nhọn về phía góc Vua Trắng. Bạn kết liễu ván cờ trong hai nước thế nào?",
    "hintPieceVi": "Hãy dùng Xe [g6]!",
    "hintVi": "Đưa Xe [g6] ăn xuống [g2] chiếu ép Vua vào [h1], rồi ăn tiếp sang [h2] chiếu đôi chiếu hết!",
    "solutionUci": [
      "g6g2"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "g2h2"
    ],
    "explanationVi": "Xe ăn [g2] dồn Vua vào góc [h1] rồi ăn sang [h2] có Tượng [f4] giữ chắc, cùng Tượng [b7] tạo cú chiếu đôi không thể đỡ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-09",
    "titleVi": "Khoan thủng hàng bảy rồi chiếu đôi kết liễu góc Vua",
    "difficultyElo": 1435,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/pp3ppp/8/q4B2/8/6R1/PB3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Cặp Tượng Trắng và Xe [g3] đang hội tụ hỏa lực vào góc Vua Đen. Bạn tung đòn khoan thủng cánh Vua thế nào?",
    "hintPieceVi": "Hãy dùng Xe [g3]!",
    "hintVi": "Đưa Xe [g3] ăn lên [g7] chiếu ép Vua vào góc [h8], rồi ăn sang [h7] chiếu đôi chiếu hết!",
    "solutionUci": [
      "g3g7"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "g7h7"
    ],
    "explanationVi": "Xe ăn [g7] rồi tạt sang [h7] được Tượng [f5] giữ chắc, cùng Tượng [b2] tạo đòn chiếu đôi chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-10",
    "titleVi": "Chiếu đôi phá vây rồi hạ gục hàng đáy",
    "difficultyElo": 1540,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/pp4pp/8/2b5/8/8/PPQ2nPP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tượng Đen [c5] đang bị Hậu Trắng [c2] dọa ăn ngay nếu chiếu mở thông thường. Bạn dùng cú chiếu đôi nào để lật thế cờ?",
    "hintPieceVi": "Hãy dùng Mã [f2]!",
    "hintVi": "Nhảy Mã [f2] ra [h3] chiếu đôi ép Vua vào góc [h1], mở cột dọc cho Xe ăn xuống chiếu hết!",
    "solutionUci": [
      "f2h3"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "f8f1"
    ],
    "explanationVi": "Nhảy Mã ra [h3] tạo chiếu đôi khiến Hậu Trắng không kịp ăn Tượng [c5], mở toang cột [f] cho Xe xuống [f1] chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-11",
    "titleVi": "Chiếu đôi khóa phản công mở cột cho Xe kết liễu",
    "difficultyElo": 1690,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/1pq2Npp/p7/8/2B5/8/PP4PP/5RK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Tượng Trắng [c4] đang bị Hậu Đen [c7] ngắm bắt nên mọi nước chiếu mở đơn lẻ đều thất bại. Bạn dứt điểm thế nào?",
    "hintPieceVi": "Hãy dùng Mã [f7]!",
    "hintVi": "Nhảy Mã [f7] ra [h6] chiếu đôi buộc Vua Đen vào [h8], mở thông cột [f] cho Xe chiếu hết!",
    "solutionUci": [
      "f7h6"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "f1f8"
    ],
    "explanationVi": "Chiếu đôi bằng Mã [h6] và Tượng [c4] buộc Vua Đen dạt vào [h8], để Xe Trắng lao lên [f8] chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-12",
    "titleVi": "Thí Hậu hút Vua ra cột mở hứng đòn chiếu mở chiếu hết",
    "difficultyElo": 1840,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4r1k1/5ppp/8/8/3pb2N/PP5b/1QPP1P2/3KR2q b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Trắng [e1] là lá chắn duy nhất che chắn trước Vua [d1] giữa vòng vây hai Tượng Đen. Bạn tung đòn thí quân nào để khép lưới?",
    "hintPieceVi": "Hãy dùng Hậu [h1]!",
    "hintVi": "Đưa Hậu [h1] ăn thẳng Xe [e1] chiếu ép Vua Trắng ăn sang [e1], rồi rút Tượng chiếu mở chiếu hết!",
    "solutionUci": [
      "h1e1"
    ],
    "opponentReplyUci": "d1e1",
    "secondSolutionUci": [
      "e4f3",
      "e4c2"
    ],
    "explanationVi": "Thí Hậu ở [e1] hút Vua Trắng ra đúng cột mở của Xe [e8], để Tượng rút ra [f3] vừa chiếu mở vừa khóa kín ô [d1].",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-01",
    "titleVi": "Khai thác Hậu Đen quá tải canh giữ hàng đáy",
    "difficultyElo": 435,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3q2k1/p1b2ppp/8/1N6/8/7P/P2B1PP1/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [d8] vừa phải canh hàng tám chống chiếu hết vừa phải giữ Tượng [c7]. Bạn trừng phạt sự quá tải này thế nào?",
    "hintPieceVi": "Hãy dùng Mã [b5]!",
    "hintVi": "Nhảy Mã [b5] ăn thẳng Tượng [c7] vì Hậu Đen không dám rời hàng tám bảo vệ ô [e8]!",
    "solutionUci": [
      "b5c7"
    ],
    "explanationVi": "Nếu Hậu Đen ăn lại ở [c7] sẽ bị Xe Trắng chiếu hết ngay tại [e8], nên Trắng thắng gọn Tượng [c7].",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-02",
    "titleVi": "Bắt Tượng miễn phí khi Hậu Trắng bận canh hàng đáy",
    "difficultyElo": 590,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4rrk1/p4ppp/8/8/1n3B2/8/P1B2PPP/3Q2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [d1] đang là chốt chặn duy nhất bảo vệ hàng đáy nhưng còn phải giữ cả Tượng [c2]. Bạn chớp cơ hội thế nào?",
    "hintPieceVi": "Hãy dùng Mã [b4]!",
    "hintVi": "Nhảy Mã [b4] ăn thẳng Tượng [c2] vì Hậu Trắng không dám rời hàng đáy để ăn lại!",
    "solutionUci": [
      "b4c2"
    ],
    "explanationVi": "Hậu Trắng bị trói vào nhiệm vụ giữ ô [e1] chống chiếu hết nên không thể ăn Mã ở [c2].",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-03",
    "titleVi": "Ăn Xe góc nhờ Hậu Đen bận canh điểm chiếu hết",
    "difficultyElo": 725,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "r4qk1/1p3p1p/6pB/8/3Q4/1P4PP/5P1K/R7 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [f8] đang phải gánh cùng lúc hai nhiệm vụ bảo vệ ô tử địa [g7] và Xe góc [a8]. Bạn đánh sập mắt xích nào?",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Đưa Xe [a1] ăn thẳng Xe [a8] vì nếu Hậu Đen ăn sang sẽ bị chiếu hết ngay ở [g7]!",
    "solutionUci": [
      "a1a8"
    ],
    "explanationVi": "Hậu Đen bị quá tải giữ ô [g7] nên không thể ăn lại ở [a8], giúp Trắng thu trọn một Xe.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-04",
    "titleVi": "Phá vỡ thế phòng thủ quá tải của Hậu Trắng",
    "difficultyElo": 835,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "r7/5p1k/1p4pp/3q4/8/6Pb/1P3P1P/R4QK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [f1] đang phải gồng mình giữ cả điểm chiếu hết [g2] lẫn Xe góc [a1]. Bạn khoét vào điểm yếu quá tải này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [a8]!",
    "hintVi": "Đưa Xe [a8] ăn thẳng Xe [a1] vì nếu Hậu Trắng ăn sang sẽ bị chiếu hết ngay ở [g2]!",
    "solutionUci": [
      "a8a1"
    ],
    "explanationVi": "Xe ăn [a1] thắng trọn một Xe vì Hậu Trắng không thể bỏ ngỏ điểm chiếu hết [g2].",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-05",
    "titleVi": "Ăn Tượng trung tâm nhờ Xe Đen bị trói ở hàng cuối",
    "difficultyElo": 945,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2r3k1/p4ppp/q7/1Rb5/8/6P1/P4PKP/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Đen [c8] vừa phải giữ Tượng [c5] vừa phải canh hàng ngang cuối của Vua [g8]. Bạn khai thác sự quá tải này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [b5]!",
    "hintVi": "Đưa Xe [b5] ăn thẳng Tượng [c5] vì nếu Xe Đen ăn lên sẽ bị chiếu hết ở [d8]!",
    "solutionUci": [
      "b5c5"
    ],
    "explanationVi": "Xe Đen [c8] bị găm chặt ở hàng tám chống chiếu hết nên Trắng ăn gọn Tượng [c5] hoàn toàn miễn phí.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-06",
    "titleVi": "Thí Hậu góc biên kéo Tượng rời ô canh hàng đáy",
    "difficultyElo": 1085,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4r1k1/pp3pp1/q6p/3Q4/8/2B5/2P2PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Chỉ còn mỗi Tượng Trắng [c3] đang gác cổng [e1] chống lại Xe Đen [e8]. Bạn hút quân canh gác này đi chỗ khác thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [a6]!",
    "hintVi": "Đưa Hậu [a6] lao xuống [a1] chiếu thí quân buộc Tượng [c3] ăn về [a1], mở đường cho Xe chiếu hết!",
    "solutionUci": [
      "a6a1"
    ],
    "opponentReplyUci": "c3a1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Thí Hậu ở [a1] đánh lạc hướng Tượng [c3] khỏi đường chéo canh giữ ô [e1], giúp Xe Đen lao xuống chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-07",
    "titleVi": "Thí Hậu kéo Xe Đen rời bỏ điểm yếu trước Vua",
    "difficultyElo": 1215,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3r1r1k/p5pp/3p4/q5N1/2Q5/1B5P/P4PP1/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Đen [f8] đang gác chặt điểm yếu [f7] ngay cạnh Vua góc [h8]. Bạn buộc quân Xe này tự khóa lối Vua thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [c4]!",
    "hintVi": "Đưa Hậu [c4] lao vào [g8] chiếu thí quân ép Xe [f8] ăn sang [g8], rồi nhảy Mã vào [f7] chiếu hết!",
    "solutionUci": [
      "c4g8"
    ],
    "opponentReplyUci": "f8g8",
    "secondSolutionUci": [
      "g5f7"
    ],
    "explanationVi": "Thí Hậu ở [g8] vừa đánh lạc hướng Xe Đen khỏi ô [f7] vừa nhốt kín Vua [h8] cho Mã nhảy vào chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-08",
    "titleVi": "Chiếu hàng đáy kéo Xe rời nhiệm vụ bảo vệ Hậu",
    "difficultyElo": 1335,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3qr3/p4p1k/6pp/8/3Q4/7P/P4PP1/3R2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [d4] chỉ được duy nhất Xe [d1] bảo vệ từ xa. Bạn buộc quân phòng thủ này phải bỏ rơi Hậu nhà thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Đưa Xe [e8] lao xuống [e1] chiếu ép Xe [d1] ăn sang [e1], rồi ăn gọn Hậu Trắng [d4]!",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "d1e1",
    "secondSolutionUci": [
      "d8d4"
    ],
    "explanationVi": "Nước chiếu ở [e1] đánh lạc hướng Xe [d1] khỏi cột dọc, làm Hậu Trắng [d4] mất sạch sự bảo vệ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-09",
    "titleVi": "Đột kích hàng tám kéo Xe Đen buông lỏng Hậu trung tâm",
    "difficultyElo": 1440,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "k2r4/pp5p/6p1/3q4/8/6PP/PP3P1K/2RQ4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [d5] đang kiểm soát trung tâm dưới sự hậu thuẫn duy nhất của Xe [d8]. Bạn bẻ gãy liên kết này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Đưa Xe [c1] lao lên [c8] chiếu ép Xe Đen ăn sang [c8], làm Hậu [d5] mất sạch sự bảo vệ!",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "d8c8",
    "secondSolutionUci": [
      "d1d5"
    ],
    "explanationVi": "Chiếu ở [c8] buộc Xe Đen rời cột [d], bỏ mặc Hậu [d5] ở trung tâm cho Hậu Trắng thu gọn.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-10",
    "titleVi": "Đổi Xe kéo Hậu Trắng rời hàng hai mở cửa chiếu hết",
    "difficultyElo": 1545,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2r3k1/p4ppp/8/6q1/7n/P3P3/1P1Q3P/2R4K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [d2] đang canh giữ ngang hàng hai ngăn Đen dứt điểm trước mặt Vua [h1]. Bạn nhổ chốt canh này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Đưa Xe [c8] ăn xuống [c1] chiếu buộc Hậu Trắng ăn về [c1], mở toang ô [g2] để chiếu hết!",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "d2c1",
    "secondSolutionUci": [
      "g5g2"
    ],
    "explanationVi": "Đổi Xe chiếu ở [c1] kéo Hậu Trắng tụt xuống hàng đáy, bỏ trống hoàn toàn điểm tử huyệt [g2] cho Hậu Đen chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-11",
    "titleVi": "Đổi Xe hàng tám kéo Hậu Đen bỏ ngỏ điểm chiếu hết",
    "difficultyElo": 1695,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2r4k/1p1q3p/p3p3/7N/6Q1/7P/P4PP1/2R3K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Hậu Đen [d7] đang che giữ ngang hàng bảy trước sức ép của Hậu và Mã Trắng. Bạn đánh lạc hướng đối thủ thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Đưa Xe [c1] ăn thẳng Xe [c8] chiếu buộc Hậu Đen ăn lên [c8], rồi lao Hậu vào [g7] chiếu hết!",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "d7c8",
    "secondSolutionUci": [
      "g4g7"
    ],
    "explanationVi": "Cú chiếu đổi Xe ở [c8] hút Hậu Đen rời khỏi hàng ngang số 7, mở toang ô [g7] cho Hậu Trắng chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-12",
    "titleVi": "Thí Hậu kéo Tốt mở toang đường đan chéo hai Tượng",
    "difficultyElo": 1845,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "5bk1/p1q2pp1/7p/5b2/7Q/2N5/PP1N2P1/2KR4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [c1] bị kẹt cứng giữa các quân nhà và chỉ còn Tốt [b2] canh giữ đường chéo biên. Bạn phá chốt canh này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [c7]!",
    "hintVi": "Đưa Hậu [c7] ăn thẳng Mã [c3] chiếu thí quân buộc Tốt [b2] ăn lên, mở ô cho Tượng chiếu hết!",
    "solutionUci": [
      "c7c3"
    ],
    "opponentReplyUci": "b2c3",
    "secondSolutionUci": [
      "f8a3"
    ],
    "explanationVi": "Thí Hậu ở [c3] đánh lạc hướng Tốt [b2] khỏi cột [b], giúp hai Tượng Đen đan chéo khóa chết Vua Trắng tại [a3].",
    "totalSteps": 2
  },
  {
    "id": "tp-back-01",
    "titleVi": "Xe đột kích hàng tám chiếu hết Vua bị Tốt chắn",
    "difficultyElo": 420,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/pp3ppp/r7/8/8/6P1/PP3P1P/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [g8] đang bị ba Tốt nhà chắn kín lối thoát phía trước mà hàng tám lại bỏ trống. Bạn kết thúc ván cờ thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Đưa Xe [d1] lao thẳng lên [d8] chiếu hết trên hàng ngang cuối cùng!",
    "solutionUci": [
      "d1d8"
    ],
    "explanationVi": "Xe lao lên [d8] chiếu hết ngay lập tức vì dàn Tốt Đen ở hàng bảy đã tự bịt kín đường thoát của Vua.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-02",
    "titleVi": "Xe đánh sập hàng ngang số một bỏ ngỏ",
    "difficultyElo": 575,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "2r5/pp3pkp/6p1/8/Q7/1P6/P4PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Hậu Trắng [a4] mải dâng cao bỏ mặc Vua [g1] chưa mở cửa thoát hiểm ở hàng đáy. Bạn trừng phạt sơ hở này thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Đưa Xe [c8] lao thẳng xuống [c1] chiếu hết Vua Trắng trên hàng đáy!",
    "solutionUci": [
      "c8c1"
    ],
    "explanationVi": "Tốt [b3] đã tự chắn đường về của Hậu [a4], giúp Xe Đen xuống [c1] chiếu hết gọn gàng.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-03",
    "titleVi": "Hậu thọc sâu hàng tám dứt điểm Vua cánh Vua",
    "difficultyElo": 715,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/p4ppp/q7/8/8/1P4P1/P3QP1P/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [g8] đang bị ba Tốt cánh Vua chắn kín phía trước mà không có Xe giữ hàng tám. Bạn kết liễu thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [e2]!",
    "hintVi": "Đưa Hậu [e2] lao thẳng lên [e8] kiểm soát toàn bộ hàng tám để chiếu hết!",
    "solutionUci": [
      "e2e8"
    ],
    "explanationVi": "Hậu Trắng lên [e8] khóa chặt toàn bộ hàng ngang cuối cùng khiến Vua Đen không còn lối thoát.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-04",
    "titleVi": "Tượng khóa ô thở hỗ trợ Xe chiếu hết hàng đáy",
    "difficultyElo": 825,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r4/p4pkp/6p1/8/7b/R7/PP4PP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [g1] tưởng rằng đã có ô trống [f2] để thoát thân, nhưng hãy nhìn đường chéo của Tượng [h4]. Bạn dứt điểm thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Đưa Xe [d8] lao xuống [d1] chiếu hết vì Tượng [h4] đã khóa chặt ô thoát [f2]!",
    "solutionUci": [
      "d8d1"
    ],
    "explanationVi": "Tượng Đen [h4] kiểm soát sẵn ô [f2] biến khoảng trống trước Vua Trắng thành ảo ảnh, giúp Xe xuống [d1] chiếu hết.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-05",
    "titleVi": "Chọn đúng điểm đột nhập tránh Tượng canh hàng tám",
    "difficultyElo": 935,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/p4ppp/1b6/r7/8/6P1/P2R1PKP/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Tượng Đen [b6] đang canh chừng ô [d8] ở hàng cuối. Bạn chọn mũi đột kích nào để chiếu hết không cho đối phương cản phá?",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Đưa Xe [e1] lao thẳng lên [e8] chiếu hết ngoài tầm kiểm soát của Tượng [b6]!",
    "solutionUci": [
      "e1e8"
    ],
    "explanationVi": "Tượng [b6] chỉ giữ được ô tối [d8] mà bất lực trước ô sáng [e8], giúp Xe Trắng chiếu hết ngay.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-06",
    "titleVi": "Chồng đôi hai Xe công phá hàng đáy",
    "difficultyElo": 1075,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "4r3/pp3pkp/4r1p1/8/8/1N6/PP3PPP/2R3K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Cặp Xe Đen đã chồng nòng trên cột mở [e] đối diện hàng đáy đơn độc của Xe Trắng [c1]. Bạn kết thúc ván đấu thế nào?",
    "hintPieceVi": "Hãy dùng Xe [e6]!",
    "hintVi": "Đưa Xe [e6] lao xuống [e1] chiếu buộc Xe Trắng ăn sang, rồi lấy Xe sau ăn xuống chiếu hết!",
    "solutionUci": [
      "e6e1"
    ],
    "opponentReplyUci": "c1e1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Sức mạnh của cặp Xe chồng cột vượt qua một quân phòng thủ duy nhất, quét sạch hàng đáy để chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-07",
    "titleVi": "Thí Hậu xóa sổ Xe canh cửa mở đường xuống hàng tám",
    "difficultyElo": 1205,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "5rk1/p4ppp/1p6/6B1/8/Q6P/P1q2PP1/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Xe Đen [f8] là lá chắn cuối cùng bảo vệ hàng ngang số 8 của Vua [g8]. Bạn đập tan chốt phòng thủ này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [a3]!",
    "hintVi": "Đưa Hậu [a3] ăn thẳng Xe [f8] chiếu thí quân buộc Vua Đen ăn lại, rồi lao Xe lên [d8] chiếu hết!",
    "solutionUci": [
      "a3f8"
    ],
    "opponentReplyUci": "g8f8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Thí Hậu diệt Xe [f8] kéo Vua Đen vào tầm kiểm soát của Tượng [g5], giúp Xe Trắng lên [d8] chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-08",
    "titleVi": "Thí Xe tiêu diệt Mã và kéo Tượng rời ô canh hàng một",
    "difficultyElo": 1325,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "2r1r3/p4pkp/Q5p1/8/8/8/P2B1PPP/2N3K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tượng Trắng [d2] đang gác cả hai cửa ngõ [c1] và [e1] ở hàng đáy. Bạn buộc quân Tượng này bỏ ngỏ một cửa thế nào?",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Đưa Xe [c8] ăn thẳng Mã [c1] chiếu ép Tượng [d2] ăn về [c1], rồi đưa Xe còn lại xuống [e1] chiếu hết!",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "d2c1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Thí Xe ở [c1] kéo Tượng Trắng tụt về góc trái, bỏ trống hoàn toàn ô [e1] cho Xe Đen thứ hai chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-09",
    "titleVi": "Thí Hậu bứng Mã phòng thủ khỏi chốt chặn hàng tám",
    "difficultyElo": 1430,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/5ppp/p1n5/8/8/1Q5P/P1q2PP1/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Đen [c6] đang khéo léo canh giữ ô [d8] ngăn Xe Trắng đột nhập. Bạn bứng quân canh gác này khỏi vị trí thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [b3]!",
    "hintVi": "Đưa Hậu [b3] lao lên [b8] chiếu thí quân buộc Mã [c6] ăn lên [b8], mở ô [d8] cho Xe chiếu hết!",
    "solutionUci": [
      "b3b8"
    ],
    "opponentReplyUci": "c6b8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Thí Hậu ở [b8] hút Mã Đen rời vào góc bàn cờ, giải phóng hoàn toàn ô [d8] cho Xe Trắng chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-10",
    "titleVi": "Thí Hậu xóa sổ Xe giữ hàng đáy trước mặt Mã",
    "difficultyElo": 1535,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "4r1k1/pp1q1pp1/7p/1Q6/2P5/2N5/P4PPP/3R2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Trắng [d1] đang kiểm soát chặt hàng đáy dưới sự bảo vệ của Mã [c3]. Bạn phá hủy lá chắn ngang này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [d7]!",
    "hintVi": "Đưa Hậu [d7] ăn thẳng Xe [d1] chiếu thí quân buộc Mã [c3] ăn về, rồi lao Xe xuống [e1] chiếu hết!",
    "solutionUci": [
      "d7d1"
    ],
    "opponentReplyUci": "c3d1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Sau khi thí Hậu diệt Xe [d1], quân Mã ăn về [d1] không có khả năng đi ngang để đỡ cú chiếu hết ở [e1].",
    "totalSteps": 2
  },
  {
    "id": "tp-back-11",
    "titleVi": "Thí Hậu ép Mã Đen tự bịt kín lối thoát của Vua",
    "difficultyElo": 1685,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/p1p3pp/q2n4/6N1/8/5Q1P/P4PP1/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Đen [d6] đang gác chặt ô [e8] đồng thời Vua Đen vẫn còn khe thở ở hàng bảy. Bạn hóa giải cả hai trở ngại thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Đưa Hậu [f3] lao lên [f7] chiếu thí quân buộc Mã Đen ăn sang tự bịt lối Vua, rồi chiếu hết ở [e8]!",
    "solutionUci": [
      "f3f7"
    ],
    "opponentReplyUci": "d6f7",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Thí Hậu ở [f7] vừa kéo Mã Đen rời ô canh [e8] vừa ép chính quân Mã này bịt kín đường thoát của Vua Đen.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-12",
    "titleVi": "Thí Hậu ép Mã Trắng tự bít ô thở trên hàng hai",
    "difficultyElo": 1835,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "4r1k1/p4pp1/5q1p/8/6n1/Q2N4/P1P3PP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Mã Trắng [d3] đang canh giữ ô [e1] trong khi Vua Trắng vẫn còn khe thoát trên hàng hai. Bạn phá thế phòng thủ này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [f6]!",
    "hintVi": "Đưa Hậu [f6] lao xuống [f2] chiếu thí quân buộc Mã Trắng ăn sang tự bít lối Vua, rồi chiếu hết ở [e1]!",
    "solutionUci": [
      "f6f2"
    ],
    "opponentReplyUci": "d3f2",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Hậu thí vào [f2] vừa đánh lạc hướng Mã Trắng khỏi ô [e1] vừa biến quân Mã đó thành chốt chặn nhốt kín Vua nhà.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-01",
    "titleVi": "Hậu áp sát chiếu hết dưới sự yểm trợ của Tốt dâng cao",
    "difficultyElo": 425,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "5rk1/pp5p/r4P2/8/6Q1/8/P5PP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Tốt Trắng [f6] đã cắm sâu sát nách Vua Đen [g8]. Bạn phối hợp dứt điểm trực diện ngay trước mặt Vua thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [g4]!",
    "hintVi": "Đưa Hậu [g4] lao thẳng lên [g7] chiếu hết nhờ có Tốt [f6] bảo vệ vững chắc!",
    "solutionUci": [
      "g4g7"
    ],
    "explanationVi": "Hậu áp sát ở [g7] được Tốt [f6] giữ chắc nên Vua Đen không thể ăn lại và hết sạch ô chạy.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-02",
    "titleVi": "Hai Xe luân phiên khóa hàng dồn ép chiếu hết",
    "difficultyElo": 580,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "8/5pk1/6p1/2N5/P6P/r7/1r6/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Đen [b2] đã cắt ngang toàn bộ hàng hai ngăn Vua Trắng [e1] bước lên. Bạn khép nốt lưỡi kéo cuối cùng thế nào?",
    "hintPieceVi": "Hãy dùng Xe [a3]!",
    "hintVi": "Đưa Xe [a3] lao xuống [a1] khóa nốt hàng ngang số 1 để chiếu hết Vua Trắng!",
    "solutionUci": [
      "a3a1"
    ],
    "explanationVi": "Hai Xe kiểm soát song song hai hàng ngang cuối bàn cờ tạo thành lưới chiếu hết chuẩn xác.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-03",
    "titleVi": "Hậu và Mã giăng lưới dứt điểm Vua trong góc",
    "difficultyElo": 730,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "5r1k/pp4pp/5N2/7Q/8/2q5/P4PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Trắng [f6] đang đứng sừng sững kiểm soát khu vực góc Vua Đen [h8]. Bạn tung cú đánh kết liễu nào?",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Đưa Hậu [h5] ăn lên [h7] chiếu hết dưới sự bảo vệ của Mã [f6]!",
    "solutionUci": [
      "h5h7"
    ],
    "explanationVi": "Mã [f6] vừa giữ chặt Hậu ở [h7] vừa khóa luôn lối thoát, khiến Vua Đen [h8] bị chiếu hết tại chỗ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-04",
    "titleVi": "Xe và Mã khóa chặt Vua Trắng bên cột biên",
    "difficultyElo": 920,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "8/p5k1/5p2/3r4/5p2/3P2n1/PP4PK/6R1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Mã Đen [g3] đã phong tỏa ô [h1] còn Xe Trắng [g1] tự chắn lối rút lui của Vua [h2]. Bạn khép lưới dọc biên thế nào?",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Đưa Xe [d5] tạt sang [h5] chiếu hết dọc cột biên nhờ Mã [g3] khóa kín đường lùi!",
    "solutionUci": [
      "d5h5"
    ],
    "explanationVi": "Mã [g3] được Tốt [f4] bảo vệ cùng Xe nhà [g1] đã bít sạch ô lùi, giúp Xe Đen sang [h5] chiếu hết.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-05",
    "titleVi": "Hậu khóa chính diện Vua bị hai Xe nhà kẹp vai",
    "difficultyElo": 1040,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "3rkr2/pp4p1/8/8/q7/4Q1P1/PP3P1P/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [e8] đang bị chính hai Xe nhà ở [d8] và [f8] kẹp cứng hai bên vai. Bạn đặt đòn khóa chính diện ở đâu?",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Đưa Hậu [e3] tiến thẳng lên [e6] kiểm soát cả ba ô phía trước để chiếu hết Vua [e8]!",
    "solutionUci": [
      "e3e6"
    ],
    "explanationVi": "Hai Xe Đen tự bịt lối sang ngang còn Hậu Trắng ở [e6] quét sạch cả ba ô tiến lên của Vua [e8].",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-06",
    "titleVi": "Thí Hậu nhốt kín Vua góc để Mã tung đòn ngạt thở",
    "difficultyElo": 1150,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/p4ppp/8/2q5/8/QP5n/P5PP/5R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Xe Trắng [f1] còn canh ô [f2] nhưng Vua góc [h1] đã rất chật chội. Bạn ép quân Trắng tự nhốt kín Vua nhà thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [c5]!",
    "hintVi": "Đưa Hậu [c5] lao xuống [g1] chiếu thí quân buộc Xe Trắng ăn sang [g1], rồi nhảy Mã chiếu hết!",
    "solutionUci": [
      "c5g1"
    ],
    "opponentReplyUci": "f1g1",
    "secondSolutionUci": [
      "h3f2"
    ],
    "explanationVi": "Thí Hậu ở [g1] có Mã [h3] giữ nên Vua không thể ăn, buộc Xe ăn sang tự bịt lối thoát để Mã nhảy [f2] chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-07",
    "titleVi": "Thí Hậu phá tường biên mở cột cho Xe khép lưới",
    "difficultyElo": 1250,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "3q1r1k/pp2N1pp/3P4/7Q/8/3R4/P4PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Trắng [e7] đã dựng hàng rào khóa chặt hai ô [g8] và [g6] của Vua Đen. Bạn phá vỡ lớp vỏ bọc cột biên thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Đưa Hậu [h5] ăn Tốt [h7] chiếu thí quân buộc Vua Đen ăn lên, rồi kéo Xe sang cột [h] chiếu hết!",
    "solutionUci": [
      "h5h7"
    ],
    "opponentReplyUci": "h8h7",
    "secondSolutionUci": [
      "d3h3"
    ],
    "explanationVi": "Thí Hậu ở [h7] kéo Vua Đen ra cột mở trong khi Mã [e7] đã bịt kín đường chạy vào trong, để Xe sang [h3] chiếu hết.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-08",
    "titleVi": "Mã nhảy xiết vòng vây mở đường Hậu công kích góc Vua",
    "difficultyElo": 1390,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/pp3ppp/8/4n3/Q7/1P4Pq/P4P1P/4RRK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Cấu trúc Tốt cánh Vua của Trắng bị thủng ô sáng trước mặt Vua [g1]. Bạn phối hợp Mã và Hậu khép lưới thế nào?",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Nhảy Mã [e5] vào [f3] chiếu ép Vua Trắng dạt vào góc [h1], rồi lao Hậu vào chiếu hết!",
    "solutionUci": [
      "e5f3"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "h3h2",
      "h3g2"
    ],
    "explanationVi": "Mã nhảy [f3] vừa dồn Vua Trắng vào góc [h1] vừa bảo vệ trực tiếp các điểm sát Vua cho Hậu Đen dứt điểm.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-09",
    "titleVi": "Thí Hậu ép Mã Đen tự lấp góc cho Mã Trắng kết liễu",
    "difficultyElo": 1530,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "5nrk/p5pp/5p2/q6Q/7N/3B4/PP3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Mã Đen [f8] đang canh giữ cả điểm [h7] lẫn ô nhảy [g6] trước góc Vua [h8]. Bạn bẻ gãy thế phòng thủ kép này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Đưa Hậu [h5] ăn Tốt [h7] chiếu thí quân buộc Mã Đen ăn sang [h7], rồi nhảy Mã vào [g6] chiếu hết!",
    "solutionUci": [
      "h5h7"
    ],
    "opponentReplyUci": "f8h7",
    "secondSolutionUci": [
      "h4g6"
    ],
    "explanationVi": "Thí Hậu ở [h7] có Tượng [d3] hỗ trợ buộc Mã Đen ăn ra biên, tự bỏ trống ô [g6] và nhốt kín Vua [h8].",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-10",
    "titleVi": "Thí Xe phá góc biên mở đường cho Hậu và Tượng xiết lưới",
    "difficultyElo": 1650,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "3q4/p4pk1/8/2b4r/6p1/8/PPQ3PP/5R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Tượng Đen [c5] đang bị Hậu Trắng [c2] dọa ăn nhưng Vua góc [h1] đã bị bao vây chặt. Bạn tung đòn thí quân nào?",
    "hintPieceVi": "Hãy dùng Xe [h5]!",
    "hintVi": "Đưa Xe [h5] ăn Tốt [h2] chiếu thí quân buộc Vua ăn lên, rồi đưa Hậu ra [h4] chiếu hết!",
    "solutionUci": [
      "h5h2"
    ],
    "opponentReplyUci": "h1h2",
    "secondSolutionUci": [
      "d8h4"
    ],
    "explanationVi": "Thí Xe ở [h2] kéo Vua Trắng ra cột mở trong khi Tượng [c5] và Tốt [g4] đã khóa kín mọi ngả thoát trước Hậu [h4].",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-11",
    "titleVi": "Thí Hậu đập tan lá chắn biên cho Xe lao lên kết liễu",
    "difficultyElo": 1750,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6rk/pp4pp/5n2/4q3/7Q/3B4/PP3PP1/6KR w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Vua Đen [h8] nấp chặt sau Xe [g8] và Mã [f6] đang bảo vệ điểm [h7]. Bạn công phá pháo đài góc này thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Đưa Hậu [h4] ăn Tốt [h7] chiếu thí quân buộc Mã Đen ăn sang, rồi lao Xe lên [h7] chiếu hết!",
    "solutionUci": [
      "h4h7"
    ],
    "opponentReplyUci": "f6h7",
    "secondSolutionUci": [
      "h1h7"
    ],
    "explanationVi": "Cặp Hậu và Xe chồng dọc cột [h] đập tan chốt phòng thủ [h7], nhốt cứng Vua Đen bên cạnh chính Xe nhà [g8].",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-12",
    "titleVi": "Thí Hậu khoan thủng góc cánh Hậu cho Xe dứt điểm",
    "difficultyElo": 1850,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "r5k1/5pp1/4b2p/q7/4Q3/2N5/PP4PP/KR6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Vua Trắng [a1] tự nhốt mình trong góc với Xe [b1] chắn ngang và Mã [c3] giữ biên. Bạn công phá góc Vua thế nào?",
    "hintPieceVi": "Hãy dùng Hậu [a5]!",
    "hintVi": "Đưa Hậu [a5] ăn Tốt [a2] chiếu thí quân buộc Mã Trắng ăn sang, rồi lao Xe xuống [a2] chiếu hết!",
    "solutionUci": [
      "a5a2"
    ],
    "opponentReplyUci": "c3a2",
    "secondSolutionUci": [
      "a8a2"
    ],
    "explanationVi": "Hậu và Xe chồng dọc cột [a] có Tượng [e6] hỗ trợ phá toang lá chắn [a2], nhốt chết Vua [a1] trong góc.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-01-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 435,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1r4k1/5ppp/8/3pp3/8/3N1N2/5PPP/R5K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e5e4"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-02-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 555,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "r5k1/pp3ppp/2q5/3N4/8/8/P4PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [d4]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d5e7"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-03-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 675,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/p4pp1/1p1q3p/8/R6N/P5P1/1P3P1P/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d3]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d6d1"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-04-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 795,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "r3n1k1/p5pp/1p3p2/3p4/8/2N3P1/PP3PBP/R5K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [g7]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g2d5"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-05-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 945,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "3r2k1/5ppp/1p3n2/2p5/4P3/5PP1/B5KP/4R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d8d2"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-06-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1055,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "5k2/pp1p1ppp/8/1q1N4/8/2P5/PP3PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "f8e8",
    "secondSolutionUci": [
      "d5c7"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-07-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1165,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "2r3k1/p5pp/4b3/Q7/3n4/P7/1P3PPP/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "b1c1",
    "secondSolutionUci": [
      "d4b3"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-08-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1275,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "r2r2k1/p4ppp/8/1Bp1N3/Pq6/2P3PP/5P1K/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "a8d8",
    "secondSolutionUci": [
      "e5c6"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-09-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1405,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "4r1k1/p4ppp/8/8/3n4/6P1/PP3P1P/1Q2N1K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "b1e1",
    "secondSolutionUci": [
      "d4f3"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-10-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1545,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1q3r1k/p5p1/1p5p/8/7N/3BP3/P5PP/5RK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [f8]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "b8f8",
    "secondSolutionUci": [
      "h4g6"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-11-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1695,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/pp3pp1/5q1p/3pn3/5R2/4P1P1/PP1Q3P/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "f6f4"
    ],
    "opponentReplyUci": "g3f4",
    "secondSolutionUci": [
      "e5f3"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-12-ci",
    "titleVi": "Chĩa đôi · Biến Thể Đảo Màu",
    "difficultyElo": 1865,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "8/ppq3kp/5rp1/8/1N6/P2P4/1Q3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b7]!",
    "hintVi": "Chủ đề Chĩa đôi: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "b2f6"
    ],
    "opponentReplyUci": "g7f6",
    "secondSolutionUci": [
      "b4d5"
    ],
    "explanationVi": "Đòn chĩa đôi chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-01-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 450,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4r1k1/pp3ppp/8/8/4N3/3P4/PP4PP/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [f2]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "f7f5"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-02-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 570,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "6k1/pp5p/5pp1/3r4/8/1P3PP1/P3B1KP/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e7]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e2c4"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-03-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 680,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3r2k1/pp3ppp/5n2/8/8/2P1Q3/PP3PPP/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d8e8"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-04-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 800,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3q2k1/pp3pp1/6np/8/2B3Q1/3P4/PP3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g5]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g4g6"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-05-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 950,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4r1k1/1p2bppp/8/p7/8/P7/1P1Q1PPP/4K2R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e7b4"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-06-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1065,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "2q1k3/p4ppp/2r5/8/P7/8/1P3PPP/2R2BK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c1c6"
    ],
    "opponentReplyUci": "c8c6",
    "secondSolutionUci": [
      "f1b5"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-07-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1180,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "2r3k1/1p2bppp/8/p7/8/2R5/P4PPP/2Q1K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c8c3"
    ],
    "opponentReplyUci": "c1c3",
    "secondSolutionUci": [
      "e7b4"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-08-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1285,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3qr2k/pp4p1/7p/7Q/8/P7/1B3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h5h6"
    ],
    "opponentReplyUci": "h8g8",
    "secondSolutionUci": [
      "h6g7"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-09-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1415,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3rr1k1/pp3ppp/2n5/8/3R4/8/PP1Q1PPP/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d8d4"
    ],
    "opponentReplyUci": "d2d4",
    "secondSolutionUci": [
      "e8d8"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-10-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1555,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3qk3/pp2rppp/3p4/6Q1/8/5N1P/PP3PP1/3RR1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e1e7"
    ],
    "opponentReplyUci": "d8e7",
    "secondSolutionUci": [
      "d1e1"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-11-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1705,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "6k1/pp4pp/4qnr1/8/5p2/P3P2P/r5PK/3Q2R1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e6h3"
    ],
    "opponentReplyUci": "h2h3",
    "secondSolutionUci": [
      "g6h6"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-12-ci",
    "titleVi": "Ghim quân · Biến Thể Đảo Màu",
    "difficultyElo": 1860,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "2kr4/pppb2pp/8/n7/3R4/7P/PP2BPP1/3R2K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Ghim quân: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d4d7"
    ],
    "opponentReplyUci": "d8d7",
    "secondSolutionUci": [
      "e2g4"
    ],
    "explanationVi": "Đòn ghim quân chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-01-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 445,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r5k1/5ppp/8/8/4K3/8/5PPP/4R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "a8e8"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-02-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 565,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "7r/pp5p/5kp1/8/8/2P1BPP1/P5KP/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e6]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e3d4"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-03-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 675,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "3q2k1/pp5p/6p1/8/1Q3K2/1P5P/P7/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d1]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d8h4"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-04-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 805,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/r4k2/1p4p1/5p2/8/P4PP1/6K1/7R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h8]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h1h7"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-05-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 945,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "6k1/1p2bppp/p1p5/8/3K4/P3P1P1/5P1P/R7 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e7f6"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-08-ci",
    "titleVi": "Đòn xiên · Biến Thể Đảo Màu",
    "difficultyElo": 1280,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "3r1k2/q3pp2/1p6/6N1/8/P4PP1/6K1/3R3R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Đòn xiên: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "f8g7",
    "secondSolutionUci": [
      "h1h7"
    ],
    "explanationVi": "Đòn đòn xiên chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-01-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 465,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4r1k1/pp3ppp/4b3/8/2Q5/8/PP3PPP/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e3]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e6c4"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-02-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 620,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4k2r/pp1q1ppp/8/4N3/8/8/PP3PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e5d7"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-03-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 755,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "4r1k1/pp3ppp/8/8/4n3/2P5/QP3PPP/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e4c3"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-04-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 865,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "r6k/pp1q1p1p/8/4P3/8/1P6/PB3PPP/R5K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e5e6"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-05-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 975,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "Q3r3/5pkp/6p1/8/8/4n3/3P1PbP/3QKB2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e6]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e3c2"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-06-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1115,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/p5pp/1p2p3/8/6R1/P2q2P1/1B3P1P/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g5]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g4g7"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "g7d7"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-07-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1245,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "6k1/pb3p1p/3Q2p1/6r1/8/1P2P3/P5PP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g4]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g5g2"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "g2d2"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-08-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1365,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/pp3ppp/3q4/5B2/8/P5R1/1B3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g6]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g3g7"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "g7h7"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-09-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1470,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "6k1/pb3ppp/6r1/8/Q4b2/8/PP3PPP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g3]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g6g2"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "g2h2"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-10-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1575,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/ppq2Npp/8/8/2B5/8/PP4PP/5RK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f2]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "f7h6"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "f1f8"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-11-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1725,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "5rk1/pp4pp/8/2b5/8/P7/1PQ2nPP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f7]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "f2h3"
    ],
    "opponentReplyUci": "g1h1",
    "secondSolutionUci": [
      "f8f1"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-12-ci",
    "titleVi": "Chiếu mở · Biến Thể Đảo Màu",
    "difficultyElo": 1875,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "3kr2Q/1qpp1p2/pp5B/3PB2n/8/8/5PPP/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h1]!",
    "hintVi": "Chủ đề Chiếu mở: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h8e8"
    ],
    "opponentReplyUci": "d8e8",
    "secondSolutionUci": [
      "e5f6",
      "e5c7"
    ],
    "explanationVi": "Đòn chiếu mở chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-01-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 470,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4r1k1/p2b1pp1/7p/8/1n6/8/P1B2PPP/3Q2K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "b4c2"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-02-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 625,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3q2k1/p1b2ppp/8/1N3b2/8/8/P4PPP/4RRK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "b5c7"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-05-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 980,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3r4/p4pkp/6p1/8/1rB5/Q7/P4PPP/2R3K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "b4c4"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-06-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1120,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "6k1/2p2ppp/2b5/8/3q4/Q6P/PP3PP1/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a6]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "a3a8"
    ],
    "opponentReplyUci": "c6a8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-07-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1250,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "6k1/p4pp1/1b5p/2q5/Q5n1/3P4/P5PP/3R1R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c5g1"
    ],
    "opponentReplyUci": "f1g1",
    "secondSolutionUci": [
      "g4f2"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-08-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1370,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3r2k1/p4pp1/7p/3q4/8/6PP/P4P1K/3QR3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "d8e8",
    "secondSolutionUci": [
      "d1d5"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-09-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1475,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2rq4/pp3p1k/6pp/8/3Q4/6P1/PP5P/K2R4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "d1c1",
    "secondSolutionUci": [
      "d8d4"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-10-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1580,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2r4k/1p1q3p/p3p3/7N/6Q1/8/P4PPP/2R3K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "d7c8",
    "secondSolutionUci": [
      "g4g7"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-11-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1730,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2r3k1/p4pp1/7p/6q1/7n/P3P3/1P1Q3P/2R4K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "d2c1",
    "secondSolutionUci": [
      "g5g2"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-12-ci",
    "titleVi": "Đánh lạc hướng · Biến Thể Đảo Màu",
    "difficultyElo": 1880,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "2kr4/pp1n2p1/2n5/7q/5B2/7P/P1Q2PP1/5BK1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c7]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c2c6"
    ],
    "opponentReplyUci": "b7c6",
    "secondSolutionUci": [
      "f1a6"
    ],
    "explanationVi": "Đòn đánh lạc hướng chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-01-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 455,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r2k1/pp3p1p/6p1/8/8/R7/PP3PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-02-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 610,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/p4ppp/1p6/q7/8/6P1/PP3PKP/2R5 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c1c8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-03-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 750,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/p3qp1p/1p4p1/8/8/Q7/P4PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e2]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e7e1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-04-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 860,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "6k1/pp4pp/r7/7B/8/6P1/P4PKP/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d1d8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-05-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 970,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "4r3/p2r1pkp/6p1/8/R7/1B6/P4PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e8e1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-06-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 1110,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "2r3k1/pp3ppp/1n6/8/8/4R1P1/PP3PKP/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e6]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e3e8"
    ],
    "opponentReplyUci": "c8e8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-07-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 1240,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r2k1/p1Q2pp1/q6p/8/6b1/1P6/P4PPP/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "a6f1"
    ],
    "opponentReplyUci": "g1f1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-08-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 1360,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "2n3k1/p2b1ppp/8/8/8/q5P1/P4PKP/2R1R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "d7c8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-09-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 1465,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r2k1/p1Q2pp1/1q5p/8/8/P1N5/5PPP/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "b6b1"
    ],
    "opponentReplyUci": "c3b1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-10-ci",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đảo Màu",
    "difficultyElo": 1570,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r2k1/p4ppp/2n5/2p5/1q6/7P/PP1Q1PP1/4R1K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d7]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d2d8"
    ],
    "opponentReplyUci": "c6d8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-01-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 460,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/p5pp/8/6q1/8/R4p2/PP5P/5RK1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "g5g2"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-02-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 615,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "4k3/1R6/R7/p6p/2n5/6P1/5PK1/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "a6a8"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-03-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 765,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/p4ppp/2Q5/8/7q/5n2/PP4PP/5R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h4h2"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-04-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 955,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6r1/pp4pk/3p2N1/5P2/3R4/5P2/P5K1/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "d4h4"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-05-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1075,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/pp3p1p/4q1p1/Q7/8/8/PP4P1/3RKR2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e6e3"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-06-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1185,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "5r1k/p5pp/qp5N/8/2Q5/8/P4PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "c4g8"
    ],
    "opponentReplyUci": "f8g8",
    "secondSolutionUci": [
      "h6f7"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-07-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1285,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/p4ppp/3r4/8/7q/3p4/PP2n1PP/3Q1R1K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h4h2"
    ],
    "opponentReplyUci": "h1h2",
    "secondSolutionUci": [
      "d6h6"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-08-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1425,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "4rrk1/p4p1p/1p4pQ/q7/4N3/8/PP3PPP/6K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "e4f6"
    ],
    "opponentReplyUci": "g8h8",
    "secondSolutionUci": [
      "h6h7",
      "h6g7"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-09-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1565,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6k1/pp3ppp/3b4/7n/Q6q/5P2/P5PP/5NRK b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h4h2"
    ],
    "opponentReplyUci": "f1h2",
    "secondSolutionUci": [
      "h5g3"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-10-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1685,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "5r1k/ppq3pp/8/6P1/2B4R/8/P4PK1/3Q4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h4h7"
    ],
    "opponentReplyUci": "h8h7",
    "secondSolutionUci": [
      "d1h5"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-11-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1785,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6kr/pp3pp1/3b4/7q/4Q3/5N2/PP4PP/6RK b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "h5h2"
    ],
    "opponentReplyUci": "f3h2",
    "secondSolutionUci": [
      "h8h2"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-12-ci",
    "titleVi": "Lưới chiếu hết · Biến Thể Đảo Màu",
    "difficultyElo": 1885,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "kr6/pp4pp/2n5/4q3/Q7/4B2P/5PP1/R5K1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Quan sát quân không được bảo vệ hoặc Vua đối phương bị lộ.",
    "solutionUci": [
      "a4a7"
    ],
    "opponentReplyUci": "c6a7",
    "secondSolutionUci": [
      "a1a7"
    ],
    "explanationVi": "Đòn lưới chiếu hết chuẩn xác trừng phạt điểm yếu chiến thuật của đối phương.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-01-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 455,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k5r/ppp5/2n1n3/8/3PP3/8/PPP5/1K4R1 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d4d5"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-02-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 575,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k1r4/ppp4p/8/8/4n3/5Q2/PPP3PP/1K5R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [d4]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e4d2"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-03-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 695,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/p1p3p1/1p5p/n6r/8/P3Q1P1/1PP4P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d3]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e3e8"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-04-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 815,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k5r/pbp3pp/1p3n2/8/4P3/2P3P1/PP5P/1K1N3R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [g7]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b7e4"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-05-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 965,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "3r4/pk5b/1pp5/3p4/5P2/2N3P1/PPP5/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e1e7"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-06-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1075,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k1r4/ppp3pp/5p2/8/4n1Q1/8/PPP1P1PP/2K5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "c1d1",
    "secondSolutionUci": [
      "e4f2"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-07-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1185,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "6k1/ppp3p1/7p/4N3/7q/3B4/PP5P/1K3R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "g8f8",
    "secondSolutionUci": [
      "e5g6"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-08-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1295,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "4r3/k1p5/pp3p2/6Qp/3n1Pb1/8/PPP4P/1K2R2R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "h1e1",
    "secondSolutionUci": [
      "d4f3"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-09-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1425,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k1n2q1/p1p3pp/1p6/4N3/8/8/PPP4P/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "g8d8",
    "secondSolutionUci": [
      "e5c6"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-10-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1565,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1kr5/pp5p/3pb3/n7/8/P5P1/1P5P/K1R3Q1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [f8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c8c1"
    ],
    "opponentReplyUci": "g1c1",
    "secondSolutionUci": [
      "a5b3"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-11-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1715,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/p3q1pp/1p1p4/2r5/3NP3/P1Q5/1PP3PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c3c5"
    ],
    "opponentReplyUci": "b6c5",
    "secondSolutionUci": [
      "d4c6"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-12-fm",
    "titleVi": "Chĩa đôi · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1885,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/ppp3q1/4p2p/6n1/8/1PR5/PK3QPP/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b7]!",
    "hintVi": "Chủ đề Chĩa đôi: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "g7c3"
    ],
    "opponentReplyUci": "b2c3",
    "secondSolutionUci": [
      "g5e4"
    ],
    "explanationVi": "Đòn chĩa đôi đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-01-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 470,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3k4/pp4pp/4p3/3n4/8/8/PPP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [f2]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c2c4"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-02-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 590,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "8/pk1b3p/1pp3p1/8/4R3/1PP5/P5PP/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e7]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d7f5"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-03-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 700,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3k4/ppp3pp/3q1p2/8/8/2N5/PPP3PP/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e1d1"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-04-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 820,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k6/ppp3pp/4p3/1q3b2/8/PN6/1PP3PP/1K2Q3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g5]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b5b3"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-05-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 970,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "r2k4/ppp1q1p1/7p/8/7P/8/PPPB2P1/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d2g5"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-06-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1085,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1kb2r2/ppp3p1/8/7p/8/5R2/PPP4P/3K1Q2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f8f3"
    ],
    "opponentReplyUci": "f1f3",
    "secondSolutionUci": [
      "c8g4"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-07-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1200,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3k1q2/ppp4p/5r2/8/7P/8/PPPB2P1/1K3R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f1f6"
    ],
    "opponentReplyUci": "f8f6",
    "secondSolutionUci": [
      "d2g5"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-08-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1305,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k6/ppp3b1/7p/8/q7/P7/1P4PP/K2RQ3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a4a3"
    ],
    "opponentReplyUci": "a1b1",
    "secondSolutionUci": [
      "a3b2"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-09-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1435,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4k3/ppp1q1pp/8/4r3/8/5N2/PPP3PP/1K1RR3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e1e5"
    ],
    "opponentReplyUci": "e7e5",
    "secondSolutionUci": [
      "d1e1"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-10-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1575,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k1rr3/1pp3pp/p1n5/8/1q6/4P3/PPPR2PP/3KQ3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d8d2"
    ],
    "opponentReplyUci": "e1d2",
    "secondSolutionUci": [
      "e8d8"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-11-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1725,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1r2q3/kp5R/p2p3p/2P5/8/1RNQ4/PP4PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d3a6"
    ],
    "opponentReplyUci": "a7a6",
    "secondSolutionUci": [
      "b3a3"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-12-fm",
    "titleVi": "Ghim quân · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1880,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k2r3/1ppb2pp/p7/4r3/7N/8/PP2BPPP/4RK2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Ghim quân: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e5e2"
    ],
    "opponentReplyUci": "e1e2",
    "secondSolutionUci": [
      "d7b5"
    ],
    "explanationVi": "Đòn ghim quân đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-01-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 465,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "3r4/ppp5/8/3k4/8/8/PPP5/1K5R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h1d1"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-02-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 585,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/pk5p/1ppb1p2/8/8/1PK5/P5PP/R7 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e6]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d6e5"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-03-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 695,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/7p/p5p1/2k3q1/8/1P6/P5PP/1K2Q3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d1]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e1a5"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-04-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 825,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r7/1k6/1pp4p/8/2P5/1P4P1/2K4R/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h8]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a8a2"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-05-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 965,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "7r/p1p5/1p1p3p/4k3/8/5P1P/PPPB2P1/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d2c3"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-06-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1080,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "3r4/Qpk3bp/4p3/8/8/6P1/2P1P2P/1K1R4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "b1a2",
    "secondSolutionUci": [
      "d1a1"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-07-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1195,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k1r4/2p1p2p/6p1/8/8/4P3/qPK3BP/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "b8a7",
    "secondSolutionUci": [
      "d8a8"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-08-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1300,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r3r3/1k6/1pp4p/8/1n6/6P1/2PP3Q/2K1R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e8e1"
    ],
    "opponentReplyUci": "c1b2",
    "secondSolutionUci": [
      "a8a2"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-09-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1430,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "2kr4/p1p4q/5Pb1/7p/8/4R3/PPPR3P/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e2]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d2d8"
    ],
    "opponentReplyUci": "c8b7",
    "secondSolutionUci": [
      "e3e7"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-10-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1570,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k1r4/pppr3p/4r3/8/7P/5pB1/P1P4Q/2KR4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e7]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d7d1"
    ],
    "opponentReplyUci": "c1b2",
    "secondSolutionUci": [
      "e6e2"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-11-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1720,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "5k1r/1p3pp1/p7/B7/8/q1P5/PP4P1/1K5R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h1h8"
    ],
    "opponentReplyUci": "f8e7",
    "secondSolutionUci": [
      "a5b4"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-12-fm",
    "titleVi": "Đòn xiên · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1875,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k5r/pp4p1/Q1p5/8/b7/P7/1P3PP1/5K1R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a8]!",
    "hintVi": "Chủ đề Đòn xiên: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h8h1"
    ],
    "opponentReplyUci": "f1e2",
    "secondSolutionUci": [
      "a4b5"
    ],
    "explanationVi": "Đòn đòn xiên đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-01-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 485,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "3k4/ppp3pp/8/5q2/8/3B4/PPP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e3]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d3f5"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-02-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 640,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k1r4/ppp3pp/8/8/3n4/8/PPP1Q1PP/R2K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d4e2"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-03-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 775,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "3k4/ppp3pq/5p2/3N4/8/8/PPP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d5f6"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-04-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 885,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k5r/ppp3bp/6p1/8/3p4/8/P1P1Q1PP/K6R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d4d3"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-05-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 995,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "2bkq3/pBp1p3/3N4/8/8/1P6/PKP5/3R3q w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e6]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d6f7"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-06-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1135,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k6/p1p3b1/1p2Q2p/1r6/8/3P2P1/PP5P/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g5]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b5b2"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "b2e2"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-07-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1265,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/pp5p/3p2p1/8/1R6/1P2q3/P1P3BP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g4]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b4b7"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "b7e7"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-08-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1385,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k6/ppp3b1/1r5p/8/2b5/4Q3/PPP3PP/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g6]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b6b2"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "b2a2"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-09-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1490,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/ppp3pp/8/2B4q/8/1R6/PPP3BP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g3]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b3b7"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "b7a7"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-10-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1595,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/pp4pp/8/5b2/8/8/PPn2QPP/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f2]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c2a3"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "c8c1"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-11-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1745,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/ppN2qp1/7p/8/5B2/8/PP4PP/1KR5 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f7]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c7a6"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "c1c8"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-12-fm",
    "titleVi": "Chiếu mở · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1895,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k1r4/ppp5/8/8/N2bp3/b5PP/2P1PPQ1/q2RK3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h1]!",
    "hintVi": "Chủ đề Chiếu mở: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a1d1"
    ],
    "opponentReplyUci": "e1d1",
    "secondSolutionUci": [
      "d4c3",
      "d4f2"
    ],
    "explanationVi": "Đòn chiếu mở đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-01-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 490,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k2q3/ppp2b1p/8/6N1/8/P7/1PP1B2P/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "g5f7"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-02-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 645,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1krr4/ppp4p/8/8/2B3n1/8/PPP2B1P/1K2Q3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "g4f2"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-03-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 780,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1kq4r/p1p3p1/Bp6/8/4Q3/PP4P1/K1P5/7R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h1h8"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-04-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 890,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "7r/k1p5/pp4p1/4q3/8/bP6/P1P3P1/1KQ4R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h8h1"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-05-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1000,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k3r2/ppp4p/7q/5bR1/8/1P6/PKP4P/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "g5f5"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-06-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1140,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k1r4/1pp3pp/p6q/4Q3/8/5B2/PPP2P2/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a6]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h6h1"
    ],
    "opponentReplyUci": "f3h1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-07-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1270,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "k1r1r3/pp5p/4p3/1N5q/5Q2/P5B1/1PP4P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f4b8"
    ],
    "opponentReplyUci": "c8b8",
    "secondSolutionUci": [
      "b5c7"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-08-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1390,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "3rq3/k1p4p/pp6/8/4Q3/P7/1PP4P/1K2R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "e1d1",
    "secondSolutionUci": [
      "e8e4"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-09-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1495,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4r2k/p5pp/1p6/4q3/8/PP6/K1P3PP/4QR2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "e8f8",
    "secondSolutionUci": [
      "e1e5"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-10-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1600,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k3r2/ppp4p/8/1q6/n7/3P3P/P3Q1P1/K4R2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "e2f1",
    "secondSolutionUci": [
      "b5b2"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-11-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1750,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "k4r2/p3q1p1/3p3p/N7/1Q6/P7/1PP4P/1K3R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "e7f8",
    "secondSolutionUci": [
      "b4b7"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-12-fm",
    "titleVi": "Đánh lạc hướng · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1900,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1kb5/1pp2q1p/p7/2b5/Q7/5N2/1P2N1PP/4RK2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c7]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f7f3"
    ],
    "opponentReplyUci": "g2f3",
    "secondSolutionUci": [
      "c8h3"
    ],
    "explanationVi": "Đòn đánh lạc hướng đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-01-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 475,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/ppp3pp/7r/8/8/1P6/P1P3PP/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-02-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 630,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "5r2/pkp3pp/1p6/8/7Q/6P1/PPP4P/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f8f1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-03-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 770,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/ppp4p/7q/8/8/1P4P1/P1PQ3P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e2]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d2d8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-04-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 880,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "4r3/pkp4p/1p6/8/b7/7R/PP4PP/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e8e1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-05-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 990,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/ppp4p/6b1/7r/8/1P6/PKP1R2P/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d1d8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-06-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1130,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r4/pkp3pp/1p1r4/8/8/6N1/PPP3PP/1K3R2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e6]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d6d1"
    ],
    "opponentReplyUci": "f1d1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-07-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1260,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1kr5/ppp4p/6p1/1B6/8/P6Q/1PP2q1P/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h3c8"
    ],
    "opponentReplyUci": "b8c8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-08-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1380,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r1r2/pkp4p/1p5Q/8/8/8/PPP1B2P/1K3N2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "e2f1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-09-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1485,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/ppp5/5n1p/8/8/P5Q1/1PP2q1P/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "g3g8"
    ],
    "opponentReplyUci": "f6g8",
    "secondSolutionUci": [
      "e1e8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-10-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1590,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k1r4/1pp1q1pp/p7/6Q1/5P2/5N2/PPP4P/1K2R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d7]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e7e1"
    ],
    "opponentReplyUci": "f3e1",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-11-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1740,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/pp3p1p/4n2q/1N6/8/P1Q5/1PP4P/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c3c7"
    ],
    "opponentReplyUci": "e6c7",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-12-fm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1890,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k1r4/1pp4p/p1q5/8/1n6/4N2Q/PP3P1P/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [f6]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "c6c2"
    ],
    "opponentReplyUci": "e3c2",
    "secondSolutionUci": [
      "d8d1"
    ],
    "explanationVi": "Đòn chiếu hết hàng đáy đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-01-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 480,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1kr5/p5pp/2P4r/8/1Q6/8/PP5P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "b4b7"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-02-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 635,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "8/1kp5/1p6/5N2/P6P/7r/6r1/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h3h1"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-03-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 785,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "k1r5/pp4pp/2N5/Q7/8/5q2/PPP4P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a5a7"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-04-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 975,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "8/1k5p/2p5/4r3/2p5/1n2P3/KP4PP/1R6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "e5a5"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-05-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1095,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "2rkr3/1p4pp/8/8/7q/1P1Q4/P1P3PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d3d6"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-06-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1205,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/ppp4p/8/5q2/8/n5PQ/PP5P/K1R5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "f5b1"
    ],
    "opponentReplyUci": "c1b1",
    "secondSolutionUci": [
      "a3c2"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-07-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1305,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "k1r1q3/pp1N2pp/4P3/Q7/8/4R3/PPP4P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a5a7"
    ],
    "opponentReplyUci": "a8a7",
    "secondSolutionUci": [
      "e3a3"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-08-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1445,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/ppp3pp/8/3n4/7Q/qP4P1/P1P4P/1KRR4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "d5c3"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "a3a2",
      "a3b2"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-09-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1585,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "krn5/pp5p/2p5/Q6q/N7/4B3/PPP3PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a5a7"
    ],
    "opponentReplyUci": "c8a7",
    "secondSolutionUci": [
      "a4b6"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-10-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1705,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "4q3/1kp4p/8/r4b2/1p6/8/PP3QPP/K1R5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a5a2"
    ],
    "opponentReplyUci": "a1a2",
    "secondSolutionUci": [
      "e8a4"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-11-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1805,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "kr6/pp4pp/2n5/3q4/Q7/4B3/1PP3PP/RK6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "a4a7"
    ],
    "opponentReplyUci": "c6a7",
    "secondSolutionUci": [
      "a1a7"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-12-fm",
    "titleVi": "Lưới chiếu hết · Biến Thể Đối Xứng Cánh",
    "difficultyElo": 1905,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k5r/1pp5/p2b4/7q/3Q4/5N2/PP4PP/6RK b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tìm nước chiếu hoặc tấn công đôi ép đối phương mất quân.",
    "solutionUci": [
      "h5h2"
    ],
    "opponentReplyUci": "f3h2",
    "secondSolutionUci": [
      "h8h2"
    ],
    "explanationVi": "Đòn lưới chiếu hết đối xứng cánh khai thác triệt để sơ hở phòng thủ.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-01-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 480,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k4r1/ppp5/8/3pp3/8/2N1N3/PPP5/1K5R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d5d4"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-02-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 600,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k5r/ppp3pp/5q2/4N3/8/8/PPP4P/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [d4]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e5d7"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-03-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 720,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/1pp4p/p3q1p1/8/N6R/1P5P/P1P3P1/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d3]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e6e1"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-04-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 840,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k1n3r/pp5p/2p3p1/4p3/8/1P3N2/PBP3PP/1K5R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [g7]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b2e5"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-05-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 990,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k2r3/ppp5/2n3p1/5p2/3P4/1PP5/PK5B/3R4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e8e2"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-fork-06-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1100,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "2k5/ppp1p1pp/8/4N1q1/8/5P2/PPP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "c8d8",
    "secondSolutionUci": [
      "e5f7"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-07-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1210,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k3r2/pp5p/3b4/7Q/4n3/7P/PPP3P1/6K1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "g1f1",
    "secondSolutionUci": [
      "e4g3"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-08-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1320,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k2r2r/ppp4p/8/3N1pB1/6qP/PP3P2/K1P5/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "h8e8",
    "secondSolutionUci": [
      "d5f6"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-09-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1450,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k1r4/ppp4p/8/8/4n3/1P6/P1P3PP/1K1N2Q1 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d8d1"
    ],
    "opponentReplyUci": "g1d1",
    "secondSolutionUci": [
      "e4c3"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-10-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1590,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "k1r3q1/1p5p/p5p1/8/N7/3PB3/PP5P/1KR5 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [f8]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "c1c8"
    ],
    "opponentReplyUci": "g8c8",
    "secondSolutionUci": [
      "a4b6"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-11-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1740,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "1k6/1pp3pp/p1q5/3np3/2R5/1P1P4/P3Q1PP/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [f3]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "c6c4"
    ],
    "opponentReplyUci": "b3c4",
    "secondSolutionUci": [
      "d5c3"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-fork-12-cifm",
    "titleVi": "Chĩa đôi · Biến Thể Toàn Diện",
    "difficultyElo": 1910,
    "motif": "fork",
    "motifLabelVi": "Chĩa đôi",
    "fen": "8/pk3qpp/1pr5/8/6N1/4P2P/PPP3Q1/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b7]!",
    "hintVi": "Chủ đề Chĩa đôi: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "g2c6"
    ],
    "opponentReplyUci": "b7c6",
    "secondSolutionUci": [
      "g4e5"
    ],
    "explanationVi": "Phối hợp chĩa đôi sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-01-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 495,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k1r4/ppp3pp/8/8/3N4/4P3/PP4PP/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [f2]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "c7c5"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-02-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 615,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k6/p5pp/1pp5/4r3/8/1PP3P1/PK1B3P/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e7]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d2f4"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-03-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 725,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k2r3/ppp3pp/2n5/8/8/3Q1P2/PPP3PP/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e8d8"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-04-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 845,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k2q3/1pp3pp/pn6/8/1Q3B2/4P3/PPP3PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g5]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b4b6"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-05-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 995,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k1r4/pppb2p1/8/7p/8/7P/PPP1Q1P1/R2K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d7g4"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-pin-06-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1110,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3k1q2/ppp4p/5r2/8/7P/8/PPP3P1/1KB2R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f1f6"
    ],
    "opponentReplyUci": "f8f6",
    "secondSolutionUci": [
      "c1g5"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-07-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1225,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k3r2/pppb2p1/8/7p/8/5R2/PPP4P/3K1Q2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f8f3"
    ],
    "opponentReplyUci": "f1f3",
    "secondSolutionUci": [
      "d7g4"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-08-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1330,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "k2rq3/1p4pp/p7/Q7/8/7P/PPP3B1/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a5a6"
    ],
    "opponentReplyUci": "a8b8",
    "secondSolutionUci": [
      "a6b7"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-09-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1460,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k1rr3/ppp3pp/5n2/8/4R3/8/PPP1Q1PP/4K3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e8e4"
    ],
    "opponentReplyUci": "e2e4",
    "secondSolutionUci": [
      "d8e8"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-10-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1600,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "3kq3/pppr2pp/4p3/1Q6/8/P1N5/1PP3PP/1K1RR3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d1d7"
    ],
    "opponentReplyUci": "e8d7",
    "secondSolutionUci": [
      "e1d1"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-11-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1750,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "1k6/pp4pp/1rnq4/8/2p5/P2P3P/KP5r/1R2Q3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d6a3"
    ],
    "opponentReplyUci": "a2a3",
    "secondSolutionUci": [
      "b6a6"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-pin-12-cifm",
    "titleVi": "Ghim quân · Biến Thể Toàn Diện",
    "difficultyElo": 1905,
    "motif": "pin",
    "motifLabelVi": "Ghim quân",
    "fen": "4rk2/pp2bppp/8/7n/4R3/P7/1PPB2PP/1K2R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Ghim quân: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e4e7"
    ],
    "opponentReplyUci": "e8e7",
    "secondSolutionUci": [
      "d2b4"
    ],
    "explanationVi": "Phối hợp ghim quân sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-skewer-01-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 490,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k5r/ppp5/8/8/3K4/8/PPP5/3R4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a1]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "h8d8"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-02-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 610,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "r7/p5pp/1pk5/8/8/1PPB1P2/PK5P/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e6]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d3e4"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-03-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 720,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k2q3/p5pp/1p6/8/2K3Q1/P5P1/7P/8 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d1]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e8a4"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-04-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 850,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "8/2k4r/1p4p1/2p5/8/1PP4P/1K6/R7 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h8]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a1a7"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-05-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 990,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "1k6/pppb2p1/5p1p/8/4K3/1P1P3P/P1P5/7R b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e2]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d7c6"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-skewer-08-cifm",
    "titleVi": "Đòn xiên · Biến Thể Toàn Diện",
    "difficultyElo": 1325,
    "motif": "skewer",
    "motifLabelVi": "Đòn xiên",
    "fen": "2k1r3/2pp3q/6p1/1N6/8/1PP4P/1K6/R3R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Đòn xiên: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e1e8"
    ],
    "opponentReplyUci": "c8b7",
    "secondSolutionUci": [
      "a1a7"
    ],
    "explanationVi": "Phối hợp đòn xiên sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-01-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 510,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k1r4/ppp3pp/3b4/8/5Q2/8/PPP3PP/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tượng [e3]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d6f4"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-02-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 665,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "r2k4/ppp1q1pp/8/3N4/8/8/PPP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d5e7"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-03-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 800,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k1r4/ppp3pp/8/8/3n4/5P2/PPP3PQ/3K4 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d4f3"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-04-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 910,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "k6r/p1p1q1pp/8/3P4/8/6P1/PPP3BP/1K5R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Tốt [e4]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d5d6"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-05-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1020,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "3r3Q/pkp5/1p6/8/8/3n4/PbP1P3/2BKQ3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e6]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d3f2"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-disc-06-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1160,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/pp5p/3p2p1/8/1R6/1P2q2P/P1P3B1/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g5]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b4b7"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "b7e7"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-07-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1290,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k6/p1p3bp/1p2Q3/1r6/8/3P2P1/PP5P/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g4]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b5b2"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "b2e2"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-08-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1410,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/ppp3pp/4q3/2B5/8/1R5P/PPP3B1/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g6]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b3b7"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "b7a7"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-09-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1515,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1k6/ppp3bp/1r6/8/2b4Q/8/PPP3PP/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [g3]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b6b2"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "b2a2"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-10-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1620,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/ppN2qpp/8/8/5B2/8/PP4PP/1KR5 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f2]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "c7a6"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "c1c8"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-11-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1770,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "1kr5/pp4pp/8/5b2/8/7P/PPn2QP1/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [f7]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "c2a3"
    ],
    "opponentReplyUci": "b1a1",
    "secondSolutionUci": [
      "c8c1"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-disc-12-cifm",
    "titleVi": "Chiếu mở · Biến Thể Toàn Diện",
    "difficultyElo": 1920,
    "motif": "discovered",
    "motifLabelVi": "Chiếu mở",
    "fen": "Q2rk3/2p1ppq1/B5pp/n2BP3/8/8/PPP5/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h1]!",
    "hintVi": "Chủ đề Chiếu mở: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a8d8"
    ],
    "opponentReplyUci": "e8d8",
    "secondSolutionUci": [
      "d5c6",
      "d5f7"
    ],
    "explanationVi": "Phối hợp chiếu mở sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-01-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 515,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k1r4/1pp1b2p/p7/8/6n1/8/PPP2B1P/1K2Q3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "g4f2"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-02-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 670,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k2q3/ppp2b1p/8/2b3N1/8/8/PPP4P/1KRR4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [b4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "g5f7"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-05-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1025,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4r3/pkp4p/1p6/8/5Br1/7Q/PPP4P/1K3R2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [b5]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "g4f4"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-defl-06-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1165,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k6/ppp2p2/5b2/8/4q3/P6Q/1PP3PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a6]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "h3h8"
    ],
    "opponentReplyUci": "f6h8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-07-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1295,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k6/1pp4p/p5b1/5q2/1n5Q/4P3/PP5P/K1R1R3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c4]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f5b1"
    ],
    "opponentReplyUci": "c1b1",
    "secondSolutionUci": [
      "b4c2"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-08-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1415,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k2r3/1pp4p/p7/4q3/8/PP6/K1P4P/3RQ3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d1d8"
    ],
    "opponentReplyUci": "e8d8",
    "secondSolutionUci": [
      "e1e5"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-09-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1520,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4qr2/k1p3pp/pp6/8/4Q3/1P6/P5PP/4R2K b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "e1f1",
    "secondSolutionUci": [
      "e8e4"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-10-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1625,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "k4r2/p3q1p1/3p3p/N7/1Q6/8/PPP4P/1K3R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "e7f8",
    "secondSolutionUci": [
      "b4b7"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-11-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1775,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "1k3r2/1pp4p/p7/1q6/n7/3P3P/P3Q1P1/K4R2 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c1]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f8f1"
    ],
    "opponentReplyUci": "e2f1",
    "secondSolutionUci": [
      "b5b2"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-defl-12-cifm",
    "titleVi": "Đánh lạc hướng · Biến Thể Toàn Diện",
    "difficultyElo": 1925,
    "motif": "deflection",
    "motifLabelVi": "Đánh lạc hướng",
    "fen": "4rk2/1p2n1pp/5n2/q7/2B5/P7/1PP2Q1P/1KB5 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c7]!",
    "hintVi": "Chủ đề Đánh lạc hướng: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f2f6"
    ],
    "opponentReplyUci": "g7f6",
    "secondSolutionUci": [
      "c1h6"
    ],
    "explanationVi": "Phối hợp đánh lạc hướng sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-01-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 500,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k2r3/p1p3pp/1p6/8/8/7R/PPP3PP/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e8e1"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-02-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 655,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/ppp4p/6p1/7q/8/1P6/PKP3PP/5R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f1f8"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-03-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 795,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/p1pq3p/1p4p1/8/8/7Q/PPP4P/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e2]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d7d1"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-04-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 905,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k6/pp4pp/7r/B7/8/1P6/PKP4P/4R3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e1e8"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-05-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1015,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "3r4/pkp1r2p/1p6/8/7R/6B1/PPP4P/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e1]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d8d1"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-back-06-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1155,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k3r2/ppp3pp/6n1/8/8/1P1R4/PKP3PP/3R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [e6]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d3d8"
    ],
    "opponentReplyUci": "f8d8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-07-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1285,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k2r3/1pp2Q1p/p6q/8/1b6/6P1/PPP4P/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "h6c1"
    ],
    "opponentReplyUci": "b1c1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-08-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1405,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k3n2/ppp1b2p/8/8/8/1P5q/PKP4P/3R1R2 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [c8]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f1f8"
    ],
    "opponentReplyUci": "e7f8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-09-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1510,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k2r3/1pp2Q1p/p5q1/8/8/5N1P/PPP5/1K6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [b3]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "g6g1"
    ],
    "opponentReplyUci": "f3g1",
    "secondSolutionUci": [
      "e8e1"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-back-10-cifm",
    "titleVi": "Chiếu hết hàng đáy · Biến Thể Toàn Diện",
    "difficultyElo": 1615,
    "motif": "back_rank",
    "motifLabelVi": "Chiếu hết hàng đáy",
    "fen": "1k2r3/ppp4p/5n2/5p2/6q1/P7/1PP1Q1PP/1K1R4 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [d7]!",
    "hintVi": "Chủ đề Chiếu hết hàng đáy: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e2e8"
    ],
    "opponentReplyUci": "f6e8",
    "secondSolutionUci": [
      "d1d8"
    ],
    "explanationVi": "Phối hợp chiếu hết hàng đáy sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-01-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 505,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/pp5p/8/1q6/8/2p4R/P5PP/1KR5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [g4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "b5b2"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-02-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 660,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "3k4/6R1/7R/p6p/5n2/1P6/1KP5/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [a3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "h6h8"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-03-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 810,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/ppp4p/5Q2/8/q7/2n5/PP4PP/K1R5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a4a2"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-04-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1000,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1r6/kp4pp/1N2p3/2P5/4R3/2P5/1K5P/8 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [d5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "e4a4"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-05-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1120,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/p1p3pp/1p1q4/7Q/8/8/1P4PP/2RKR3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [e3]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d6d3"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 1
  },
  {
    "id": "tp-mate-06-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1230,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "k1r5/pp5p/N5pq/8/5Q2/8/PPP4P/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [c5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "f4b8"
    ],
    "opponentReplyUci": "c8b8",
    "secondSolutionUci": [
      "a6c7"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-07-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1330,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/ppp4p/4r3/8/q7/4p3/PP1n2PP/K1R1Q3 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a4a2"
    ],
    "opponentReplyUci": "a1a2",
    "secondSolutionUci": [
      "e6a6"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-08-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1470,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1krr4/p1p4p/Qp4p1/7q/3N4/8/PPP3PP/1K6 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Mã [e5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "d4c6"
    ],
    "opponentReplyUci": "b8a8",
    "secondSolutionUci": [
      "a6a7",
      "a6b7"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-09-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1610,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "1k6/ppp3pp/4b3/n7/q6Q/2P5/PP5P/KRN5 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a4a2"
    ],
    "opponentReplyUci": "c1a2",
    "secondSolutionUci": [
      "a5b3"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-10-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1730,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "k1r5/pp3qpp/8/1P6/R4B2/8/1KP4P/4Q3 w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Xe [h5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a4a7"
    ],
    "opponentReplyUci": "a8a7",
    "secondSolutionUci": [
      "e1a5"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-11-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1830,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "rk6/1pp3pp/4b3/q7/3Q4/2N5/PP4PP/KR6 b - - 0 1",
    "sideToMove": "b",
    "promptVi": "Đen đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [h4]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "a5a2"
    ],
    "opponentReplyUci": "c3a2",
    "secondSolutionUci": [
      "a8a2"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  },
  {
    "id": "tp-mate-12-cifm",
    "titleVi": "Lưới chiếu hết · Biến Thể Toàn Diện",
    "difficultyElo": 1930,
    "motif": "mating_net",
    "motifLabelVi": "Lưới chiếu hết",
    "fen": "6rk/pp4pp/5n2/3q4/7Q/P2B4/1PP5/1K5R w - - 0 1",
    "sideToMove": "w",
    "promptVi": "Trắng đi: Tìm đòn chiến thuật chính xác nhất để giành ưu thế quyết định!",
    "hintPieceVi": "Hãy dùng Hậu [a5]!",
    "hintVi": "Chủ đề Lưới chiếu hết: Tính trọn chuỗi nước cưỡng bức trước khi ra đòn.",
    "solutionUci": [
      "h4h7"
    ],
    "opponentReplyUci": "f6h7",
    "secondSolutionUci": [
      "h1h7"
    ],
    "explanationVi": "Phối hợp lưới chiếu hết sắc bén kết liễu thế trận.",
    "totalSteps": 2
  }
];

export const PUZZLE_AUTHORITATIVE_BY_ID = new Map(
  PUZZLE_AUTHORITATIVE_BANK.map((p) => [p.id, p]),
);

function csprngInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % maxExclusive;
}

function csprngShuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = csprngInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Builds a progressive CSPRNG-shuffled wave of all 316 unique tactical puzzle IDs
 * sorted across 8 escalating Elo bands so early puzzles start approachable and ramp smoothly up to 2200 Elo.
 * When a player exhausts wave N, the server seamlessly appends wave N+1 (no 84/84 static ceiling!).
 */
export function buildAuthoritativeProgressiveWaveDeck(waveNum = 1) {
  const sorted = [...PUZZLE_AUTHORITATIVE_BANK].sort((a, b) => a.difficultyElo - b.difficultyElo);
  if (waveNum > 1) {
    // Subsequent endless waves focus on mid-to-master tactical positions (Elo >= 950) in fresh CSPRNG order
    const advanced = sorted.filter((p) => p.difficultyElo >= 950);
    const pool = advanced.length >= 60 ? advanced : sorted;
    return csprngShuffle(pool).map((p) => p.id);
  }
  const bandCount = 8;
  const bandSize = Math.ceil(sorted.length / bandCount);
  const deck = [];
  for (let b = 0; b < bandCount; b += 1) {
    const slice = sorted.slice(b * bandSize, (b + 1) * bandSize);
    deck.push(...csprngShuffle(slice).map((p) => p.id));
  }
  return deck;
}

export function getAuthoritativePuzzleById(puzzleId) {
  return PUZZLE_AUTHORITATIVE_BY_ID.get(String(puzzleId || '').trim()) || null;
}

/**
 * Strips ALL solution moves and internal catalog IDs before sending a single active position to the client.
 */
export function toPublicServerPuzzlePrompt(puzzle, ordinalIndex = 0, waveNum = 1) {
  if (!puzzle) return null;
  const eloBoost = waveNum > 1 ? Math.min(400, (waveNum - 1) * 100) : 0;
  return {
    slotKey: `w${waveNum}_q${ordinalIndex + 1}`,
    titleVi: puzzle.titleVi,
    difficultyElo: puzzle.difficultyElo + eloBoost,
    motif: puzzle.motif,
    motifLabelVi: puzzle.motifLabelVi,
    fen: puzzle.fen,
    sideToMove: puzzle.sideToMove,
    promptVi: puzzle.promptVi,
    totalSteps: puzzle.totalSteps === 2 ? 2 : 1,
  };
}
