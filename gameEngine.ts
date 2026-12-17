import {
  COLOR_LABELS_AR,
  SAFE_OUTER_INDICES,
  TRACK_COLOR_ORDER,
  getOuterIndex,
} from './boardMap';
import {
  GameSettings,
  MatchState,
  PlayerColor,
  TokenState,
} from './types';

export const FINISH_PROGRESS = 56;

/**
 * Unbiased cryptographic 1..6 roll using crypto.getRandomValues.
 */
export function rollSecureDie(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const maxValid = Math.floor(0x100000000 / 6) * 6;
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < maxValid) {
        return (buf[0] % 6) + 1;
      }
    }
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function buildActiveOrder(settings: GameSettings): PlayerColor[] {
  const startIdx = TRACK_COLOR_ORDER.indexOf(settings.firstColor);
  const safeStart = startIdx >= 0 ? startIdx : 0;
  const rotated = [
    ...TRACK_COLOR_ORDER.slice(safeStart),
    ...TRACK_COLOR_ORDER.slice(0, safeStart),
  ];
  return rotated.filter((c) => settings.slots[c].control !== 'none');
}

export function createInitialTokens(activeOrder: PlayerColor[]): Record<PlayerColor, TokenState[]> {
  const tokens: Record<PlayerColor, TokenState[]> = {
    green: [],
    red: [],
    blue: [],
    yellow: [],
  };

  for (const color of TRACK_COLOR_ORDER) {
    if (!activeOrder.includes(color)) continue;
    tokens[color] = ([0, 1, 2, 3] as const).map((slotIndex) => ({
      id: `${color}-${slotIndex}`,
      color,
      slotIndex,
      progress: -1,
    }));
  }

  return tokens;
}

export function createNewMatch(settings: GameSettings): MatchState {
  const activeOrder = buildActiveOrder(settings);
  const firstPlayer = activeOrder[0] ?? 'green';
  const firstPlayerName = settings.slots[firstPlayer].name.trim() || COLOR_LABELS_AR[firstPlayer];

  return {
    id: `sikla-${Date.now()}`,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    activeOrder,
    finishOrder: [],
    currentTurnIndex: 0,
    phase: 'AWAITING_ROLL',
    diceValue: null,
    tokens: createInitialTokens(activeOrder),
    capturesByColor: { green: 0, red: 0, blue: 0, yellow: 0 },
    fadingTokenIds: [],
    statusMessage: `دور ${firstPlayerName} الآن...`,
    legalTokenIds: [],
  };
}

export function getCurrentColor(match: MatchState): PlayerColor {
  return match.activeOrder[match.currentTurnIndex] ?? match.activeOrder[0];
}

export function getNextUnfinishedTurnIndex(
  match: MatchState,
  finishOrder: PlayerColor[]
): number {
  const total = match.activeOrder.length;
  for (let offset = 1; offset <= total; offset++) {
    const candidateIdx = (match.currentTurnIndex + offset) % total;
    const candidateColor = match.activeOrder[candidateIdx];
    if (!finishOrder.includes(candidateColor)) {
      return candidateIdx;
    }
  }
  return match.currentTurnIndex;
}

export function getPlayerProgressPercent(tokens: TokenState[]): number {
  if (tokens.length === 0) return 0;
  // Each token ranges from -1 (0) to 56 (57 steps total)
  const total = tokens.reduce((sum, t) => sum + (t.progress < 0 ? 0 : t.progress + 1), 0);
  const maxTotal = tokens.length * (FINISH_PROGRESS + 1);
  return Math.round((total / maxTotal) * 100);
}

/**
 * Returns a Set of outer track indices (0..51) currently blockaded by >= 2 tokens of a single opponent color.
 */
export function getOpponentBlockadedIndices(
  match: MatchState,
  movingColor: PlayerColor
): Set<number> {
  const blocked = new Set<number>();
  for (const oppColor of match.activeOrder) {
    if (oppColor === movingColor) continue;
    const counts = new Map<number, number>();
    for (const t of match.tokens[oppColor]) {
      if (t.progress >= 0 && t.progress <= 50) {
        const idx = getOuterIndex(oppColor, t.progress);
        if (idx !== null) {
          const nextCount = (counts.get(idx) ?? 0) + 1;
          counts.set(idx, nextCount);
          if (nextCount >= 2) {
            blocked.add(idx);
          }
        }
      }
    }
  }
  return blocked;
}

