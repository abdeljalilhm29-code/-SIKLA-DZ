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

const FACE_TARGET_ROT: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

const FACE_NORMALS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 1],   // Face 1 (Front)
  [1, 0, 0],   // Face 2 (Right)
  [0, -1, 0],  // Face 3 (Top)
  [0, 1, 0],   // Face 4 (Bottom)
  [-1, 0, 0],  // Face 5 (Left)
  [0, 0, -1],  // Face 6 (Back)
];

// Top-down tabletop view so only the winning face points upward at rest
const TILT_X_DEG = 0;
const TILT_Y_DEG = 0;

// Upper-left-front studio light direction (normalized)
const LIGHT_DIR = { x: -0.45, y: -0.75, z: 0.48 };

export const ROLL_DURATION_MS = 1200;

const DICE_SIZE_PX = 42;

interface Point2D {
  x: number;
  y: number;
}

function rotatePointDeg(
  vx: number,
  vy: number,
  vz: number,
  rxDeg: number,
  ryDeg: number,
  rzDeg: number
): [number, number, number] {
  const deg = Math.PI / 180;
  let x = vx;
  let y = vy;
  let z = vz;

  // CSS order: Rx * Ry * Rz * v -> apply Rz, then Ry, then Rx
  if (rzDeg !== 0) {
    const cz = Math.cos(rzDeg * deg);
    const sz = Math.sin(rzDeg * deg);
    const nx = x * cz - y * sz;
    const ny = x * sz + y * cz;
    x = nx;
    y = ny;
  }
  if (ryDeg !== 0) {
    const cy = Math.cos(ryDeg * deg);
    const sy = Math.sin(ryDeg * deg);
    const nx = x * cy + z * sy;
    const nz = -x * sy + z * cy;
    x = nx;
    z = nz;
  }
  if (rxDeg !== 0) {
    const cx = Math.cos(rxDeg * deg);
    const sx = Math.sin(rxDeg * deg);
    const ny = y * cx - z * sx;
    const nz = y * sx + z * cx;
    y = ny;
    z = nz;
  }
  return [x, y, z];
}

function getTableBounds(tableEl: HTMLDivElement | null) {
  const tRect = tableEl?.getBoundingClientRect();
  const width = tRect?.width ?? 390;
  const height = tRect?.height ?? 780;
  const half = DICE_SIZE_PX / 2;
  const pad = half + 10;
  const topWall = Math.max(pad, 66 + half);
  const bottomWall = Math.max(topWall, height - pad);
  return { width, height, pad, topWall, bottomWall };
}

