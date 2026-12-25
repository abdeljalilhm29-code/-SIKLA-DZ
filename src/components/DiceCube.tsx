import React, { useCallback, useEffect, useRef } from 'react';
import { COLOR_PALETTE } from '../engine/boardMap';
import { soundEngine } from '../engine/sound';
import { PlayerColor, TurnPhase } from '../engine/types';

interface DiceCubeProps {
  value: number | null;
  phase: TurnPhase;
  canRoll: boolean;
  playerColor: PlayerColor;
  tableRef: React.RefObject<HTMLDivElement | null>;
  boardRef: React.RefObject<HTMLDivElement | null>;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const ROLL_DURATION_MS = 1200;
const DICE_SIZE_PX = 44;

interface Point2D {
  x: number;
  y: number;
}

interface DragState {
  startClientX: number;
  startClientY: number;
  startPosX: number;
  startPosY: number;
  lastClientX: number;
  lastClientY: number;
  lastTime: number;
  vx: number;
  vy: number;
  moved: boolean;
}

function getTableBounds(tableEl: HTMLDivElement | null) {
  const rect = tableEl?.getBoundingClientRect();
  const width = rect?.width ?? 390;
  const height = rect?.height ?? 780;
  const half = DICE_SIZE_PX / 2;
  const pad = half + 10;
  const topWall = Math.max(pad, 66 + half);
  const bottomWall = Math.max(topWall, height - pad);
  return { width, height, pad, topWall, bottomWall };
}

function clampInsideTable(x: number, y: number, tableEl: HTMLDivElement | null): Point2D {
  const { width, pad, topWall, bottomWall } = getTableBounds(tableEl);
  return {
    x: Math.max(pad, Math.min(width - pad, x)),
    y: Math.max(topWall, Math.min(bottomWall, y)),
  };
}

function getInitialTablePoint(
  tableEl: HTMLDivElement | null,
  boardEl: HTMLDivElement | null
): Point2D {
  const { width, pad, topWall, bottomWall } = getTableBounds(tableEl);
  const tableRect = tableEl?.getBoundingClientRect();
  const boardRect = boardEl?.getBoundingClientRect();

  if (tableRect && boardRect) {
    const boardBottom = boardRect.bottom - tableRect.top;
    const lowerMid = boardBottom + (tableRect.height - boardBottom) * 0.45;
    return clampInsideTable(width * 0.5, lowerMid, tableEl);
  }

  return {
    x: Math.max(pad, width * 0.5),
    y: (topWall + bottomWall) * 0.5,
  };
}

/**
 * A genuinely flat, top-view die. Its motion uses only 2D rotation and
 * tabletop translation; there are no cube faces, perspective or 3D transforms.
 */
export const DiceCube: React.FC<DiceCubeProps> = ({
  value,
  phase,
  canRoll,
  playerColor,
  tableRef,
  boardRef,
  onRoll,
}) => {
  const palette = COLOR_PALETTE[playerColor];
  const halfPx = DICE_SIZE_PX / 2;

  const moverRef = useRef<HTMLDivElement | null>(null);
  const dieRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLSpanElement | null>(null);
  const posRef = useRef<Point2D | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);
  const isRolling = phase === 'ROLLING';

  const applyPosition = useCallback((point: Point2D) => {
    posRef.current = point;
    if (moverRef.current) {
      moverRef.current.style.transform =
        `translate(${(point.x - halfPx).toFixed(1)}px, ${(point.y - halfPx).toFixed(1)}px)`;
    }
  }, [halfPx]);

  const applyRestingPosition = useCallback((point: Point2D) => {
    applyPosition(point);
    if (dieRef.current) dieRef.current.style.transform = 'rotate(0deg) scale(1)';
    if (shadowRef.current) {
      shadowRef.current.style.transform = 'scale(1)';
      shadowRef.current.style.opacity = '0.42';
    }
  }, [applyPosition]);

  useEffect(() => {
    if (isRolling) return;
    if (!posRef.current) {
      applyRestingPosition(getInitialTablePoint(tableRef.current, boardRef.current));
    }
  }, [isRolling, tableRef, boardRef, applyRestingPosition]);

