import React, { useMemo } from 'react';
import {
  COLOR_LABELS_AR,
  COLOR_PALETTE,
  HOME_SLOT_COORDS,
  HOME_STRETCH_COORDS,
  HOME_YARD_BOUNDS,
  OUTER_TRACK,
  TRACK_COLOR_ORDER,
  getCellKey,
  getTokenGridCoord,
  gridToPercent,
} from '../engine/boardMap';
import {
  FINISH_PROGRESS,
  getCurrentColor,
  getPlayerProgressPercent,
} from '../engine/gameEngine';
import { GameSettings, MatchState, PlayerColor, TokenState } from '../engine/types';

interface LudoBoardProps {
  match: MatchState;
  settings: GameSettings;
  onSelectToken: (tokenId: string) => void;
}

const STACK_OFFSETS: Record<number, Array<{ dx: number; dy: number; scale: number }>> = {
  1: [{ dx: 0, dy: 0, scale: 1 }],
  2: [
    { dx: -1.35, dy: 0, scale: 0.78 },
    { dx: 1.35, dy: 0, scale: 0.78 },
  ],
  3: [
    { dx: -1.25, dy: -1.0, scale: 0.72 },
    { dx: 1.25, dy: -1.0, scale: 0.72 },
    { dx: 0, dy: 1.25, scale: 0.72 },
  ],
  4: [
    { dx: -1.25, dy: -1.25, scale: 0.66 },
    { dx: 1.25, dy: -1.25, scale: 0.66 },
    { dx: -1.25, dy: 1.25, scale: 0.66 },
    { dx: 1.25, dy: 1.25, scale: 0.66 },
  ],
};

