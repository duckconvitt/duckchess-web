import React, { useId } from 'react';
import type { LuffyGearPhase } from '@/shared/luffyBossConfig';

const SINGLE_BONE_PATH =
  'M 72 195 L 328 195 C 340 195 346 175 361 177 C 375 179 380 195 368 208 C 380 221 375 237 361 239 C 346 241 340 221 328 221 L 72 221 C 60 221 54 241 39 239 C 25 237 20 221 32 208 C 20 195 25 179 39 177 C 54 175 60 195 72 195 Z';

const SKULL_JAW_PATH =
  'M 124 172 C 118 201 124 231 145 244 C 142 290 160 326 200 326 C 240 326 258 290 255 244 C 276 231 282 201 276 172 Z';

const STRAW_DOME_PATH =
  'M 116 170 C 116 104 150 82 200 82 C 250 82 284 104 284 170 Z';

const STRAW_BRIM_PATH =
  'M 68 174 C 116 156 284 156 332 174 C 341 177 339 189 327 187 C 280 173 120 173 73 187 C 61 189 59 177 68 174 Z';

/**
 * Subtle wood-inlaid Straw Hat Pirates Jolly Roger ("Logo Băng Mũ Rơm") watermark
 * rendered at the center of the Walnut chessboard during Boss Luffy Raid battles.
 * Dual-tone maple-inlay + deep walnut-pyrography palette ensures balanced visibility
 * across both light (#EAD6B8) and dark (#8B5A2B) Walnut squares without distracting from chess pieces.
 */
