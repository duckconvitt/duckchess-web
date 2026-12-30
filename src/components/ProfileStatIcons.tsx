import React from 'react';

/**
 * Clean, human-crafted 24x24 geometric duotone & flat micro-icons for Player Profile & Sidebar HUD.
 * Modeled after Duolingo / Chess.com / Lichess iconography — bold 2-curve silhouettes that stay
 * razor-sharp at 12px–22px with zero AI/RPG jagged clutter.
 */

export const StreakFlameIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    {/* Smooth outer teardrop flame */}
    <path
      d="M12.65 2.35c.38 2.68-.92 4.62-2.45 6.24-1.35 1.43-2.55 2.86-2.55 4.96 0 1.06.38 2.04 1.02 2.8-.24-.95.12-2.06.98-2.86.34-.31.88-.1.92.36.09 1.04.76 1.72 1.58 2.35.95.73 1.85 1.65 1.85 3.05 0 1.33-.86 2.36-2 2.75 4.18-.2 7-3.36 7-7.45 0-4.38-2.76-8.44-5.6-11.98-.3-.37-.82-.11-.75.28Z"
      fill="#FF7A1A"
    />
    <path
      d="M12.5 2.2C8.35 5.8 5 9.85 5 14.55 5 18.82 8.12 22 12.15 22c4.08 0 6.85-3.15 6.85-7.35 0-3.85-2.22-7.42-4.88-10.88-.42-.55-.92-1.1-1.62-1.57Z"
      fill="#FF8C24"
    />
    {/* Smooth warm golden inner core */}
    <path
      d="M12.18 10.6c-1.52 1.65-2.68 3.3-2.68 5.32 0 1.98 1.24 3.48 2.82 3.48 1.62 0 2.78-1.42 2.78-3.35 0-1.76-.96-3.42-2.28-5.12-.2-.26-.44-.53-.64-.33Z"
      fill="#FFD460"
    />
  </svg>
);

export const RatingTrophyIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M7 4h10v5.5a5 5 0 0 1-10 0V4Z"
      fill="currentColor"
    />
    <path
      d="M7 5.5H4.75A1.75 1.75 0 0 0 3 7.25v.5A3.75 3.75 0 0 0 6.75 11.5H7.3M17 5.5h2.25A1.75 1.75 0 0 1 21 7.25v.5a3.75 3.75 0 0 1-3.75 3.75h-.55"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M12 14.5v3.5M8.5 20h7"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const AcademyMapIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 3.5 3.5 7.75 12 12l8.5-4.25L12 3.5Z"
      fill="currentColor"
    />
    <path
      d="M6.5 10.6v4.65c0 1.65 2.46 3.25 5.5 3.25s5.5-1.6 5.5-3.25V10.6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M20.5 8v5.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const WinRateChartIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.5" y="12.5" width="4.2" height="7.5" rx="1.4" fill="currentColor" opacity="0.55" />
    <rect x="9.9" y="8.5" width="4.2" height="11.5" rx="1.4" fill="currentColor" opacity="0.8" />
    <rect x="16.3" y="4" width="4.2" height="16" rx="1.4" fill="currentColor" />
  </svg>
);

export const PuzzleKnightIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M14.5 3.5c-.97 0-1.75.78-1.75 1.75 0 .35.1.67.28.94H9.2A2.2 2.2 0 0 0 7 8.4v3.83c.27-.18.59-.28.94-.28.97 0 1.75.78 1.75 1.75s-.78 1.75-1.75 1.75c-.35 0-.67-.1-.94-.28v3.13A2.2 2.2 0 0 0 9.2 20.5h8.6a2.2 2.2 0 0 0 2.2-2.2V8.4a2.2 2.2 0 0 0-2.2-2.2h-1.83c.18-.27.28-.59.28-.94 0-.97-.78-1.75-1.75-1.75Z"
      fill="currentColor"
    />
  </svg>
);

export const HeartLifeIcon: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 20.4s-7.5-4.55-7.5-10.35A4.45 4.45 0 0 1 8.95 5.6c1.48 0 2.52.72 3.05 1.55.53-.83 1.57-1.55 3.05-1.55a4.45 4.45 0 0 1 4.45 4.45c0 5.8-7.5 10.35-7.5 10.35Z" />
  </svg>
);