function renderStartArrow(color: PlayerColor, cx: number, cy: number) {
  let rotation = 0;
  if (color === 'green') rotation = 0;       // →
  else if (color === 'red') rotation = 90;   // ↓
  else if (color === 'blue') rotation = 180; // ←
  else if (color === 'yellow') rotation = -90; // ↑

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`}>
      <line
        x1="-24"
        y1="0"
        x2="18"
        y2="0"
        stroke="#2B1608"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <polyline
        points="6,-13 21,0 6,13"
        fill="none"
        stroke="#2B1608"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function renderAvatarGlyph(isAI: boolean, cx: number, cy: number, color: PlayerColor) {
  const glyphColor = color === 'yellow' ? '#2A2000' : '#111111';
  if (!isAI) {
    // Clean human silhouette matching screenshot
    return (
      <g transform={`translate(${cx}, ${cy})`} fill={glyphColor}>
        <circle cx="0" cy="-12" r="14" />
        <path d="M -25 25 C -25 7 -13 2 0 2 C 13 2 25 7 25 25 Z" />
      </g>
    );
  }
  // Clean robot/Android silhouette matching screenshot
  return (
    <g transform={`translate(${cx}, ${cy})`} fill={glyphColor}>
      {/* Antennae */}
      <line x1="-10" y1="-22" x2="-16" y2="-31" stroke={glyphColor} strokeWidth="3.5" strokeLinecap="round" />
      <line x1="10" y1="-22" x2="16" y2="-31" stroke={glyphColor} strokeWidth="3.5" strokeLinecap="round" />
      {/* Head */}
      <path d="M -18 -9 A 18 16 0 0 1 18 -9 Z" />
      {/* Eyes */}
      <circle cx="-7" cy="-15" r="2.2" fill="#FFFFFF" />
      <circle cx="7" cy="-15" r="2.2" fill="#FFFFFF" />
      {/* Body */}
      <rect x="-18" y="-5" width="36" height="24" rx="4" />
      {/* Arms */}
      <rect x="-27" y="-4" width="6" height="18" rx="3" />
      <rect x="21" y="-4" width="6" height="18" rx="3" />
      {/* Legs */}
      <rect x="-12" y="18" width="7" height="11" rx="3.5" />
      <rect x="5" y="18" width="7" height="11" rx="3.5" />
    </g>
  );
}

export const LudoBoard: React.FC<LudoBoardProps> = ({
  match,
  settings,
  onSelectToken,
}) => {
  const currentColor = getCurrentColor(match);
  const legalSet = useMemo(() => new Set(match.legalTokenIds), [match.legalTokenIds]);
  const fadingSet = useMemo(() => new Set(match.fadingTokenIds), [match.fadingTokenIds]);

  const positionedTokens = useMemo(() => {
    const all: TokenState[] = [];
    for (const color of TRACK_COLOR_ORDER) {
      all.push(...match.tokens[color]);
    }

    const groups = new Map<string, TokenState[]>();
    for (const token of all) {
      const coord = getTokenGridCoord(token.color, token.slotIndex, token.progress);
      const key = getCellKey(coord);
      const list = groups.get(key) ?? [];
      list.push(token);
      groups.set(key, list);
    }

    const result: Array<{
      token: TokenState;
      leftPct: number;
      topPct: number;
      scale: number;
      isLegal: boolean;
      isFading: boolean;
    }> = [];

    for (const group of groups.values()) {
      const count = Math.min(group.length, 4);
      const layout = STACK_OFFSETS[count] ?? STACK_OFFSETS[4];

      const sorted = [...group].sort((a, b) => {
        const aLegal = legalSet.has(a.id) ? 1 : 0;
        const bLegal = legalSet.has(b.id) ? 1 : 0;
        return aLegal - bLegal;
      });

      sorted.forEach((token, idx) => {
        const coord = getTokenGridCoord(token.color, token.slotIndex, token.progress);
        const pct = gridToPercent(coord);
        const slot = layout[idx % layout.length];
        result.push({
          token,
          leftPct: pct.left + slot.dx,
          topPct: pct.top + slot.dy,
          scale: token.progress === FINISH_PROGRESS ? 0.66 : slot.scale,
          isLegal: legalSet.has(token.id),
          isFading: fadingSet.has(token.id),
        });
      });
    }

    return result;
  }, [match.tokens, legalSet, fadingSet]);

  const lineStroke = '#4A2E16';

  return (
    <div
      dir="ltr"
      className="relative w-full aspect-square select-none border-y-[2.5px] border-x-[2px] border-[#4A2E16] shadow-[0_6px_20px_rgba(60,30,8,0.22)]"
    >
      <svg
        viewBox="0 0 1500 1500"
        className="w-full h-full block"
        aria-label="لوحة سيكلا"
      >
        <defs>
          {/* Painted-wood diagonal scratch texture matching the screenshot's circles, stretches & center */}
          <pattern id="paintedWoodScratch" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
            <line x1="8" y1="0" x2="8" y2="90" stroke="rgba(255, 224, 175, 0.22)" strokeWidth="3.5" />
            <line x1="22" y1="12" x2="22" y2="75" stroke="rgba(255, 224, 175, 0.16)" strokeWidth="2.2" />
            <line x1="42" y1="0" x2="42" y2="90" stroke="rgba(120, 72, 24, 0.16)" strokeWidth="2.5" />
            <line x1="65" y1="6" x2="65" y2="82" stroke="rgba(255, 224, 175, 0.20)" strokeWidth="4" />
            <line x1="82" y1="0" x2="82" y2="90" stroke="rgba(90, 50, 15, 0.14)" strokeWidth="2" />
          </pattern>
        </defs>

        {/* 4 Corner 6x6 Boxes (Transparent over wood planks, crisp border, circle + 4 diamond holes + name + avatar) */}
        {TRACK_COLOR_ORDER.map((color) => {
          const bounds = HOME_YARD_BOUNDS[color];
          const palette = COLOR_PALETTE[color];
          const slotConfig = settings.slots[color];
          const isJoined = match.activeOrder.includes(color) && slotConfig.control !== 'none';
          const isActiveTurn = currentColor === color && match.phase !== 'GAME_OVER';
          const percent = isJoined ? getPlayerProgressPercent(match.tokens[color]) : 0;
          const displayName = slotConfig.name.trim() || COLOR_LABELS_AR[color];
          const isAI = slotConfig.control === 'ai';

          return (
            <g key={`yard-${color}`} opacity={isJoined ? 1 : 0.45}>
              {/* 6x6 outer box */}
              <rect
                x={bounds.startCol * 100}
                y={bounds.startRow * 100}
                width="600"
                height="600"
                fill="rgba(255, 242, 218, 0.05)"
                stroke={lineStroke}
                strokeWidth="4"
              />

              {/* Player Name + Progress % */}
              {isJoined && (
                <text
                  x={bounds.circleCx}
                  y={bounds.labelY}
                  textAnchor="middle"
                  fontSize="43"
                  fontWeight="700"
                  fill={palette.text}
                  stroke={color === 'yellow' ? 'rgba(65, 45, 5, 0.45)' : 'none'}
                  strokeWidth={color === 'yellow' ? '1.5' : '0'}
                  style={{ fontFamily: 'Cairo, sans-serif' }}
                >
                  {`${displayName} (${percent}%)`}
                </text>
              )}

              {/* Large Colored Corner Circle */}
              <circle
                cx={bounds.circleCx}
                cy={bounds.circleCy}
                r="204"
                fill={palette.primary}
                stroke={isActiveTurn ? palette.activeRing : lineStroke}
                strokeWidth={isActiveTurn ? '12' : '5'}
              />
              {/* Subtle wood scratch paint overlay on circle */}
              <circle
                cx={bounds.circleCx}
                cy={bounds.circleCy}
                r="199"
                fill="url(#paintedWoodScratch)"
                pointerEvents="none"
              />

              {/* 4 Diamond/Compass Wood Cutout Holes */}
              {HOME_SLOT_COORDS[color].map((slot, idx) => {
                const hx = slot.col * 100 + 50;
                const hy = slot.row * 100 + 50;
                return (
                  <g key={`hole-${color}-${idx}`}>
                    <circle
                      cx={hx}
                      cy={hy}
                      r="52"
                      fill="#D6AE75"
                      stroke={lineStroke}
                      strokeWidth="4"
                    />
                    <circle
                      cx={hx}
                      cy={hy}
                      r="48"
                      fill="rgba(255, 240, 210, 0.22)"
                    />
                  </g>
                );
              })}

              {/* Avatar / Bot Circular Badge at Inner Corner */}
              {isJoined && (
                <g>
                  <circle
                    cx={bounds.avatarX}
                    cy={bounds.avatarY}
                    r="54"
                    fill="#FFFFFF"
                    stroke="rgba(74, 46, 22, 0.55)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx={bounds.avatarX}
                    cy={bounds.avatarY}
                    r="47"
                    fill={palette.primary}
                  />
                  {renderAvatarGlyph(isAI, bounds.avatarX, bounds.avatarY, color)}
                </g>
              )}
            </g>
          );
        })}

        {/* 52 Outer Track Cells (Wood Plank Transparent + Start Tint & Arrow) */}
        {OUTER_TRACK.map((cell) => {
          const x = cell.col * 100;
          const y = cell.row * 100;
          const startColor = cell.startOf ? COLOR_PALETTE[cell.startOf] : null;

          return (
            <g key={`outer-${cell.index}`}>
              <rect
                x={x}
                y={y}
                width="100"
                height="100"
                fill={startColor ? startColor.tint : 'rgba(255, 244, 222, 0.04)'}
                stroke={lineStroke}
                strokeWidth="3.5"
              />
              {startColor && (
                <>
                  <rect
                    x={x}
                    y={y}
                    width="100"
                    height="100"
                    fill="url(#paintedWoodScratch)"
                    opacity="0.55"
                  />
                  {renderStartArrow(cell.startOf!, x + 50, y + 50)}
                </>
              )}
            </g>
          );
        })}

        {/* 4 Inner Colored Home Stretches (5 cells each) */}
        {TRACK_COLOR_ORDER.map((color) =>
          HOME_STRETCH_COORDS[color].map((coord, idx) => (
            <g key={`stretch-${color}-${idx}`}>
              <rect
                x={coord.col * 100}
                y={coord.row * 100}
                width="100"
                height="100"
                fill={COLOR_PALETTE[color].primary}
                opacity="0.86"
                stroke={lineStroke}
                strokeWidth="3.5"
              />
              <rect
                x={coord.col * 100}
                y={coord.row * 100}
                width="100"
                height="100"
                fill="url(#paintedWoodScratch)"
                opacity="0.7"
              />
            </g>
          ))
        )}

        {/* 3x3 Center Finish with 4 Colored Triangles (Left=Green, Top=Red, Right=Blue, Bottom=Yellow) */}
        <g>
          {/* Left -> Green */}
          <polygon
            points="600,600 750,750 600,900"
            fill={COLOR_PALETTE.green.primary}
            opacity="0.88"
            stroke={lineStroke}
            strokeWidth="4"
          />
          <polygon
            points="600,600 750,750 600,900"
            fill="url(#paintedWoodScratch)"
            opacity="0.7"
          />

          {/* Top -> Red */}
          <polygon
            points="600,600 900,600 750,750"
            fill={COLOR_PALETTE.red.primary}
            opacity="0.88"
            stroke={lineStroke}
            strokeWidth="4"
          />
          <polygon
            points="600,600 900,600 750,750"
            fill="url(#paintedWoodScratch)"
            opacity="0.7"
          />

          {/* Right -> Blue */}
          <polygon
            points="900,600 900,900 750,750"
            fill={COLOR_PALETTE.blue.primary}
            opacity="0.88"
            stroke={lineStroke}
            strokeWidth="4"
          />
          <polygon
            points="900,600 900,900 750,750"
            fill="url(#paintedWoodScratch)"
            opacity="0.7"
          />

          {/* Bottom -> Yellow */}
          <polygon
            points="600,900 750,750 900,900"
            fill={COLOR_PALETTE.yellow.primary}
            opacity="0.90"
            stroke={lineStroke}
            strokeWidth="4"
          />
          <polygon
            points="600,900 750,750 900,900"
            fill="url(#paintedWoodScratch)"
            opacity="0.7"
          />
        </g>
      </svg>

      {/* Glossy Double-Ring Disc Tokens (Matching Screenshot) */}
      <div className="absolute inset-0 pointer-events-none">
        {positionedTokens.map(({ token, leftPct, topPct, scale, isLegal, isFading }) => {
          const palette = COLOR_PALETTE[token.color];
          return (
            <button
              key={token.id}
              type="button"
              disabled={!isLegal}
              onClick={() => isLegal && onSelectToken(token.id)}
              aria-label={`قطعة ${COLOR_LABELS_AR[token.color]} ${token.slotIndex + 1}`}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: '5.7%',
                height: '5.7%',
                opacity: isFading ? 0 : 1,
                transform: `translate(-50%, -50%) scale(${isFading ? scale * 0.7 : scale})`,
                transition:
                  'left 180ms linear, top 180ms linear, opacity 260ms ease, transform 200ms ease',
                zIndex: isLegal ? 35 : token.progress === FINISH_PROGRESS ? 12 : 22,
              }}
              className={`absolute rounded-full flex items-center justify-center focus:outline-none ${
                isLegal ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
              }`}
            >
              <span
                style={{
                  backgroundColor: palette.primary,
                  borderColor: '#FFFFFF',
                  boxShadow:
                    '0 3px 6px rgba(0, 0, 0, 0.55), inset 0 2px 4px rgba(255, 255, 255, 0.35)',
                }}
                className={`relative w-full h-full rounded-full border-[2.5px] flex items-center justify-center ${
                  isLegal ? 'token-playable-ring' : ''
                }`}
              >
                <span
                  style={{
                    borderColor:
                      token.color === 'yellow'
                        ? 'rgba(105, 85, 0, 0.7)'
                        : 'rgba(255, 255, 255, 0.85)',
                    background: `radial-gradient(circle at 35% 30%, ${palette.light} 0%, ${palette.primary} 75%, ${palette.dark} 100%)`,
                  }}
                  className="w-[70%] h-[70%] rounded-full border-[1.8px]"
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
