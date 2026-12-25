import React, { useEffect, useRef } from 'react';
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

const PIPS: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8],
  4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SIZE = 48;
const DURATION = 1200;
type Point = { x: number; y: number };

function bounds(table: HTMLDivElement | null) {
  const rect = table?.getBoundingClientRect();
  const width = rect?.width ?? 390;
  const height = rect?.height ?? 780;
  const pad = SIZE / 2 + 10;
  const top = Math.max(pad, 66 + SIZE / 2);
  return { width, height, pad, top, bottom: Math.max(top, height - pad) };
}

function clamp(point: Point, table: HTMLDivElement | null): Point {
  const b = bounds(table);
  return {
    x: Math.max(b.pad, Math.min(b.width - b.pad, point.x)),
    y: Math.max(b.top, Math.min(b.bottom, point.y)),
  };
}

function initialPoint(table: HTMLDivElement | null, board: HTMLDivElement | null): Point {
  const b = bounds(table);
  const t = table?.getBoundingClientRect();
  const boardRect = board?.getBoundingClientRect();
  if (t && boardRect) {
    const boardBottom = boardRect.bottom - t.top;
    return clamp({ x: b.width / 2, y: boardBottom + (t.height - boardBottom) * 0.45 }, table);
  }
  return { x: b.width / 2, y: (b.top + b.bottom) / 2 };
}

export const ROLL_DURATION_MS = DURATION;