function clampInsideTable(
  x: number,
  y: number,
  tableEl: HTMLDivElement | null
): Point2D {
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
  const tRect = tableEl?.getBoundingClientRect();
  const bRect = boardEl?.getBoundingClientRect();
  if (tRect && bRect) {
    const relBottom = bRect.bottom - tRect.top;
    const lowerMid = relBottom + (tRect.height - relBottom) * 0.45;
    return clampInsideTable(width * 0.5, lowerMid, tableEl);
  }
  return {
    x: Math.max(pad, width * 0.5),
    y: (topWall + bottomWall) * 0.5,
  };
}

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
  const cubeStageRef = useRef<HTMLDivElement | null>(null);
  const cubeRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLSpanElement | null>(null);
  const faceRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadeRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const posRef = useRef<Point2D | null>(null);
  const rotRef = useRef<{ x: number; y: number }>(
    FACE_TARGET_ROT[value ?? 6] ?? FACE_TARGET_ROT[6]
  );
  const flingDirRef = useRef<Point2D | null>(null);
  const dragStateRef = useRef<{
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
  } | null>(null);
  const rafRef = useRef<number | null>(null);

  const isRolling = phase === 'ROLLING';

  const applyFaceLighting = useCallback((rx: number, ry: number, rz: number) => {
    for (let i = 0; i < 6; i++) {
      const [lx, ly, lz] = FACE_NORMALS[i];
      const [cx, cy, cz] = rotatePointDeg(lx, ly, lz, rx, ry, rz);
      const [wx, wy, wz] = rotatePointDeg(cx, cy, cz, TILT_X_DEG, TILT_Y_DEG, 0);

      const dot = wx * LIGHT_DIR.x + wy * LIGHT_DIR.y + wz * LIGHT_DIR.z;
      const shadeOpacity = Math.max(0, Math.min(0.28, (0.55 - dot) * 0.22));
      const highlightOpacity = Math.max(0, Math.min(0.18, (dot - 0.1) * 0.2));

      const shadeEl = shadeRefs.current[i];
      if (shadeEl) {
        shadeEl.style.background =
          highlightOpacity > 0.01
            ? `linear-gradient(135deg, rgba(255,255,252,${highlightOpacity.toFixed(3)}) 0%, rgba(255,252,240,0) 65%)`
            : `linear-gradient(135deg, rgba(70,42,14,${(shadeOpacity * 0.65).toFixed(3)}) 0%, rgba(45,25,6,${shadeOpacity.toFixed(3)}) 100%)`;
      }
    }
  }, []);

  const applyRestingPosition = useCallback(
    (point: Point2D, faceVal: number) => {
      posRef.current = point;
      const target = FACE_TARGET_ROT[faceVal] ?? FACE_TARGET_ROT[6];
      rotRef.current = target;

      if (moverRef.current) {
        moverRef.current.style.transform = `translate3d(${(point.x - halfPx).toFixed(1)}px, ${(point.y - halfPx).toFixed(1)}px, 0px)`;
      }
      if (cubeStageRef.current) {
        cubeStageRef.current.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
      }
      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${target.x}deg) rotateY(${target.y}deg) rotateZ(0deg)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = 'translate3d(4px, 7px, 0px) scale(1.02)';
        shadowRef.current.style.opacity = '0.46';
      }
      applyFaceLighting(target.x, target.y, 0);
    },
    [applyFaceLighting, halfPx]
  );

  // Preserve exact resting position across turns and rolls; only initialize once or clamp inside table on resize
  useEffect(() => {
    if (isRolling) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const sync = () => {
      const current = posRef.current;
      if (!current) {
        const initPt = getInitialTablePoint(tableRef.current, boardRef.current);
        applyRestingPosition(initPt, value ?? 6);
      } else {
        const clamped = clampInsideTable(current.x, current.y, tableRef.current);
        applyRestingPosition(clamped, value ?? 6);
      }
    };

    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [isRolling, value, playerColor, tableRef, boardRef, applyRestingPosition]);

  // Full-table free-roaming 3D dice physics (~1.2s, starts from last resting spot, settles anywhere on table)
  useEffect(() => {
    if (!isRolling) return;

    const tableEl = tableRef.current;
    const { width, height, pad, topWall, bottomWall } = getTableBounds(tableEl);
    const startPt = posRef.current ?? getInitialTablePoint(tableEl, boardRef.current);

    const targetFace = value ?? 6;
    const targetBase = FACE_TARGET_ROT[targetFace] ?? FACE_TARGET_ROT[6];
    const startRot = rotRef.current;

    const curModX = ((startRot.x % 360) + 360) % 360;
    const curModY = ((startRot.y % 360) + 360) % 360;
    const tgtModX = ((targetBase.x % 360) + 360) % 360;
    const tgtModY = ((targetBase.y % 360) + 360) % 360;

    const endRotX = startRot.x + 720 + (tgtModX - curModX);
    const endRotY = startRot.y + 1080 + (tgtModY - curModY);

    let vx: number;
    let vy: number;

    if (flingDirRef.current) {
      vx = flingDirRef.current.x;
      vy = flingDirRef.current.y;
      flingDirRef.current = null;
    } else {
      // Pick a genuinely random point anywhere across the entire tall wooden table (top, middle, side, bottom)
      // at least 42% of table height away so the throw visibly travels across the surface
      const spanX = Math.max(1, width - pad * 2);
      const spanY = Math.max(1, bottomWall - topWall);
      const minTravel = Math.min(width, height) * 0.48;

      let destX = pad + Math.random() * spanX;
      let destY = topWall + Math.random() * spanY;
      for (let attempt = 0; attempt < 10; attempt++) {
        const cx = pad + Math.random() * spanX;
        const cy = topWall + Math.random() * spanY;
        if (Math.hypot(cx - startPt.x, cy - startPt.y) >= minTravel) {
          destX = cx;
          destY = cy;
          break;
        }
      }

      const dx = destX - startPt.x;
      const dy = destY - startPt.y;
      const dist = Math.hypot(dx, dy) || minTravel;
      // Friction integral: k = 2.75 over 1.2s -> total travel ~= v0 / 2.85; add slight extra bounce energy occasionally
      const bounceBoost = Math.random() < 0.35 ? 1.28 : 1.04;
      const speed = dist * 2.85 * bounceBoost;
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.24;
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      const rest = clampInsideTable(startPt.x + vx * 0.32, startPt.y + vy * 0.32, tableEl);
      applyRestingPosition(rest, targetFace);
      return;
    }

    let simX = startPt.x;
    let simY = startPt.y;
    let lastNow = performance.now();
    const startTime = lastNow;
    let bounce1 = false;
    let bounce2 = false;
    let wallBounceCooldown = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.035, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / ROLL_DURATION_MS);

      // Pure damped physics coasting across the whole table with zero return-to-bottom pull
      const damping = Math.exp(-2.75 * dt);
      vx *= damping;
      vy *= damping;
      simX += vx * dt;
      simY += vy * dt;

      if (simX < pad) {
        simX = pad + (pad - simX) * 0.5;
        vx = Math.abs(vx) * 0.84;
        if (now - wallBounceCooldown > 130) {
          wallBounceCooldown = now;
          soundEngine.playDiceBounce();
        }
      } else if (simX > width - pad) {
        simX = width - pad - (simX - (width - pad)) * 0.5;
        vx = -Math.abs(vx) * 0.84;
        if (now - wallBounceCooldown > 130) {
          wallBounceCooldown = now;
          soundEngine.playDiceBounce();
        }
      }

      if (simY < topWall) {
        simY = topWall + (topWall - simY) * 0.5;
        vy = Math.abs(vy) * 0.84;
        if (now - wallBounceCooldown > 130) {
          wallBounceCooldown = now;
          soundEngine.playDiceBounce();
        }
      } else if (simY > bottomWall) {
        simY = bottomWall - (simY - bottomWall) * 0.5;
        vy = -Math.abs(vy) * 0.84;
        if (now - wallBounceCooldown > 130) {
          wallBounceCooldown = now;
          soundEngine.playDiceBounce();
        }
      }

      simX = Math.max(pad, Math.min(width - pad, simX));
      simY = Math.max(topWall, Math.min(bottomWall, simY));
      posRef.current = { x: simX, y: simY };

      // High visible air arc over the board before 2 natural surface bounces and slow settle
      let heightArc = 0;
      if (t < 0.48) {
        heightArc = Math.sin((t / 0.48) * Math.PI) * 48;
      } else if (t < 0.78) {
        if (!bounce1) {
          bounce1 = true;
          soundEngine.playDiceBounce();
        }
        heightArc = Math.sin(((t - 0.48) / 0.3) * Math.PI) * 20;
      } else {
        if (!bounce2) {
          bounce2 = true;
          soundEngine.playDiceBounce();
        }
        heightArc = Math.sin(((t - 0.78) / 0.22) * Math.PI) * 6;
      }

      const rotEase = 1 - Math.pow(1 - t, 3.1);
      const rx = startRot.x + (endRotX - startRot.x) * rotEase;
      const ry = startRot.y + (endRotY - startRot.y) * rotEase;
      const rz = 360 * (1 - rotEase);

      const scale = 1 + (heightArc / 48) * 0.3;

      if (moverRef.current) {
        moverRef.current.style.transform = `translate3d(${(simX - halfPx).toFixed(1)}px, ${(simY - halfPx).toFixed(1)}px, 0px)`;
      }
      if (cubeStageRef.current) {
        cubeStageRef.current.style.transform = `translate3d(0px, ${(-heightArc).toFixed(1)}px, 0px) scale(${scale.toFixed(3)})`;
      }
      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;
      }
      if (shadowRef.current) {
        const shScale = Math.max(0.58, 1.02 - heightArc / 58);
        shadowRef.current.style.transform = `translate3d(${(4 + heightArc * 0.38).toFixed(1)}px, ${(7 + heightArc * 0.5).toFixed(1)}px, 0px) scale(${shScale.toFixed(2)})`;
        shadowRef.current.style.opacity = `${Math.max(0.18, 0.46 - heightArc / 95).toFixed(2)}`;
      }
      applyFaceLighting(rx, ry, rz);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        posRef.current = { x: simX, y: simY };
        rotRef.current = targetBase;
        applyFaceLighting(targetBase.x, targetBase.y, 0);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isRolling, value, tableRef, boardRef, halfPx, applyRestingPosition, applyFaceLighting]);

  const interactive = canRoll && !isRolling;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    const cur = posRef.current ?? getInitialTablePoint(tableRef.current, boardRef.current);
    dragStateRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: cur.x,
      startPosY: cur.y,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!interactive || !drag) return;

    const dxTotal = e.clientX - drag.startClientX;
    const dyTotal = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxTotal, dyTotal) > 8) {
      drag.moved = true;
    }

    const now = performance.now();
    const dt = Math.max(0.008, (now - drag.lastTime) / 1000);
    const instVx = (e.clientX - drag.lastClientX) / dt;
    const instVy = (e.clientY - drag.lastClientY) / dt;
    drag.vx = drag.vx * 0.4 + instVx * 0.6;
    drag.vy = drag.vy * 0.4 + instVy * 0.6;
    drag.lastClientX = e.clientX;
    drag.lastClientY = e.clientY;
    drag.lastTime = now;

    if (drag.moved) {
      const nextPt = clampInsideTable(
        drag.startPosX + dxTotal,
        drag.startPosY + dyTotal,
        tableRef.current
      );
      posRef.current = nextPt;
      if (moverRef.current) {
        moverRef.current.style.transform = `translate3d(${(nextPt.x - halfPx).toFixed(1)}px, ${(nextPt.y - halfPx).toFixed(1)}px, 0px)`;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (!interactive || !drag) return;

    if (!drag.moved) {
      // Simple tap -> roll immediately from current resting position
      flingDirRef.current = null;
      onRoll();
      return;
    }

    // Check if the player released with a quick flick or simply dragged and placed the dice
    const isFreshFlick = performance.now() - drag.lastTime < 90;
    const flickSpeed = Math.hypot(drag.vx, drag.vy);

    if (isFreshFlick && flickSpeed > 420) {
      const clampedSpeed = Math.min(2200, Math.max(700, flickSpeed * 1.2));
      flingDirRef.current = {
        x: (drag.vx / flickSpeed) * clampedSpeed,
        y: (drag.vy / flickSpeed) * clampedSpeed,
      };
      onRoll();
    }
    // Otherwise keep the dice saved right where the user dragged it, ready for the next touch-roll!
  };

  const faces: Array<{ face: number; transform: string }> = [
    { face: 1, transform: `rotateX(0deg) rotateY(0deg) translateZ(${halfPx}px)` },
    { face: 2, transform: `rotateY(90deg) translateZ(${halfPx}px)` },
    { face: 3, transform: `rotateX(90deg) translateZ(${halfPx}px)` },
    { face: 4, transform: `rotateX(-90deg) translateZ(${halfPx}px)` },
    { face: 5, transform: `rotateY(-90deg) translateZ(${halfPx}px)` },
    { face: 6, transform: `rotateY(180deg) translateZ(${halfPx}px)` },
  ];

  // Solid player-colored core planes seal rounded-corner bevels during 3D rotation
  const coreSize = DICE_SIZE_PX - 6;

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden z-40"
      aria-hidden={!interactive}
    >
      <div
        ref={moverRef}
        style={{
          width: `${DICE_SIZE_PX}px`,
          height: `${DICE_SIZE_PX}px`,
          willChange: 'transform',
        }}
        className="absolute top-0 left-0"
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragStateRef.current = null;
          }}
          onKeyDown={(e) => {
            if (interactive && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              flingDirRef.current = null;
              onRoll();
            }
          }}
          disabled={!interactive}
          aria-label="المس النرد لرميه أو اسحبه فوق الطاولة"
          className={`relative w-full h-full flex items-center justify-center rounded-2xl focus:outline-none touch-none ${
            interactive
              ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
              : 'pointer-events-none'
          }`}
        >
          {/* Subtle invitation ring when human's turn to roll */}
          {interactive && (
            <span
              style={{ borderColor: palette.activeRing }}
              className="absolute -inset-2 rounded-xl border-2 opacity-75 animate-pulse pointer-events-none"
            />
          )}

          {/* Soft realistic table shadow under the die */}
          <span
            ref={shadowRef}
            className="absolute bottom-0 w-[38px] h-3 rounded-full bg-[#241204]/55 blur-[4px] pointer-events-none"
          />

          {/* 3D Cube Stage */}
          <div
            ref={cubeStageRef}
            style={{
              perspective: '380px',
              width: `${DICE_SIZE_PX}px`,
              height: `${DICE_SIZE_PX}px`,
              willChange: 'transform',
            }}
            className="relative flex items-center justify-center"
          >
            {/* Subtle 3D physical thickness rim under the die when resting flat on the table */}
            {!isRolling && (
              <span
                style={{
                  backgroundColor: palette.dark,
                  transform: 'translate3d(0px, 3px, 0px)',
                }}
                className="absolute inset-0 rounded-[9px] pointer-events-none shadow-md"
              />
            )}

            {/* Tabletop Camera Wrapper (top-down at rest so only the rolled face shows upward) */}
            <div
              style={{
                width: `${DICE_SIZE_PX}px`,
                height: `${DICE_SIZE_PX}px`,
                transformStyle: 'preserve-3d',
                transform: `rotateX(${TILT_X_DEG}deg) rotateY(${TILT_Y_DEG}deg)`,
              }}
            >
              {/* Rotating 3D Cube */}
              <div
                ref={cubeRef}
                style={{
                  width: `${DICE_SIZE_PX}px`,
                  height: `${DICE_SIZE_PX}px`,
                  transformStyle: 'preserve-3d',
                  willChange: 'transform',
                }}
              >
                {/* Internal Solid Player-Colored Core (prevents hollow gaps at rounded corners) */}
                <div
                  style={{
                    width: `${coreSize}px`,
                    height: `${coreSize}px`,
                    left: '3px',
                    top: '3px',
                    transform: 'rotateX(0deg)',
                    background: palette.primary,
                  }}
                  className="absolute rounded-[10px] pointer-events-none"
                />
                <div
                  style={{
                    width: `${coreSize}px`,
                    height: `${coreSize}px`,
                    left: '3px',
                    top: '3px',
                    transform: 'rotateY(90deg)',
                    background: palette.dark,
                  }}
                  className="absolute rounded-[10px] pointer-events-none"
                />
                <div
                  style={{
                    width: `${coreSize}px`,
                    height: `${coreSize}px`,
                    left: '3px',
                    top: '3px',
                    transform: 'rotateX(90deg)',
                    background: palette.light,
                  }}
                  className="absolute rounded-[10px] pointer-events-none"
                />

                {/* 6 Full Player-Colored Faces with Engraved Black Pips */}
                {faces.map(({ face, transform }, faceIdx) => {
                  const pips = PIP_POSITIONS[face];
                  return (
                    <div
                      key={face}
                      ref={(el) => {
                        faceRefs.current[faceIdx] = el;
                      }}
                      style={{
                        transform,
                        backfaceVisibility: 'hidden',
                        background: `radial-gradient(circle at 32% 28%, ${palette.light} 0%, ${palette.primary} 62%, ${palette.dark} 100%)`,
                        borderColor: palette.dark,
                        boxShadow:
                          'inset 0 1.5px 3px rgba(255, 255, 255, 0.38), inset 0 -1.5px 3px rgba(0, 0, 0, 0.35)',
                      }}
                      className="absolute inset-0 rounded-[9px] border-[1.5px] p-[6px] overflow-hidden"
                    >
                      {/* Directional light & shadow gradient overlay updated per frame */}
                      <span
                        ref={(el) => {
                          shadeRefs.current[faceIdx] = el;
                        }}
                        className="absolute inset-0 pointer-events-none rounded-[8px]"
                      />

                      {/* Soft satin specular sheen */}
                      <span
                        style={{
                          background:
                            'radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0) 60%)',
                        }}
                        className="absolute inset-0 pointer-events-none"
                      />

                      {/* Engraved / Concave Black Pips */}
                      <div className="relative z-10 w-full h-full grid grid-cols-3 grid-rows-3 place-items-center">
                        {Array.from({ length: 9 }).map((_, idx) => {
                          const active = pips.includes(idx);
                          const isCenterOne = face === 1 && active;
                          return (
                            <span
                              key={idx}
                              style={{
                                background: active
                                  ? 'radial-gradient(circle at 64% 68%, #222222 0%, #090909 55%, #000000 100%)'
                                  : 'transparent',
                                boxShadow: active
                                  ? 'inset 0 1.5px 2px rgba(0, 0, 0, 0.98), 0 0.8px 0 rgba(255, 255, 255, 0.35)'
                                  : 'none',
                              }}
                              className={`rounded-full ${
                                isCenterOne ? 'w-[9.5px] h-[9.5px]' : 'w-[7px] h-[7px]'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