  useEffect(() => {
    if (!isRolling) return;

    const start = posRef.current ?? getInitialTablePoint(tableRef.current, boardRef.current);
    const { width, height } = getTableBounds(tableRef.current);
    const target = clampInsideTable(
      start.x + (Math.random() - 0.5) * width * 0.3,
      start.y + (Math.random() - 0.5) * Math.min(110, height * 0.16),
      tableRef.current
    );
    const startTime = performance.now();
    const totalSpin = (Math.random() > 0.5 ? 1 : -1) * (720 + Math.random() * 720);
    let firstBouncePlayed = false;
    let secondBouncePlayed = false;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / ROLL_DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 2.4);
      const wobble = (1 - t) * (1 - t);
      const x = start.x + (target.x - start.x) * eased +
        Math.sin(t * Math.PI * 5) * 15 * wobble;
      const y = start.y + (target.y - start.y) * eased +
        Math.cos(t * Math.PI * 4) * 9 * wobble;
      const bounceHeight =
        t < 0.48
          ? Math.sin((t / 0.48) * Math.PI) * 13
          : t < 0.78
            ? Math.sin(((t - 0.48) / 0.3) * Math.PI) * 6
            : Math.sin(((t - 0.78) / 0.22) * Math.PI) * 2;

      if (t >= 0.48 && !firstBouncePlayed) {
        firstBouncePlayed = true;
        soundEngine.playDiceBounce();
      }
      if (t >= 0.78 && !secondBouncePlayed) {
        secondBouncePlayed = true;
        soundEngine.playDiceBounce();
      }

      applyPosition({
        x: Math.max(halfPx + 10, Math.min(width - halfPx - 10, x)),
        y: Math.max(66 + halfPx, Math.min(height - halfPx - 10, y - bounceHeight)),
      });

      if (dieRef.current) {
        const angle = totalSpin * eased + Math.sin(t * Math.PI * 8) * 8 * wobble;
        const scale = 1 + bounceHeight / 120;
        dieRef.current.style.transform =
          `rotate(${angle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform =
          `scale(${(1 - bounceHeight / 42).toFixed(3)})`;
        shadowRef.current.style.opacity =
          (0.28 + bounceHeight / 90).toFixed(2);
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        applyRestingPosition(target);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isRolling, value, tableRef, boardRef, halfPx, applyPosition, applyRestingPosition]);

  const interactive = canRoll && !isRolling;

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional on older WebViews.
    }

    const current = posRef.current ?? getInitialTablePoint(tableRef.current, boardRef.current);
    dragStateRef.current = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPosX: current.x,
      startPosY: current.y,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!interactive || !drag) return;

    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;

    const now = performance.now();
    const dt = Math.max(0.008, (now - drag.lastTime) / 1000);
    const instantVx = (event.clientX - drag.lastClientX) / dt;
    const instantVy = (event.clientY - drag.lastClientY) / dt;
    drag.vx = drag.vx * 0.4 + instantVx * 0.6;
    drag.vy = drag.vy * 0.4 + instantVy * 0.6;
    drag.lastClientX = event.clientX;
    drag.lastClientY = event.clientY;
    drag.lastTime = now;

    if (drag.moved) {
      applyPosition(clampInsideTable(
        drag.startPosX + dx,
        drag.startPosY + dy,
        tableRef.current
      ));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore unsupported pointer capture.
    }
    if (!interactive || !drag) return;

    if (!drag.moved) {
      onRoll();
      return;
    }

    const flickSpeed = Math.hypot(drag.vx, drag.vy);
    if (performance.now() - drag.lastTime < 90 && flickSpeed > 420) {
      onRoll();
    }
  };

  const faceValue = value ?? 6;
  const activePips = PIP_POSITIONS[faceValue] ?? PIP_POSITIONS[6];

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden z-40"
      aria-hidden={!interactive}
    >
      <div
        ref={moverRef}
        style={{
          width: DICE_SIZE_PX,
          height: DICE_SIZE_PX,
          willChange: 'transform',
        }}
        className="absolute top-0 left-0"
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { dragStateRef.current = null; }}
          onKeyDown={(event) => {
            if (interactive && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              onRoll();
            }
          }}
          disabled={!interactive}
          aria-label="المس النرد لرميه أو اسحبه فوق الطاولة"
          className={`relative w-full h-full flex items-center justify-center rounded-xl focus:outline-none touch-none ${
            interactive
              ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
              : 'pointer-events-none'
          }`}
        >
          {interactive && (
            <span
              style={{ borderColor: palette.activeRing }}
              className="absolute -inset-2 rounded-xl border-2 opacity-75 animate-pulse pointer-events-none"
            />
          )}

          <span
            ref={shadowRef}
            className="absolute left-1/2 top-1/2 w-[38px] h-[11px] -translate-x-1/2 translate-y-[15px] rounded-full bg-[#241204]/50 blur-[4px] pointer-events-none"
          />

          {/* Flat ivory die: one visible face, black pips, no 3D geometry. */}
          <div
            ref={dieRef}
            style={{
              width: DICE_SIZE_PX,
              height: DICE_SIZE_PX,
              background: 'linear-gradient(145deg, #fffefa 0%, #f3f0e8 100%)',
              border: '1px solid rgba(92, 75, 52, 0.32)',
              borderRadius: 9,
              boxShadow:
                'inset 0 1px 1px rgba(255,255,255,0.95), inset 0 -1px 2px rgba(73,55,32,0.12), 0 2px 5px rgba(28,15,5,0.28)',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gridTemplateRows: 'repeat(3, 1fr)',
              padding: 6,
              willChange: 'transform',
            }}
          >
            {Array.from({ length: 9 }, (_, index) => {
              const active = activePips.includes(index);
              return (
                <span
                  key={index}
                  style={{
                    width: faceValue === 1 && active ? 9 : 7,
                    height: faceValue === 1 && active ? 9 : 7,
                    borderRadius: '50%',
                    background: active
                      ? 'radial-gradient(circle at 35% 30%, #3a3a3a 0%, #111 68%, #050505 100%)'
                      : 'transparent',
                    boxShadow: active
                      ? 'inset 0 1px 1px rgba(0,0,0,0.45), 0 0.5px 0 rgba(255,255,255,0.35)'
                      : 'none',
                    justifySelf: 'center',
                    alignSelf: 'center',
                  }}
                />
              );
            })}
          </div>
        </button>
      </div>
    </div>
  );
};
