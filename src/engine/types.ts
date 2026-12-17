export type PlayerColor = 'green' | 'red' | 'blue' | 'yellow';

export type SlotControlType = 'human' | 'ai' | 'none';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

export type NoMoveBehavior = 'pass' | 'reroll';

export interface PlayerSlotConfig {
  color: PlayerColor;
  control: SlotControlType;
  name: string;
}

export interface GameSettings {
  slots: Record<PlayerColor, PlayerSlotConfig>;
  firstColor: PlayerColor;
  aiDifficulty: AIDifficulty;
  magicDiceNumber: number; // 1..6 (default 6)
  captureEnabled: boolean; // default true
  blockadeEnabled: boolean; // default false
  noMoveBehavior: NoMoveBehavior; // default 'pass'
  soundEnabled: boolean; // default true
  adsEnabled: boolean; // default true
}

export interface TokenState {
  id: string; // e.g. "green-0"
  color: PlayerColor;
  slotIndex: 0 | 1 | 2 | 3;
  /**
   * -1 = inside corner home circle hole
   * 0..50 = on the 52-cell clockwise outer track (51 squares per player before turning)
   * 51..55 = inside the 5-cell colored home stretch
   * 56 = finished inside the central triangle
   */
  progress: number;
}

export type TurnPhase =
  | 'AWAITING_ROLL'
  | 'ROLLING'
  | 'SELECTING_TOKEN'
  | 'MOVING'
  | 'GAME_OVER';

export interface MatchState {
  id: string;
  startedAt: number;
  updatedAt: number;
  activeOrder: PlayerColor[];
  finishOrder: PlayerColor[]; // Ranked players in finish order
  currentTurnIndex: number;
  phase: TurnPhase;
  diceValue: number | null;
  tokens: Record<PlayerColor, TokenState[]>;
  capturesByColor: Record<PlayerColor, number>;
  fadingTokenIds: string[]; // Quiet fade-out of captured pieces before returning home
  statusMessage: string;
  legalTokenIds: string[];
}

export interface MatchStats {
  gamesPlayed: number;
  winsByColor: Record<PlayerColor, number>;
  totalCaptures: number;
  lastWinnerName: string | null;
}