export function isTokenMoveLegal(
  match: MatchState,
  token: TokenState,
  diceValue: number,
  settings: GameSettings
): boolean {
  if (token.progress >= FINISH_PROGRESS) return false;

  const blockades = settings.blockadeEnabled
    ? getOpponentBlockadedIndices(match, token.color)
    : null;

  if (token.progress === -1) {
    if (diceValue !== settings.magicDiceNumber) return false;
    if (blockades) {
      const startIdx = getOuterIndex(token.color, 0);
      if (startIdx !== null && blockades.has(startIdx)) return false;
    }
    return true;
  }

  const nextProgress = token.progress + diceValue;
  if (nextProgress > FINISH_PROGRESS) return false;

  if (blockades && token.progress <= 50) {
    const maxOuterStep = Math.min(50, nextProgress);
    for (let step = token.progress + 1; step <= maxOuterStep; step++) {
      const idx = getOuterIndex(token.color, step);
      if (idx !== null && blockades.has(idx)) {
        return false;
      }
    }
  }

  return true;
}

export function getLegalTokenIds(
  match: MatchState,
  color: PlayerColor,
  diceValue: number,
  settings: GameSettings
): string[] {
  if (match.finishOrder.includes(color)) return [];
  const playerTokens = match.tokens[color] ?? [];
  return playerTokens
    .filter((t) => isTokenMoveLegal(match, t, diceValue, settings))
    .map((t) => t.id);
}

export function hasAnyLegalMoveForAnyRoll(
  match: MatchState,
  color: PlayerColor,
  settings: GameSettings
): boolean {
  for (let d = 1; d <= 6; d++) {
    if (getLegalTokenIds(match, color, d, settings).length > 0) return true;
  }
  return false;
}

export function getStepProgressSequence(currentProgress: number, diceValue: number): number[] {
  if (currentProgress === -1) {
    return [0];
  }
  const steps: number[] = [];
  for (let s = 1; s <= diceValue; s++) {
    steps.push(currentProgress + s);
  }
  return steps;
}

export interface MoveResolution {
  nextTokens: Record<PlayerColor, TokenState[]>;
  capturedTokens: TokenState[];
  nextFinishOrder: PlayerColor[];
  playerCompletedAll: boolean;
  matchFinished: boolean;
  grantExtraTurn: boolean;
}

export function resolveTokenLanding(
  match: MatchState,
  tokenId: string,
  diceValue: number,
  settings: GameSettings,
  explicitColor?: PlayerColor
): MoveResolution {
  const movingColor = explicitColor ?? getCurrentColor(match);
  const nextTokens: Record<PlayerColor, TokenState[]> = {
    green: match.tokens.green.map((t) => ({ ...t })),
    red: match.tokens.red.map((t) => ({ ...t })),
    blue: match.tokens.blue.map((t) => ({ ...t })),
    yellow: match.tokens.yellow.map((t) => ({ ...t })),
  };

  const targetToken = nextTokens[movingColor].find((t) => t.id === tokenId);
  if (!targetToken) {
    return {
      nextTokens,
      capturedTokens: [],
      nextFinishOrder: [...match.finishOrder],
      playerCompletedAll: false,
      matchFinished: false,
      grantExtraTurn: false,
    };
  }

  const targetProgress =
    targetToken.progress === -1 ? 0 : targetToken.progress + diceValue;
  targetToken.progress = targetProgress;

  const capturedTokens: TokenState[] = [];

  if (
    settings.captureEnabled &&
    targetProgress >= 0 &&
    targetProgress <= 50
  ) {
    const landingOuterIdx = getOuterIndex(movingColor, targetProgress);
    if (landingOuterIdx !== null && !SAFE_OUTER_INDICES.has(landingOuterIdx)) {
      for (const oppColor of match.activeOrder) {
        if (oppColor === movingColor) continue;
        for (const oppToken of nextTokens[oppColor]) {
          if (oppToken.progress >= 0 && oppToken.progress <= 50) {
            const oppOuterIdx = getOuterIndex(oppColor, oppToken.progress);
            if (oppOuterIdx === landingOuterIdx) {
              capturedTokens.push({ ...oppToken });
              oppToken.progress = -1;
            }
          }
        }
      }
    }
  }

  const nextFinishOrder = [...match.finishOrder];
  const playerCompletedAll =
    !nextFinishOrder.includes(movingColor) &&
    nextTokens[movingColor].every((t) => t.progress === FINISH_PROGRESS);

  if (playerCompletedAll) {
    nextFinishOrder.push(movingColor);
  }

  let matchFinished = false;
  if (nextFinishOrder.length >= match.activeOrder.length - 1) {
    for (const c of match.activeOrder) {
      if (!nextFinishOrder.includes(c)) {
        nextFinishOrder.push(c);
      }
    }
    matchFinished = true;
  }

  const rolledMagic = diceValue === settings.magicDiceNumber;
  const grantExtraTurn =
    !matchFinished &&
    !playerCompletedAll &&
    (rolledMagic || capturedTokens.length > 0);

  return {
    nextTokens,
    capturedTokens,
    nextFinishOrder,
    playerCompletedAll,
    matchFinished,
    grantExtraTurn,
  };
}

