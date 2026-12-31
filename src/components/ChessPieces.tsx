import React, { useEffect, useState, useSyncExternalStore } from 'react';
import type { PieceSymbol } from 'chess.js';
import type { PieceThemeId } from '@/shared/types';
import { PIECE_THEMES, STORAGE_KEYS } from '@/shared/constants';

interface ChessPieceSvgProps {
  color: 'w' | 'b';
  type: PieceSymbol;
  className?: string;
  themeOverride?: PieceThemeId;
}

const ALL_PIECE_CODES = [
  'wp', 'wn', 'wb', 'wr', 'wq', 'wk',
  'bp', 'bn', 'bb', 'br', 'bq', 'bk',
] as const;

export const PAID_SHOP_PIECE_THEMES = new Set<PieceThemeId>(['sweet', 'wizard']);

export function isPaidShopPieceTheme(theme: string): boolean {
  return PAID_SHOP_PIECE_THEMES.has(theme as PieceThemeId);
}

let verifiedOwnedShopThemes = new Set<PieceThemeId>();
let hasConfiguredVerifiedShopThemes = false;

function shouldEnforceShopThemeOwnership(): boolean {
  return typeof window !== 'undefined' || hasConfiguredVerifiedShopThemes;
}

let activePieceThemeStore: PieceThemeId = (() => {
  if (typeof window === 'undefined') return 'neo';
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PIECE_THEME);
    if (saved && Object.prototype.hasOwnProperty.call(PIECE_THEMES, saved)) {
      if (isPaidShopPieceTheme(saved)) {
        return 'neo';
      }
      return saved as PieceThemeId;
    }
  } catch {
    // Ignore storage errors
  }
  return 'neo';
})();

const pieceThemeListeners = new Set<() => void>();

export function setVerifiedOwnedShopPieceThemes(themes: readonly PieceThemeId[]): void {
  hasConfiguredVerifiedShopThemes = true;
  const nextSet = new Set<PieceThemeId>();
  for (const t of themes) {
    if (isPaidShopPieceTheme(t)) {
      nextSet.add(t);
    }
  }
  verifiedOwnedShopThemes = nextSet;
  if (
    isPaidShopPieceTheme(activePieceThemeStore) &&
    !verifiedOwnedShopThemes.has(activePieceThemeStore)
  ) {
    activePieceThemeStore = 'neo';
    for (const listener of pieceThemeListeners) {
      listener();
    }
  }
}

export function getActivePieceTheme(): PieceThemeId {
  return activePieceThemeStore;
}

export function setActivePieceTheme(next: PieceThemeId): void {
  if (!Object.prototype.hasOwnProperty.call(PIECE_THEMES, next)) return;
  const clamped: PieceThemeId =
    shouldEnforceShopThemeOwnership() &&
    isPaidShopPieceTheme(next) &&
    !verifiedOwnedShopThemes.has(next)
      ? 'neo'
      : next;
  if (activePieceThemeStore === clamped) return;
  activePieceThemeStore = clamped;
  for (const listener of pieceThemeListeners) {
    listener();
  }
}

function subscribePieceTheme(listener: () => void): () => void {
  pieceThemeListeners.add(listener);
  return () => {
    pieceThemeListeners.delete(listener);
  };
}

const IMAGE_PIECE_THEMES = new Set<PieceThemeId>(['neo', 'sweet', 'wizard']);
const preloadedImageThemes = new Set<PieceThemeId>();

export function preloadImagePieceTheme(themeId: PieceThemeId): void {
  if (
    !IMAGE_PIECE_THEMES.has(themeId) ||
    preloadedImageThemes.has(themeId) ||
    typeof window === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return;
  }
  preloadedImageThemes.add(themeId);
  for (const code of ALL_PIECE_CODES) {
    const img = new Image();
    img.src = `/pieces/${themeId}/${code}.png`;
  }
}

interface StauntonPalette {
  whiteFill: string;
  whiteStroke: string;
  whiteDetail: string;
  blackFill: string;
  blackStroke: string;
  blackDetail: string;
  blackSheen: string;
}