export const DiceCube: React.FC<DiceCubeProps> = ({
  value, phase, canRoll, playerColor, tableRef, boardRef, onRoll,
}) => {
  const dieRef = useRef<HTMLButtonElement | null>(null);
  const shadowRef = useRef<HTMLSpanElement | null>(null);
  const positionRef = useRef<Point | null>(null);
  const dragRef = useRef<{
    x: number; y: number; originX: number; originY: number;
    lastX: number; lastY: number; lastTime: number;
    vx: number; vy: number; moved: boolean;
  } | null>(null);
  const flingRef = useRef<Point | null>(null);
  const frameRef = useRef<number | null>(null);
  const isRolling = phase === 'ROLLING';
  const interactive = canRoll && !isRolling;
  const palette = COLOR_PALETTE[playerColor];

  const place = (point: Point) => {
    positionRef.current = point;
    if (dieRef.current) {
      dieRef.current.style.transform =
        `translate3d(${(point.x - SIZE / 2).toFixed(1)}px,${(point.y - SIZE / 2).toFixed(1)}px,0)`;
    }
    if (shadowRef.current) {
      shadowRef.current.style.transform =
        `translate3d(${(point.x - SIZE / 2 + 4).toFixed(1)}px,${(point.y - SIZE / 2 + 7).toFixed(1)}px,0)`;
    }
  };

  useEffect(() => {
    if (isRolling) return;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    const sync = () => {
      const current = positionRef.current ?? initialPoint(tableRef.current, boardRef.current);
      place(clamp(current, tableRef.current));
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [isRolling, value, playerColor, tableRef, boardRef]);

  useEffect(() => {
    if (!isRolling) return;
    const table = tableRef.current;
    const start = positionRef.current ?? initialPoint(table, boardRef.current);
    const b = bounds(table);
    let destination = clamp({
      x: b.pad + Math.random() * Math.max(1, b.width - b.pad * 2),
      y: b.top + Math.random() * Math.max(1, b.bottom - b.top),
    }, table);
    if (!flingRef.current) {
      for (let i = 0; i < 8; i++) {
        const candidate = clamp({
          x: b.pad + Math.random() * Math.max(1, b.width - b.pad * 2),
          y: b.top + Math.random() * Math.max(1, b.bottom - b.top),
        }, table);
        if (Math.hypot(candidate.x - start.x, candidate.y - start.y) > Math.min(b.width, b.height) * 0.24) {
          destination = candidate;
          break;
        }
      }
    }

    const fling = flingRef.current;
    flingRef.current = null;
    if (fling) {
      destination = clamp({
        x: start.x + fling.x * 0.28,
        y: start.y + fling.y * 0.28,
      }, table);
    }

    const started = performance.now();
    let lastClack = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / DURATION);
      const ease = 1 - Math.pow(1 - t, 2.25);
      const wobble = Math.sin(t * Math.PI * 11) * (1 - t) * 5.5;
      const x = start.x + (destination.x - start.x) * ease;
      const y = start.y + (destination.y - start.y) * ease;
      const bounce = t < 0.48
        ? Math.sin((t / 0.48) * Math.PI) * 13
        : t < 0.78
          ? Math.sin(((t - 0.48) / 0.30) * Math.PI) * 5
          : Math.sin(((t - 0.78) / 0.22) * Math.PI) * 1.6;

      if (dieRef.current) {
        dieRef.current.style.transform =
          `translate3d(${(x - SIZE / 2).toFixed(1)}px,${(y - SIZE / 2 - bounce).toFixed(1)}px,0) rotate(${(wobble * 1.8).toFixed(1)}deg)`;
      }
      if (shadowRef.current) {
        const scale = 1 + bounce / 42;
        shadowRef.current.style.transform =
          `translate3d(${(x - SIZE / 2 + 4).toFixed(1)}px,${(y - SIZE / 2 + 7).toFixed(1)}px,0) scale(${scale.toFixed(2)})`;
        shadowRef.current.style.opacity = String(0.38 - bounce / 75);
      }

      if ((t > 0.47 && lastClack === 0) || (t > 0.78 && lastClack === 1)) {
        lastClack += 1;
        soundEngine.playDiceBounce();
      }
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        place(destination);
        if (dieRef.current) dieRef.current.style.transform =
          `translate3d(${(destination.x - SIZE / 2).toFixed(1)}px,${(destination.y - SIZE / 2).toFixed(1)}px,0)`;
        if (shadowRef.current) shadowRef.current.style.opacity = '0.38';
        frameRef.current = null;
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [isRolling, value, tableRef, boardRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const current = positionRef.current ?? initialPoint(tableRef.current, boardRef.current);
    dragRef.current = {
      x: e.clientX, y: e.clientY, originX: current.x, originY: current.y,
      lastX: e.clientX, lastY: e.clientY, lastTime: performance.now(),
      vx: 0, vy: 0, moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!interactive || !drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
    const now = performance.now();
    const dt = Math.max(0.008, (now - drag.lastTime) / 1000);
    drag.vx = drag.vx * 0.4 + ((e.clientX - drag.lastX) / dt) * 0.6;
    drag.vy = drag.vy * 0.4 + ((e.clientY - drag.lastY) / dt) * 0.6;
    drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastTime = now;
    if (drag.moved) place(clamp({ x: drag.originX + dx, y: drag.originY + dy }, tableRef.current));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    if (!interactive || !drag) return;
    if (!drag.moved) {
      flingRef.current = null;
      onRoll();
      return;
    }
    const speed = Math.hypot(drag.vx, drag.vy);
    if (performance.now() - drag.lastTime < 90 && speed > 420) {
      const capped = Math.min(1800, Math.max(650, speed));
      flingRef.current = { x: drag.vx / speed * capped, y: drag.vy / speed * capped };
      onRoll();
    }
  };

  const pipColor = playerColor === 'yellow' ? '#493600' : '#173021';
  const faceValue = value ?? 6;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-40" aria-hidden={!interactive}>
      <span
        ref={shadowRef}
        aria-hidden="true"
        className="absolute top-0 left-0 rounded-[13px] pointer-events-none"
        style={{
          width: SIZE - 2, height: SIZE - 2,
          background: 'rgba(45,25,10,0.34)',
          filter: 'blur(5px)', opacity: 0.38,
          willChange: 'transform',
        }}
      />
      <button
        ref={dieRef}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        onKeyDown={(e) => {
          if (interactive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault(); flingRef.current = null; onRoll();
          }
        }}
        disabled={!interactive}
        aria-label="المس النرد لرميه أو اسحبه فوق الطاولة"
        className={`absolute top-0 left-0 pointer-events-auto flex items-center justify-center rounded-[11px] focus:outline-none touch-none ${interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
        style={{
          width: SIZE, height: SIZE, padding: 5,
          background: 'linear-gradient(145deg,#fffef8 0%,#f3ead8 58%,#d8c8ad 100%)',
          border: '1px solid rgba(91,62,34,0.55)',
          boxShadow: 'inset 0 2px 3px rgba(255,255,255,.95), inset 0 -2px 4px rgba(85,55,25,.18), 0 3px 5px rgba(45,25,10,.28)',
          willChange: 'transform',
          transition: isRolling ? 'none' : 'box-shadow 120ms ease',
        }}
      >
        <span className="grid grid-cols-3 grid-rows-3 w-full h-full" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => (
            <span key={index} className="flex items-center justify-center">
              {PIPS[faceValue].includes(index) && (
                <span style={{
                  width: 7, height: 7, borderRadius: '50%',
                  background: `radial-gradient(circle at 32% 28%, ${palette.light} 0%, ${palette.primary} 35%, ${pipColor} 100%)`,
                  boxShadow: 'inset 0 1px 1px rgba(255,255,255,.45), 0 1px 1px rgba(0,0,0,.18)',
                }} />
              )}
            </span>
          ))}
        </span>
        {interactive && (
          <span
            style={{ borderColor: palette.activeRing }}
            className="absolute -inset-2 rounded-[15px] border-2 opacity-70 animate-pulse pointer-events-none"
          />
        )}
      </button>
    </div>
  );
};
