import { GameSettings, MatchState, MatchStats, PlayerColor } from './types';

const SETTINGS_KEY = 'sikla_settings_v3';
const ACTIVE_MATCH_KEY = 'sikla_active_match_v3';
const STATS_KEY = 'sikla_stats_v3';

export function getDefaultSettings(): GameSettings {
  return {
    slots: {
      green: { color: 'green', control: 'human', name: 'اللاعب 1' },
      red: { color: 'red', control: 'ai', name: 'كمبيوتر' },
      blue: { color: 'blue', control: 'ai', name: 'كمبيوتر' },
      yellow: { color: 'yellow', control: 'ai', name: 'كمبيوتر' },
    },
    firstColor: 'green',
    aiDifficulty: 'medium',
    magicDiceNumber: 6,
    captureEnabled: true,
    blockadeEnabled: false,
    noMoveBehavior: 'pass',
    soundEnabled: true,
    adsEnabled: true,
  };
}

export function loadSettings(): GameSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...defaults,
      ...parsed,
      slots: {
        green: { ...defaults.slots.green, ...(parsed.slots?.green ?? {}) },
        red: { ...defaults.slots.red, ...(parsed.slots?.red ?? {}) },
        blue: { ...defaults.slots.blue, ...(parsed.slots?.blue ?? {}) },
        yellow: { ...defaults.slots.yellow, ...(parsed.slots?.yellow ?? {}) },
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveMatch(): MatchState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MatchState;
    if (!parsed || !parsed.activeOrder || parsed.activeOrder.length < 2) return null;
    if (parsed.phase === 'ROLLING' || parsed.phase === 'MOVING') {
      parsed.phase = parsed.legalTokenIds.length > 0 ? 'SELECTING_TOKEN' : 'AWAITING_ROLL';
    }
    parsed.fadingTokenIds = [];
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveMatch(match: MatchState | null): void {
  try {
    if (!match) {
      localStorage.removeItem(ACTIVE_MATCH_KEY);
      return;
    }
    localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(match));
  } catch {
    // Ignore storage errors
  }
}

export function loadStats(): MatchStats {
  const defaults: MatchStats = {
    gamesPlayed: 0,
    winsByColor: { green: 0, red: 0, blue: 0, yellow: 0 },
    totalCaptures: 0,
    lastWinnerName: null,
  };
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<MatchStats>;
    return {
      ...defaults,
      ...parsed,
      winsByColor: { ...defaults.winsByColor, ...(parsed.winsByColor ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export function recordMatchWin(
  winnerColor: PlayerColor,
  winnerName: string,
  totalMatchCaptures: number
): MatchStats {
  const stats = loadStats();
  stats.gamesPlayed += 1;
  stats.winsByColor[winnerColor] = (stats.winsByColor[winnerColor] ?? 0) + 1;
  stats.totalCaptures += totalMatchCaptures;
  stats.lastWinnerName = winnerName;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
  return stats;
}