const STAUNTON_PALETTES: Record<'classic' | 'wood' | 'crystal', StauntonPalette> = {
  classic: {
    whiteFill: '#FFFFFF',
    whiteStroke: '#1F1E1B',
    whiteDetail: '#D4D2CD',
    blackFill: '#2B2927',
    blackStroke: '#121110',
    blackDetail: '#C2BFBA',
    blackSheen: '#8C8983',
  },
  wood: {
    whiteFill: '#FDF0D5',
    whiteStroke: '#3D2310',
    whiteDetail: '#C89F68',
    blackFill: '#4A2B13',
    blackStroke: '#1E1006',
    blackDetail: '#DFB987',
    blackSheen: '#8B5A2B',
  },
  crystal: {
    whiteFill: '#F0F9FF',
    whiteStroke: '#0F2942',
    whiteDetail: '#7DD3FC',
    blackFill: '#17314F',
    blackStroke: '#091524',
    blackDetail: '#93C5FD',
    blackSheen: '#3B82F6',
  },
};

function renderStauntonVectorPiece(
  color: 'w' | 'b',
  type: PieceSymbol,
  className: string,
  dropClass: string,
  pal: StauntonPalette,
): React.ReactElement | null {
  const isWhite = color === 'w';
  switch (type) {
    case 'p':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={pal.whiteFill}
            stroke={pal.whiteStroke}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <path d="M12.5 37.5h20" stroke={pal.whiteDetail} strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={pal.blackFill}
            stroke={pal.blackStroke}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <path d="M12.5 37.5h20" stroke={pal.blackDetail} strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );

    case 'r':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={pal.whiteFill} stroke={pal.whiteStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
            <path d="M11 14h23" fill="none" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={pal.blackFill} stroke={pal.blackStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z" />
            <path d="M14 29.5v-13h17v13H14z" />
            <path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" />
            <path d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none" stroke={pal.blackDetail} strokeWidth="1" />
          </g>
        </svg>
      );

    case 'n':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.whiteStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={pal.whiteFill} />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
              fill={pal.whiteFill}
            />
            <path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill={pal.whiteStroke} />
            <path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill={pal.whiteStroke} />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.blackStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={pal.blackFill} />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
              fill={pal.blackFill}
            />
            <path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill={pal.blackDetail} stroke={pal.blackDetail} />
            <path d="M14.933 15.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill={pal.blackDetail} stroke={pal.blackDetail} />
            <path
              d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
              fill={pal.blackSheen}
              stroke="none"
            />
          </g>
        </svg>
      );

    case 'b':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.whiteStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <g fill={pal.whiteFill}>
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
            </g>
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.blackStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <g fill={pal.blackFill}>
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
            </g>
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={pal.blackDetail} strokeWidth="1.2" />
          </g>
        </svg>
      );

    case 'q':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={pal.whiteFill} stroke={pal.whiteStroke} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-13.5V25L7 14l2 12z" />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
            <circle cx="6" cy="12" r="2.2" />
            <circle cx="14" cy="9" r="2.2" />
            <circle cx="22.5" cy="8" r="2.2" />
            <circle cx="31" cy="9" r="2.2" />
            <circle cx="39" cy="12" r="2.2" />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={pal.blackFill} stroke={pal.blackStroke} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="12" r="2.2" />
            <circle cx="14" cy="9" r="2.2" />
            <circle cx="22.5" cy="8" r="2.2" />
            <circle cx="31" cy="9" r="2.2" />
            <circle cx="39" cy="12" r="2.2" />
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
            <path d="M11 29.5c3.5-1 19.5-1 23 0M12 33c6-1 15-1 21 0M11.5 37c6.5 1 15.5 1 22 0" fill="none" stroke={pal.blackDetail} strokeWidth="1" />
          </g>
        </svg>
      );

    case 'k':
      return isWhite ? (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.whiteStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={pal.whiteFill} />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={pal.whiteFill}
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill="none" stroke={pal.blackStroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6" />
            <path d="M20 8h5" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={pal.blackFill} />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={pal.blackFill}
            />
            <path
              d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"
              stroke={pal.blackDetail}
              strokeWidth="1.1"
            />
          </g>
        </svg>
      );

    default:
      return null;
  }
}