export function chooseAIMove(
  match: MatchState,
  aiColor: PlayerColor,
  diceValue: number,
  legalIds: string[],
  settings: GameSettings
): string {
  if (legalIds.length <= 1 || settings.aiDifficulty === 'easy') {
    return legalIds[Math.floor(Math.random() * legalIds.length)];
  }

  const aiTokens = match.tokens[aiColor];
  let bestId = legalIds[0];
  let bestScore = -Infinity;

  for (const id of legalIds) {
    const token = aiTokens.find((t) => t.id === id);
    if (!token) continue;

    const nextProgress = token.progress === -1 ? 0 : token.progress + diceValue;
    let score = 0;

    const sim = resolveTokenLanding(match, id, diceValue, settings, aiColor);

    if (sim.playerCompletedAll) score += 10000;
    if (nextProgress === FINISH_PROGRESS) score += 460;
    if (sim.capturedTokens.length > 0) {
      const victimProgress = sim.capturedTokens.reduce((acc, c) => acc + c.progress, 0);
      score += 390 + (settings.aiDifficulty === 'hard' ? victimProgress * 3 : 0);
    }

    if (token.progress === -1) score += 240;
    if (token.progress <= 50 && nextProgress >= 51) score += 290;

    if (nextProgress >= 0 && nextProgress <= 50) {
      const outerIdx = getOuterIndex(aiColor, nextProgress);
      if (outerIdx !== null && SAFE_OUTER_INDICES.has(outerIdx)) {
        score += 140;
      }

      if (settings.aiDifficulty === 'hard' && outerIdx !== null && !SAFE_OUTER_INDICES.has(outerIdx)) {
        for (const oppColor of match.activeOrder) {
          if (oppColor === aiColor || match.finishOrder.includes(oppColor)) continue;
          for (const opp of match.tokens[oppColor]) {
            if (opp.progress >= 0 && opp.progress <= 50) {
              const oppIdx = getOuterIndex(oppColor, opp.progress);
              if (oppIdx !== null) {
                const dist = (outerIdx - oppIdx + 52) % 52;
                if (dist >= 1 && dist <= 6) {
                  score -= 130 - dist * 10;
                }
              }
            }
          }
        }
      }
    }

    score += nextProgress * (settings.aiDifficulty === 'hard' ? 1.5 : 0.9);
    if (settings.aiDifficulty === 'medium') score += Math.random() * 18;

    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  return bestId;
}

export function getFinalStandings(match: MatchState, settings: GameSettings) {
  const orderedColors = [...match.finishOrder];
  for (const c of match.activeOrder) {
    if (!orderedColors.includes(c)) {
      orderedColors.push(c);
    }
  }

  return orderedColors.map((color, idx) => {
    const tokens = match.tokens[color];
    const finishedCount = tokens.filter((t) => t.progress === FINISH_PROGRESS).length;
    const percent = getPlayerProgressPercent(tokens);
    const captures = match.capturesByColor[color] ?? 0;
    return {
      rank: idx + 1,
      color,
      name: settings.slots[color].name.trim() || COLOR_LABELS_AR[color],
      control: settings.slots[color].control,
      finishedCount,
      percent,
      captures,
    };
  });
}