export const StrawHatBoardWatermark: React.FC<{
  gear?: LuffyGearPhase;
  className?: string;
}> = ({ gear = 1, className = 'h-[46%] w-[46%]' }) => {
  const uid = useId().replace(/:/g, '');
  const jawClipId = `sh-jaw-${uid}`;
  const domeClipId = `sh-dome-${uid}`;

  const isGear5 = gear === 5;
  const isGear4 = gear === 4;

  const boneFill = isGear5 ? '#FAF5FF' : '#FFF4DC';
  const hatFill = isGear5 ? '#FDE68A' : '#F4B942';
  const ribbonFill = isGear5 ? '#C084FC' : isGear4 ? '#DC2626' : '#B91C1C';
  const burnStroke = '#281205';
  const ringAccent = isGear5 ? '#E9D5FF' : isGear4 ? '#FCA5A5' : '#FFE4B5';

  return (
    <svg
      viewBox="0 0 400 400"
      aria-hidden="true"
      data-testid="strawhat-board-watermark-svg"
      className={`select-none transition-all duration-500 ${className}`}
      style={{ opacity: isGear5 ? 0.40 : 0.33 }}
    >
      <defs>
        <clipPath id={jawClipId}>
          <path d={SKULL_JAW_PATH} />
        </clipPath>
        <clipPath id={domeClipId}>
          <path d={STRAW_DOME_PATH} />
        </clipPath>
      </defs>

      {/* Subtle wood-carved pirate compass medallion rings */}
      <circle
        cx="200"
        cy="204"
        r="178"
        fill="none"
        stroke={burnStroke}
        strokeOpacity="0.32"
        strokeWidth="2.4"
        strokeDasharray="8 7"
      />
      <circle
        cx="200"
        cy="204"
        r="168"
        fill={ringAccent}
        fillOpacity="0.06"
        stroke={burnStroke}
        strokeOpacity="0.36"
        strokeWidth="2.8"
      />

      {/* Crossed Bones behind Skull */}
      <g
        fill={boneFill}
        fillOpacity="0.38"
        stroke={burnStroke}
        strokeOpacity="0.62"
        strokeWidth="7"
        strokeLinejoin="round"
      >
        <path d={SINGLE_BONE_PATH} transform="rotate(39 200 208)" />
        <path d={SINGLE_BONE_PATH} transform="rotate(-39 200 208)" />
      </g>

      {/* Skull & Grinning Jaw */}
      <path
        d={SKULL_JAW_PATH}
        fill={boneFill}
        fillOpacity="0.44"
        stroke={burnStroke}
        strokeOpacity="0.66"
        strokeWidth="7.5"
        strokeLinejoin="round"
      />

      {/* Signature Wide Pirate Grin & Teeth clipped cleanly inside the lower jaw */}
      <g
        clipPath={`url(#${jawClipId})`}
        fill="none"
        stroke={burnStroke}
        strokeOpacity="0.62"
        strokeLinecap="round"
      >
        {/* Soft ivory highlight across the teeth band */}
        <path
          d="M 138 249 Q 200 266 262 249 L 258 300 Q 200 315 142 300 Z"
          fill="#FFFDF7"
          fillOpacity="0.22"
          stroke="none"
        />
        <path d="M 138 249 Q 200 266 262 249" strokeWidth="6.2" />
        <path d="M 138 274 Q 200 292 262 274" strokeWidth="5.4" />
        <path d="M 145 298 Q 200 314 255 298" strokeWidth="6.0" />
        {/* 3 radial teeth dividers forming 4 bold grinning teeth per row */}
        <path d="M 172 254 L 174 304" strokeWidth="4.8" />
        <path d="M 200 257 L 200 307" strokeWidth="4.8" />
        <path d="M 228 254 L 226 304" strokeWidth="4.8" />
      </g>

      {/* Large Expressive Round Eye Sockets & Nose Hollow */}
      <circle
        cx="165"
        cy="209"
        r="21.5"
        fill={burnStroke}
        fillOpacity="0.62"
        stroke={burnStroke}
        strokeOpacity="0.45"
        strokeWidth="2.5"
      />
      <circle
        cx="235"
        cy="209"
        r="21.5"
        fill={burnStroke}
        fillOpacity="0.62"
        stroke={burnStroke}
        strokeOpacity="0.45"
        strokeWidth="2.5"
      />
      <path
        d="M 200 226 C 194 226 191 235 195 240 C 198 243 202 243 205 240 C 209 235 206 226 200 226 Z"
        fill={burnStroke}
        fillOpacity="0.62"
      />

      {/* Straw Hat Dome Crown */}
      <path
        d={STRAW_DOME_PATH}
        fill={hatFill}
        fillOpacity="0.46"
        stroke={burnStroke}
        strokeOpacity="0.66"
        strokeWidth="7.5"
        strokeLinejoin="round"
      />

      {/* Woven Straw Texture + Signature Red Ribbon Band clipped to Dome */}
      <g clipPath={`url(#${domeClipId})`}>
        <g
          fill="none"
          stroke={burnStroke}
          strokeOpacity="0.26"
          strokeWidth="3.2"
          strokeLinecap="round"
        >
          <path d="M 152 92 Q 168 118 164 144" />
          <path d="M 200 84 L 200 146" />
          <path d="M 248 92 Q 232 118 236 144" />
          <path d="M 122 118 Q 200 126 278 118" />
        </g>

        <path
          d="M 108 141 Q 200 151 292 141 L 292 173 Q 200 183 108 173 Z"
          fill={ribbonFill}
          fillOpacity="0.54"
        />
        <path
          d="M 112 141 Q 200 151 288 141"
          fill="none"
          stroke={burnStroke}
          strokeOpacity="0.64"
          strokeWidth="6.2"
        />
      </g>

      {/* Dome outer contour re-stroked over ribbon clip for razor-sharp silhouette */}
      <path
        d={STRAW_DOME_PATH}
        fill="none"
        stroke={burnStroke}
        strokeOpacity="0.68"
        strokeWidth="7.5"
        strokeLinejoin="round"
      />

      {/* Wide Curved Straw Hat Brim */}
      <path
        d={STRAW_BRIM_PATH}
        fill={hatFill}
        fillOpacity="0.52"
        stroke={burnStroke}
        strokeOpacity="0.70"
        strokeWidth="7"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * Crisp mini Straw Hat Jolly Roger badge icon for the Raid Boss panel header.
 */
export const StrawHatMiniEmblem: React.FC<{
  accentHex?: string;
  className?: string;
}> = ({ accentHex = '#F59E0B', className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 400 400" aria-hidden="true" className={`select-none ${className}`}>
    <g
      fill="#F5F0E6"
      stroke="#1A110B"
      strokeWidth="14"
      strokeLinejoin="round"
    >
      <path d={SINGLE_BONE_PATH} transform="rotate(39 200 208)" />
      <path d={SINGLE_BONE_PATH} transform="rotate(-39 200 208)" />
      <path d={SKULL_JAW_PATH} />
    </g>
    <circle cx="165" cy="210" r="22" fill="#1A110B" />
    <circle cx="235" cy="210" r="22" fill="#1A110B" />
    <path d="M 148 274 Q 200 292 252 274" fill="none" stroke="#1A110B" strokeWidth="12" strokeLinecap="round" />
    <path
      d={STRAW_DOME_PATH}
      fill={accentHex}
      stroke="#1A110B"
      strokeWidth="14"
      strokeLinejoin="round"
    />
    <path
      d="M 118 144 Q 200 154 282 144 L 283 168 Q 200 176 117 168 Z"
      fill="#DC2626"
    />
    <path
      d={STRAW_BRIM_PATH}
      fill={accentHex}
      stroke="#1A110B"
      strokeWidth="14"
      strokeLinejoin="round"
    />
  </svg>
);