function renderMeridaBookPiece(
  color: 'w' | 'b',
  type: PieceSymbol,
  className: string,
  dropClass: string,
): React.ReactElement | null {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FAF6EE' : '#23201E';
  const stroke = isWhite ? '#1D1B18' : '#0E0D0C';
  const inner = isWhite ? '#1D1B18' : '#E7DFD2';

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
            <circle cx="22.5" cy="12.5" r="4.3" />
            <path d="M17.5 19.5h10l-1.6 3.5c1.8 2.4 5.6 6.2 6.1 12.5H13c.5-6.3 4.3-10.1 6.1-12.5L17.5 19.5z" />
            <rect x="11" y="35.5" width="23" height="3.5" rx="1.4" />
          </g>
          <path d="M16 32.5h13" stroke={inner} strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M11 9.5h4.5v3.2h4.2V9.5h5.6v3.2h4.2V9.5H34v6.5l-3 2.5v13l3.2 3.2V39H10.8v-4.3L14 31.5v-13l-3-2.5V9.5z" />
          </g>
          <path d="M14.2 18.5h16.6M14.2 31.5h16.6M12 35.2h21" stroke={inner} strokeWidth="1.25" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 35.5c.4-6.4 5.8-8.7 6.8-14.2-2.6 1.9-5.3 3.8-8.5 3.4-1.8-.3-3.4-2.1-2.8-4.2.9-3.1 4.8-8.4 7.8-10.7l1.1-3.3 3.1 2.4c1.3-.9 3-1.4 4.1-.5.6.5.7 1.7.4 2.7 5.2 2.4 8.2 9.4 7.5 24.4H15z" />
            <rect x="12" y="35.5" width="24" height="3.5" rx="1.4" />
          </g>
          <circle cx="18.2" cy="15.8" r="1.15" fill={inner} />
          <path d="M27.5 13.5c3.4 2.6 5.2 8.2 4.8 19.5" fill="none" stroke={inner} strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
            <circle cx="22.5" cy="7.8" r="2.3" />
            <path d="M22.5 10.5c-6.8 4.4-8.2 12.2-4.6 18.2h9.2c3.6-6 2.2-13.8-4.6-18.2z" />
            <path d="M15.2 28.7h14.6l2.4 4.3H12.8l2.4-4.3z" />
            <rect x="10.5" y="35.5" width="24" height="3.5" rx="1.4" />
          </g>
          <path d="M22.5 15v6.5M19.5 18.2h6" stroke={inner} strokeWidth="1.45" strokeLinecap="round" />
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.75" strokeLinejoin="round">
            <path d="M8.5 14.5l5.5 12 3.8-13.5 4.7 13 4.7-13 3.8 13.5 5.5-12-3.2 17.5H11.7L8.5 14.5z" />
            <circle cx="8.2" cy="12.5" r="2" />
            <circle cx="17.8" cy="10.5" r="2" />
            <circle cx="22.5" cy="9.5" r="2.1" />
            <circle cx="27.2" cy="10.5" r="2" />
            <circle cx="36.8" cy="12.5" r="2" />
            <rect x="11" y="35" width="23" height="3.8" rx="1.5" />
          </g>
          <path d="M12.5 32h20" stroke={inner} strokeWidth="1.3" strokeLinecap="round" opacity="0.75" />
        </svg>
      );
    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 5.5v6M19.5 8.5h6" />
            <path d="M22.5 23.5c-2.5-5-8.5-7.2-11.5-2.8-2.4 3.5.5 8.2 3.2 11.3h16.6c2.7-3.1 5.6-7.8 3.2-11.3-3-4.4-9-2.2-11.5 2.8z" />
            <path d="M19.2 14.5c0-2 1.5-3.2 3.3-3.2s3.3 1.2 3.3 3.2c0 2.5-3.3 8.2-3.3 8.2s-3.3-5.7-3.3-8.2z" />
            <rect x="11" y="35" width="23" height="3.8" rx="1.5" />
          </g>
          <path d="M14 32h17" stroke={inner} strokeWidth="1.3" strokeLinecap="round" opacity="0.75" />
        </svg>
      );
    default:
      return null;
  }
}

