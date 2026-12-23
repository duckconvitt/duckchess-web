import { Chess, DEFAULT_POSITION } from 'chess.js';

export interface DetectedEcoOpening {
  ecoCode: string;
  nameVi: string;
}

interface EcoSeedLine {
  ecoCode: string;
  nameVi: string;
  moves: string[];
}

const MAX_DETECTION_PLIES = 16;

/**
 * Curated transposition-safe catalog of 70+ major chess openings, defenses,
 * gambits, and classical variations across ECO volumes A–E.
 */
const ECO_OPENING_SEEDS: readonly EcoSeedLine[] = [
  // --- Volume A: Flank Openings, English, Reti, Benoni, Dutch ---
  { ecoCode: 'A00', nameVi: 'Khai Cuộc Fianchetto Vua (Benko)', moves: ['g3'] },
  { ecoCode: 'A00', nameVi: 'Khai Cuộc Sokolsky (Orangutan)', moves: ['b4'] },
  { ecoCode: 'A01', nameVi: 'Khai Cuộc Larsen', moves: ['b3'] },
  { ecoCode: 'A02', nameVi: 'Khai Cuộc Bird', moves: ['f4'] },
  { ecoCode: 'A03', nameVi: 'Khai Cuộc Bird (Đối Xứng d5)', moves: ['f4', 'd5'] },
  { ecoCode: 'A04', nameVi: 'Khai Cuộc Réti', moves: ['Nf3'] },
  { ecoCode: 'A07', nameVi: 'Tấn Công Ấn Độ Vua (KIA)', moves: ['Nf3', 'd5', 'g3'] },
  { ecoCode: 'A09', nameVi: 'Khai Cuộc Réti Cổ Điển', moves: ['Nf3', 'd5', 'c4'] },
  { ecoCode: 'A10', nameVi: 'Khai Cuộc Anh', moves: ['c4'] },
  { ecoCode: 'A15', nameVi: 'Khai Cuộc Anh-Ấn Độ', moves: ['c4', 'Nf6'] },
  { ecoCode: 'A20', nameVi: 'Khai Cuộc Anh (Sicilia Đảo)', moves: ['c4', 'e5'] },
  { ecoCode: 'A22', nameVi: 'Khai Cuộc Anh Hai Mã', moves: ['c4', 'e5', 'Nc3', 'Nf6'] },
  { ecoCode: 'A30', nameVi: 'Khai Cuộc Anh Đối Xứng', moves: ['c4', 'c5'] },
  { ecoCode: 'A40', nameVi: 'Khai Cuộc Tốt Hậu', moves: ['d4'] },
  { ecoCode: 'A40', nameVi: 'Phòng Thủ Englund Gambit', moves: ['d4', 'e5'] },
  { ecoCode: 'A43', nameVi: 'Phòng Thủ Benoni Cổ', moves: ['d4', 'c5', 'd5'] },
  { ecoCode: 'A45', nameVi: 'Phòng Thủ Ấn Độ', moves: ['d4', 'Nf6'] },
  { ecoCode: 'A45', nameVi: 'Tấn Công Trompowsky', moves: ['d4', 'Nf6', 'Bg5'] },
  { ecoCode: 'A46', nameVi: 'Tấn Công Torre', moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5'] },
  { ecoCode: 'A52', nameVi: 'Gambit Budapest', moves: ['d4', 'Nf6', 'c4', 'e5'] },
  { ecoCode: 'A53', nameVi: 'Phòng Thủ Ấn Độ Cổ', moves: ['d4', 'Nf6', 'c4', 'd6'] },
  { ecoCode: 'A56', nameVi: 'Phòng Thủ Benoni', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5'] },
  { ecoCode: 'A57', nameVi: 'Gambit Benko (Volga)', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5'] },
  {
    ecoCode: 'A60',
    nameVi: 'Phòng Thủ Benoni Hiện Đại',
    moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'],
  },
  { ecoCode: 'A80', nameVi: 'Phòng Thủ Hà Lan', moves: ['d4', 'f5'] },
  {
    ecoCode: 'A87',
    nameVi: 'Phòng Thủ Hà Lan (Nhánh Leningrad)',
    moves: ['d4', 'f5', 'c4', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7'],
  },
  {
    ecoCode: 'A90',
    nameVi: 'Phòng Thủ Hà Lan (Bức Tường Đá Stonewall)',
    moves: ['d4', 'f5', 'c4', 'e6', 'g3', 'Nf6', 'Bg2', 'd5'],
  },

  // --- Volume B: Semi-Open Games (Scandinavian, Alekhine, Pirc, Caro-Kann, Sicilian) ---
  { ecoCode: 'B00', nameVi: 'Khai Cuộc Tốt Vua', moves: ['e4'] },
  { ecoCode: 'B00', nameVi: 'Phòng Thủ Nimzowitsch', moves: ['e4', 'Nc6'] },
  { ecoCode: 'B00', nameVi: 'Phòng Thủ Owen', moves: ['e4', 'b6', 'd4', 'Bb7'] },
  { ecoCode: 'B01', nameVi: 'Phòng Thủ Scandinavia', moves: ['e4', 'd5'] },
  {
    ecoCode: 'B01',
    nameVi: 'Phòng Thủ Scandinavia (Nhánh Hậu a5)',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'],
  },
  { ecoCode: 'B02', nameVi: 'Phòng Thủ Alekhine', moves: ['e4', 'Nf6'] },
  { ecoCode: 'B03', nameVi: 'Phòng Thủ Alekhine (Nhánh Tiến Tốt)', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4'] },
  { ecoCode: 'B06', nameVi: 'Phòng Thủ Hiện Đại (Modern)', moves: ['e4', 'g6', 'd4', 'Bg7'] },
  { ecoCode: 'B07', nameVi: 'Phòng Thủ Pirc', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { ecoCode: 'B10', nameVi: 'Phòng Thủ Caro-Kann', moves: ['e4', 'c6'] },
  { ecoCode: 'B12', nameVi: 'Phòng Thủ Caro-Kann (Nhánh Tiến Tốt)', moves: ['e4', 'c6', 'd4', 'd5', 'e5'] },
  {
    ecoCode: 'B13',
    nameVi: 'Phòng Thủ Caro-Kann (Nhánh Đổi Tốt)',
    moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'],
  },
  {
    ecoCode: 'B14',
    nameVi: 'Phòng Thủ Caro-Kann (Tấn Công Panov)',
    moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4'],
  },
  {
    ecoCode: 'B18',
    nameVi: 'Phòng Thủ Caro-Kann Cổ Điển',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
  },
  {
    ecoCode: 'B18',
    nameVi: 'Phòng Thủ Caro-Kann Cổ Điển',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6'],
  },
  { ecoCode: 'B20', nameVi: 'Phòng Thủ Sicilia', moves: ['e4', 'c5'] },
  {
    ecoCode: 'B21',
    nameVi: 'Phòng Thủ Sicilia (Gambit Smith-Morra)',
    moves: ['e4', 'c5', 'd4', 'cxd4', 'c3'],
  },
  { ecoCode: 'B22', nameVi: 'Phòng Thủ Sicilia (Nhánh Alapin)', moves: ['e4', 'c5', 'c3'] },
  { ecoCode: 'B23', nameVi: 'Phòng Thủ Sicilia Kín', moves: ['e4', 'c5', 'Nc3'] },
  { ecoCode: 'B23', nameVi: 'Phòng Thủ Sicilia (Tấn Công Grand Prix)', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'f4'] },
  { ecoCode: 'B30', nameVi: 'Phòng Thủ Sicilia (Nhánh Rossolimo)', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5'] },
  {
    ecoCode: 'B33',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Sveshnikov)',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'],
  },
  {
    ecoCode: 'B35',
    nameVi: 'Phòng Thủ Sicilia (Rồng Tăng Tốc)',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6'],
  },
  {
    ecoCode: 'B42',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Kan)',
    moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6'],
  },
  {
    ecoCode: 'B48',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Taimanov)',
    moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6'],
  },
  {
    ecoCode: 'B51',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Moscow)',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+'],
  },
  {
    ecoCode: 'B70',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Rồng)',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
  },
  {
    ecoCode: 'B80',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Scheveningen)',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6'],
  },
  {
    ecoCode: 'B90',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Najdorf)',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  },
  {
    ecoCode: 'B90',
    nameVi: 'Phòng Thủ Sicilia (Nhánh Najdorf)',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'],
  },

  // --- Volume C: French Defense & Open Games (1.e4 e5) ---
  { ecoCode: 'C00', nameVi: 'Phòng Thủ Pháp', moves: ['e4', 'e6'] },
  {
    ecoCode: 'C01',
    nameVi: 'Phòng Thủ Pháp (Nhánh Đổi Tốt)',
    moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'],
  },
  { ecoCode: 'C02', nameVi: 'Phòng Thủ Pháp (Nhánh Tiến Tốt)', moves: ['e4', 'e6', 'd4', 'd5', 'e5'] },
  {
    ecoCode: 'C02',
    nameVi: 'Phòng Thủ Pháp (Nhánh Tiến Tốt)',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
  },
  {
    ecoCode: 'C02',
    nameVi: 'Phòng Thủ Pháp (Nhánh Tiến Tốt)',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3', 'Nh6'],
  },
  { ecoCode: 'C03', nameVi: 'Phòng Thủ Pháp (Nhánh Tarrasch)', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2'] },
  { ecoCode: 'C11', nameVi: 'Phòng Thủ Pháp Cổ Điển', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
  { ecoCode: 'C15', nameVi: 'Phòng Thủ Pháp (Nhánh Winawer)', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },
  { ecoCode: 'C20', nameVi: 'Ván Cờ Mở (1.e4 e5)', moves: ['e4', 'e5'] },
  { ecoCode: 'C21', nameVi: 'Ván Cờ Trung Tâm', moves: ['e4', 'e5', 'd4', 'exd4'] },
  { ecoCode: 'C21', nameVi: 'Gambit Đan Mạch', moves: ['e4', 'e5', 'd4', 'exd4', 'c3'] },
  { ecoCode: 'C23', nameVi: 'Khai Cuộc Tượng', moves: ['e4', 'e5', 'Bc4'] },
  { ecoCode: 'C25', nameVi: 'Ván Cờ Viên', moves: ['e4', 'e5', 'Nc3'] },
  { ecoCode: 'C30', nameVi: 'Gambit Vua', moves: ['e4', 'e5', 'f4'] },
  { ecoCode: 'C30', nameVi: 'Gambit Vua Từ Chối', moves: ['e4', 'e5', 'f4', 'Bc5'] },
  { ecoCode: 'C33', nameVi: 'Gambit Vua Chấp Nhận', moves: ['e4', 'e5', 'f4', 'exf4'] },
  { ecoCode: 'C41', nameVi: 'Phòng Thủ Philidor', moves: ['e4', 'e5', 'Nf3', 'd6'] },
  { ecoCode: 'C42', nameVi: 'Phòng Thủ Petrov (Nga)', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { ecoCode: 'C44', nameVi: 'Khai Cuộc Ponziani', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'c3'] },
  { ecoCode: 'C45', nameVi: 'Ván Cờ Scotland (Scotch)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { ecoCode: 'C46', nameVi: 'Ván Cờ Ba Mã', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'] },
  { ecoCode: 'C47', nameVi: 'Ván Cờ Bốn Mã', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { ecoCode: 'C50', nameVi: 'Khai Cuộc Ý (Giuoco Piano)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  {
    ecoCode: 'C50',
    nameVi: 'Khai Cuộc Ý (Giuoco Piano)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'O-O', 'd6'],
  },
  {
    ecoCode: 'C51',
    nameVi: 'Gambit Evans',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'],
  },
  {
    ecoCode: 'C54',
    nameVi: 'Khai Cuộc Ý (Tấn Công Trung Tâm)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
  },
  { ecoCode: 'C55', nameVi: 'Phòng Thủ Hai Mã', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  {
    ecoCode: 'C57',
    nameVi: 'Phòng Thủ Hai Mã (Tấn Công Fried Liver)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'],
  },
  { ecoCode: 'C60', nameVi: 'Khai Cuộc Tây Ban Nha', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  {
    ecoCode: 'C65',
    nameVi: 'Khai Cuộc Tây Ban Nha (Phòng Thủ Berlin)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
  },
  {
    ecoCode: 'C68',
    nameVi: 'Khai Cuộc Tây Ban Nha (Nhánh Đổi Tượng)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'],
  },
  {
    ecoCode: 'C70',
    nameVi: 'Khai Cuộc Tây Ban Nha (Phòng Thủ Morphy)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'],
  },
  {
    ecoCode: 'C78',
    nameVi: 'Khai Cuộc Tây Ban Nha',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
  },
  {
    ecoCode: 'C78',
    nameVi: 'Khai Cuộc Tây Ban Nha',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'b5', 'Bb3', 'Bc5'],
  },
  {
    ecoCode: 'C80',
    nameVi: 'Khai Cuộc Tây Ban Nha Mở',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4'],
  },
  {
    ecoCode: 'C84',
    nameVi: 'Khai Cuộc Tây Ban Nha Kín',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
  },
  {
    ecoCode: 'C89',
    nameVi: 'Khai Cuộc Tây Ban Nha (Phản Công Marshall)',
    moves: [
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bb5',
      'a6',
      'Ba4',
      'Nf6',
      'O-O',
      'Be7',
      'Re1',
      'b5',
      'Bb3',
      'O-O',
      'c3',
      'd5',
    ],
  },

  // --- Volume D: Closed Games, London, Queen's Gambit, Slav, Grunfeld ---
  { ecoCode: 'D00', nameVi: 'Ván Cờ Tốt Hậu (1.d4 d5)', moves: ['d4', 'd5'] },
  { ecoCode: 'D00', nameVi: 'Gambit Blackmar-Diemer', moves: ['d4', 'd5', 'e4', 'dxe4', 'Nc3'] },
  { ecoCode: 'D02', nameVi: 'Hệ Thống Luân Đôn', moves: ['d4', 'd5', 'Bf4'] },
  { ecoCode: 'D02', nameVi: 'Hệ Thống Luân Đôn', moves: ['d4', 'Nf6', 'Bf4'] },
  { ecoCode: 'D02', nameVi: 'Hệ Thống Luân Đôn', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  {
    ecoCode: 'D02',
    nameVi: 'Hệ Thống Luân Đôn',
    moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4', 'e6', 'e3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6'],
  },
  { ecoCode: 'D04', nameVi: 'Hệ Thống Colle', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3'] },
  { ecoCode: 'D06', nameVi: 'Gambit Hậu', moves: ['d4', 'd5', 'c4'] },
  { ecoCode: 'D07', nameVi: 'Phòng Thủ Chigorin', moves: ['d4', 'd5', 'c4', 'Nc6'] },
  { ecoCode: 'D08', nameVi: 'Phản Gambit Albin', moves: ['d4', 'd5', 'c4', 'e5'] },
  { ecoCode: 'D10', nameVi: 'Phòng Thủ Slav', moves: ['d4', 'd5', 'c4', 'c6'] },
  { ecoCode: 'D15', nameVi: 'Phòng Thủ Slav Chính Thống', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'] },
  { ecoCode: 'D20', nameVi: 'Gambit Hậu Chấp Nhận (QGA)', moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { ecoCode: 'D30', nameVi: 'Khai Cuộc Hậu Dâng Tốt Cánh', moves: ['d4', 'd5', 'c4', 'e6'] },
  {
    ecoCode: 'D32',
    nameVi: 'Phòng Thủ Tarrasch',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5'],
  },
  {
    ecoCode: 'D35',
    nameVi: 'Khai Cuộc Hậu Dâng Tốt Cánh (Nhánh Đổi)',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5'],
  },
  {
    ecoCode: 'D37',
    nameVi: 'Khai Cuộc Hậu Dâng Tốt Cánh',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Be7'],
  },
  {
    ecoCode: 'D37',
    nameVi: 'Khai Cuộc Hậu Dâng Tốt Cánh',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Be7', 'Bf4', 'dxc4', 'e3', 'O-O'],
  },
  {
    ecoCode: 'D38',
    nameVi: 'Phòng Thủ Ragozin',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Bb4'],
  },
  {
    ecoCode: 'D43',
    nameVi: 'Phòng Thủ Semi-Slav',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'c6'],
  },
  {
    ecoCode: 'D53',
    nameVi: 'Khai Cuộc Hậu Dâng Tốt Cánh Cổ Điển (4.Bg5)',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
  },
  {
    ecoCode: 'D80',
    nameVi: 'Phòng Thủ Grünfeld',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
  },
  {
    ecoCode: 'D85',
    nameVi: 'Phòng Thủ Grünfeld (Nhánh Đổi)',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4'],
  },

  // --- Volume E: Catalan, Nimzo-Indian, Queen's Indian, Bogo-Indian, King's Indian ---
  {
    ecoCode: 'E00',
    nameVi: 'Khai Cuộc Catalan',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'],
  },
  {
    ecoCode: 'E04',
    nameVi: 'Khai Cuộc Catalan Mở',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4'],
  },
  {
    ecoCode: 'E11',
    nameVi: 'Phòng Thủ Bogo-Ấn Độ',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+'],
  },
  {
    ecoCode: 'E12',
    nameVi: 'Phòng Thủ Ấn Độ Hậu',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'],
  },
  {
    ecoCode: 'E20',
    nameVi: 'Phòng Thủ Nimzo-Ấn Độ',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
  },
  {
    ecoCode: 'E32',
    nameVi: 'Phòng Thủ Nimzo-Ấn Độ Cổ Điển (4.Qc2)',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2'],
  },
  {
    ecoCode: 'E60',
    nameVi: 'Phòng Thủ Ấn Độ Vua',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
  },
  {
    ecoCode: 'E76',
    nameVi: 'Phòng Thủ Ấn Độ Vua (Tấn Công Bốn Tốt)',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f4'],
  },
  {
    ecoCode: 'E80',
    nameVi: 'Phòng Thủ Ấn Độ Vua (Nhánh Sämisch)',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3'],
  },
  {
    ecoCode: 'E91',
    nameVi: 'Phòng Thủ Ấn Độ Vua Cổ Điển',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2'],
  },
  {
    ecoCode: 'E92',
    nameVi: 'Phòng Thủ Ấn Độ Vua',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'],
  },
];

const UCI_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$/;

function normalizeBoardTurnKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return `${parts[0]} ${parts[1] ?? 'w'}`;
}

function tryApplyUciOrSanMove(chess: Chess, rawMove: string): boolean {
  if (typeof rawMove !== 'string') return false;
  const cleaned = rawMove
    .trim()
    .replace(/^\d+\.(?:\.\.)?\s*/, '')
    .replace(/[!?]+$/g, '')
    .trim();
  if (!cleaned) return false;

  const uciMatch = UCI_PATTERN.exec(cleaned);
  try {
    if (uciMatch) {
      const [, from, to, promotion] = uciMatch;
      const applied = chess.move({
        from,
        to,
        ...(promotion ? { promotion: promotion.toLowerCase() } : {}),
      });
      return Boolean(applied);
    }

    const normalizedSan = cleaned.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    const applied = chess.move(normalizedSan, { strict: false });
    return Boolean(applied);
  } catch {
    return false;
  }
}

let cachedEcoPositionMap: Map<string, DetectedEcoOpening> | null = null;

function getEcoPositionMap(): Map<string, DetectedEcoOpening> {
  if (cachedEcoPositionMap) {
    return cachedEcoPositionMap;
  }

  const map = new Map<string, DetectedEcoOpening>();
  for (const entry of ECO_OPENING_SEEDS) {
    const chess = new Chess();
    let valid = true;
    for (const move of entry.moves) {
      if (!tryApplyUciOrSanMove(chess, move)) {
        valid = false;
        break;
      }
    }
    if (valid) {
      map.set(normalizeBoardTurnKey(chess.fen()), {
        ecoCode: entry.ecoCode,
        nameVi: entry.nameVi,
      });
    }
  }

  cachedEcoPositionMap = map;
  return map;
}

function extractFallbackMoveTokensFromPgn(pgn: string): string[] {
  const withoutHeaders = pgn.replace(/^\s*\[[^\]]*\]\s*$/gm, ' ');
  const withoutComments = withoutHeaders
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\r\n]*/g, ' ');

  // Strip nested RAV variations (...) iteratively
  let stripped = withoutComments;
  while (/\([^()]*\)/.test(stripped)) {
    stripped = stripped.replace(/\([^()]*\)/g, ' ');
  }

  return stripped
    .replace(/\$\d+/g, ' ')
    .replace(/\b(?:1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
    .replace(/\b\d+\.(?:\.\.)?/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .slice(0, MAX_DETECTION_PLIES);
}

/**
 * Detects the deepest known ECO opening encountered within the first 16 plies
 * of a move list (accepts UCI moves, SAN moves, or a mix of both), completely
 * invariant to move-order transpositions.
 */
export function detectEcoOpeningFromMoves(uciOrSanMoves: string[]): DetectedEcoOpening | null {
  if (!Array.isArray(uciOrSanMoves) || uciOrSanMoves.length === 0) {
    return null;
  }

  const ecoMap = getEcoPositionMap();
  const chess = new Chess();
  const maxPlies = Math.min(uciOrSanMoves.length, MAX_DETECTION_PLIES);
  let deepestMatch: DetectedEcoOpening | null = null;

  for (let i = 0; i < maxPlies; i += 1) {
    if (!tryApplyUciOrSanMove(chess, uciOrSanMoves[i])) {
      break;
    }
    const matched = ecoMap.get(normalizeBoardTurnKey(chess.fen()));
    if (matched) {
      deepestMatch = { ecoCode: matched.ecoCode, nameVi: matched.nameVi };
    }
  }

  return deepestMatch;
}

/**
 * Detects the deepest known ECO opening encountered within the first 16 plies
 * of a PGN game string (supports headers, Chess.com/Lichess clock comments,
 * variations, NAGs, or raw PGN movetext).
 */
export function detectEcoOpeningFromPgn(pgn: string): DetectedEcoOpening | null {
  if (typeof pgn !== 'string' || !pgn.trim()) {
    return null;
  }

  const defaultKey = normalizeBoardTurnKey(DEFAULT_POSITION);

  // Check explicit non-standard starting FEN header before parsing
  const fenHeaderMatch = /\[\s*FEN\s+"([^"]+)"\s*\]/i.exec(pgn);
  if (fenHeaderMatch && normalizeBoardTurnKey(fenHeaderMatch[1]) !== defaultKey) {
    return null;
  }

  try {
    const chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
    const history = chess.history();
    if (history.length > 0) {
      return detectEcoOpeningFromMoves(history.slice(0, MAX_DETECTION_PLIES));
    }
  } catch {
    // Fall through to resilient token extractor for incomplete/annotated PGN snippets
  }

  const fallbackTokens = extractFallbackMoveTokensFromPgn(pgn);
  if (fallbackTokens.length === 0) {
    return null;
  }
  return detectEcoOpeningFromMoves(fallbackTokens);
}