function renderMinimalEsportsPiece(
  color: 'w' | 'b',
  type: PieceSymbol,
  className: string,
  dropClass: string,
): React.ReactElement | null {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FFFFFF' : '#181A1F';
  const stroke = isWhite ? '#14161A' : '#F3F4F6';
  const accent = isWhite ? '#81B64C' : '#F59E0B';

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinejoin="round">
            <circle cx="22.5" cy="13.5" r="5" />
            <path d="M15.5 34l3.5-13h7l3.5 13z" />
            <rect x="11.5" y="34" width="22" height="4.5" rx="2" />
          </g>
          <line x1="16.5" y1="31" x2="28.5" y2="31" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinejoin="round">
            <path d="M12 10h4.5v3.5h3.8V10h4.4v3.5h3.8V10H33v7l-2.5 2v14H14.5V19L12 17z" />
            <rect x="10.5" y="33.5" width="24" height="5" rx="2" />
          </g>
          <line x1="16" y1="30" x2="29" y2="30" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinejoin="round">
            <path d="M14.5 33.5l3.5-10.5-6-1.5 2.2-6.5L22 9l3.5 2.5 2.5-2 4.5 8.5v15.5z" />
            <rect x="11" y="33.5" width="23.5" height="5" rx="2" />
          </g>
          <circle cx="20.5" cy="15.5" r="1.5" fill={accent} />
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinejoin="round">
            <circle cx="22.5" cy="8.5" r="2.4" />
            <path d="M22.5 11.5L30.5 24l-3 9.5h-10L14.5 24z" />
            <rect x="11" y="33.5" width="23" height="5" rx="2" />
          </g>
          <path d="M22.5 17.5v6M19.5 20.5h6" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.05" strokeLinejoin="round">
            <polygon points="8.5,14 15.5,25 22.5,10 29.5,25 36.5,14 33,33.5 12,33.5" />
            <rect x="10.5" y="33.5" width="24" height="5" rx="2" />
          </g>
          <line x1="15" y1="30" x2="30" y2="30" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={`${className} ${dropClass}`}>
          <g fill={fill} stroke={stroke} strokeWidth="2.05" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 5.5v6.5M19.3 8.7h6.4" />
            <path d="M12 20.5l5.5-5.5 5 5 5-5 5.5 5.5-2.2 13H14.2z" />
            <rect x="10.5" y="33.5" width="24" height="5" rx="2" />
          </g>
          <line x1="15" y1="30" x2="30" y2="30" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

const ChessPieceSvgInner: React.FC<ChessPieceSvgProps> = ({
  color,
  type,
  className = 'w-[90%] h-[90%]',
  themeOverride,
}) => {
  const subscribedTheme = useSyncExternalStore(
    subscribePieceTheme,
    getActivePieceTheme,
    () => 'neo' as PieceThemeId,
  );
  const rawTheme: PieceThemeId = subscribedTheme;
  const safeActiveTheme: PieceThemeId =
    shouldEnforceShopThemeOwnership() &&
    isPaidShopPieceTheme(rawTheme) &&
    !verifiedOwnedShopThemes.has(rawTheme)
      ? 'neo'
      : rawTheme;
  const effectiveTheme: PieceThemeId = themeOverride ?? safeActiveTheme;
  const [useFallbackSvg, setUseFallbackSvg] = useState(false);

  useEffect(() => {
    setUseFallbackSvg(false);
  }, [effectiveTheme, color, type]);

  if (IMAGE_PIECE_THEMES.has(effectiveTheme) && !useFallbackSvg) {
    preloadImagePieceTheme(effectiveTheme);
    return (
      <img
        src={`/pieces/${effectiveTheme}/${color}${type}.png`}
        alt=""
        decoding="async"
        draggable={false}
        onError={() => setUseFallbackSvg(true)}
        className={`${className} object-contain select-none pointer-events-none`}
      />
    );
  }

  const dropClass = 'drop-shadow-[0_2px_2px_rgba(0,0,0,0.34)] select-none pointer-events-none';

  if (effectiveTheme === 'merida') {
    return renderMeridaBookPiece(color, type, className, dropClass);
  }

  if (effectiveTheme === 'minimal') {
    return renderMinimalEsportsPiece(color, type, className, dropClass);
  }

  const paletteKey: 'classic' | 'wood' | 'crystal' =
    effectiveTheme === 'wood'
      ? 'wood'
      : effectiveTheme === 'crystal'
        ? 'crystal'
        : 'classic';

  return renderStauntonVectorPiece(color, type, className, dropClass, STAUNTON_PALETTES[paletteKey]);
};

export const ChessPieceSvg = React.memo(ChessPieceSvgInner);

export const PieceThemeBadge: React.FC<{
  themeId: PieceThemeId;
  boxClassName?: string;
  pieceClassName?: string;
}> = React.memo(({ themeId, boxClassName = 'h-7 w-7 rounded-md', pieceClassName = 'h-5 w-5' }) => {
  const spec = PIECE_THEMES[themeId] ?? PIECE_THEMES.neo;
  if (spec.badgeSrc) {
    return (
      <img
        src={spec.badgeSrc}
        alt={spec.labelVi}
        decoding="async"
        draggable={false}
        className={`shrink-0 object-contain select-none ${boxClassName}`}
      />
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden shadow-sm ${boxClassName}`}
      style={{ backgroundColor: spec.previewBgHex }}
    >
      <ChessPieceSvg
        color="w"
        type="n"
        themeOverride={themeId}
        className={pieceClassName}
      />
    </div>
  );
});
