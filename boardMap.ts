import { PlayerColor } from './types';

export interface GridCoord {
  row: number; // 0..14
  col: number; // 0..14
}

export interface OuterCellMeta {
  index: number; // 0..51
  row: number;
  col: number;
  startOf?: PlayerColor;
  isStarSafe?: boolean;
}

export const GRID_SIZE = 15;

/**
 * Exact clockwise order matching the screenshot:
 * Top-Left (Green) -> Top-Right (Red) -> Bottom-Right (Blue) -> Bottom-Left (Yellow)
 */
export const TRACK_COLOR_ORDER: PlayerColor[] = ['green', 'red', 'blue', 'yellow'];

export const COLOR_LABELS_AR: Record<PlayerColor, string> = {
  green: 'الأخضر',
  red: 'الأحمر',
  blue: 'الأزرق',
  yellow: 'الأصفر',
};

/**
 * Exact screenshot wood-board colors.
 */
export const COLOR_PALETTE: Record<
  PlayerColor,
  {
    primary: string;
    dark: string;
    light: string;
    rim: string;
    text: string;
    activeRing: string;
    tint: string;
  }
> = {
  green: {
    primary: '#26731E',
    dark: '#174B11',
    light: '#3E9B33',
    rim: '#FFFFFF',
    text: '#1B5E20',
    activeRing: '#33FF00',
    tint: 'rgba(38, 115, 30, 0.28)',
  },
  red: {
    primary: '#C41E1E',
    dark: '#7F1212',
    light: '#E03E3E',
    rim: '#FFFFFF',
    text: '#7F1D1D',
    activeRing: '#FF4D4D',
    tint: 'rgba(196, 30, 30, 0.28)',
  },
  blue: {
    primary: '#144A9E',
    dark: '#0C316B',
    light: '#296AD1',
    rim: '#FFFFFF',
    text: '#0000EE',
    activeRing: '#38BDF8',
    tint: 'rgba(20, 74, 158, 0.28)',
  },
  yellow: {
    primary: '#EDE000',
    dark: '#A69800',
    light: '#FFF347',
    rim: '#FFFFFF',
    text: '#F2DC00',
    activeRing: '#FFF700',
    tint: 'rgba(237, 224, 0, 0.30)',
  },
};

/**
 * Exact 52-cell CLOCKWISE outer track coordinates [row, col] matching the arrows in Screenshot:
 * Green starts at [6,1] moving right -> Red starts at [1,8] moving down ->
 * Blue starts at [8,13] moving left -> Yellow starts at [13,6] moving up.
 */
const RAW_OUTER_COORDS: ReadonlyArray<readonly [number, number]> = [
  // Left arm top row (moving right)
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm left column (moving up) + top middle turn [0,7]
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7],
  // Top arm right column (moving down)
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm top row (moving right) + right middle turn [7,14]
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14],
  // Right arm bottom row (moving left)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm right column (moving down) + bottom middle turn [14,7]
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7],
  // Bottom arm left column (moving up)
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm bottom row (moving left) + left middle turn [7,0]
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0],
];

export const START_OUTER_INDEX: Record<PlayerColor, number> = {
  green: 1,  // [6, 1] ->
  red: 14,   // [1, 8] v
  blue: 27,  // [8, 13] <-
  yellow: 40, // [13, 6] ^
};

export const STAR_SAFE_INDICES = new Set<number>([9, 22, 35, 48]);

export const SAFE_OUTER_INDICES = new Set<number>([1, 9, 14, 22, 27, 35, 40, 48]);

export const OUTER_TRACK: OuterCellMeta[] = RAW_OUTER_COORDS.map(([row, col], index) => {
  let startOf: PlayerColor | undefined;
  if (index === 1) startOf = 'green';
  else if (index === 14) startOf = 'red';
  else if (index === 27) startOf = 'blue';
  else if (index === 40) startOf = 'yellow';

  return {
    index,
    row,
    col,
    startOf,
    isStarSafe: STAR_SAFE_INDICES.has(index),
  };
});

/**
 * 5-cell colored home stretches (progress 51..55).
 */
export const HOME_STRETCH_COORDS: Record<PlayerColor, GridCoord[]> = {
  green: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  red: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  blue: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  yellow: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

/**
 * 6x6 corner yards matching the screenshot:
 * Green = Top-Left, Red = Top-Right, Blue = Bottom-Right, Yellow = Bottom-Left.
 */
export const HOME_YARD_BOUNDS: Record<
  PlayerColor,
  {
    startRow: number;
    startCol: number;
    circleCx: number; // in 1500x1500 viewBox
    circleCy: number; // in 1500x1500 viewBox
    labelY: number;
    avatarX: number;
    avatarY: number;
  }
> = {
  green: {
    startRow: 0,
    startCol: 0,
    circleCx: 300,
    circleCy: 335,
    labelY: 64,
    avatarX: 525,
    avatarY: 525,
  },
  red: {
    startRow: 0,
    startCol: 9,
    circleCx: 1200,
    circleCy: 335,
    labelY: 64,
    avatarX: 975,
    avatarY: 525,
  },
  yellow: {
    startRow: 9,
    startCol: 0,
    circleCx: 300,
    circleCy: 1165,
    labelY: 1456,
    avatarX: 525,
    avatarY: 975,
  },
  blue: {
    startRow: 9,
    startCol: 9,
    circleCx: 1200,
    circleCy: 1165,
    labelY: 1456,
    avatarX: 975,
    avatarY: 975,
  },
};

function makeDiamondSlots(cxPx: number, cyPx: number): GridCoord[] {
  const offset = 122; // 1.22 cells from circle center in 1500x1500 coordinates
  return [
    { row: (cyPx - offset - 50) / 100, col: (cxPx - 50) / 100 }, // Top (12 o'clock)
    { row: (cyPx - 50) / 100, col: (cxPx + offset - 50) / 100 }, // Right (3 o'clock)
    { row: (cyPx + offset - 50) / 100, col: (cxPx - 50) / 100 }, // Bottom (6 o'clock)
    { row: (cyPx - 50) / 100, col: (cxPx - offset - 50) / 100 }, // Left (9 o'clock)
  ];
}

/**
 * 4 compass-diamond circular token holes inside each corner colored circle.
 */
export const HOME_SLOT_COORDS: Record<PlayerColor, GridCoord[]> = {
  green: makeDiamondSlots(HOME_YARD_BOUNDS.green.circleCx, HOME_YARD_BOUNDS.green.circleCy),
  red: makeDiamondSlots(HOME_YARD_BOUNDS.red.circleCx, HOME_YARD_BOUNDS.red.circleCy),
  blue: makeDiamondSlots(HOME_YARD_BOUNDS.blue.circleCx, HOME_YARD_BOUNDS.blue.circleCy),
  yellow: makeDiamondSlots(HOME_YARD_BOUNDS.yellow.circleCx, HOME_YARD_BOUNDS.yellow.circleCy),
};

/**
 * Final resting slots inside each player's central triangle (progress 56).
 * Left = Green, Top = Red, Right = Blue, Bottom = Yellow.
 */
export const FINISH_TRIANGLE_SLOTS: Record<PlayerColor, GridCoord[]> = {
  green: [
    { row: 6.48, col: 6.18 },
    { row: 7.52, col: 6.18 },
    { row: 7.0, col: 6.52 },
    { row: 7.0, col: 5.95 },
  ],
  red: [
    { row: 6.18, col: 6.48 },
    { row: 6.18, col: 7.52 },
    { row: 6.52, col: 7.0 },
    { row: 5.95, col: 7.0 },
  ],
  blue: [
    { row: 6.48, col: 7.82 },
    { row: 7.52, col: 7.82 },
    { row: 7.0, col: 7.48 },
    { row: 7.0, col: 8.05 },
  ],
  yellow: [
    { row: 7.82, col: 6.48 },
    { row: 7.82, col: 7.52 },
    { row: 7.48, col: 7.0 },
    { row: 8.05, col: 7.0 },
  ],
};

export function getOuterIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_OUTER_INDEX[color] + progress) % 52;
}

export function getTokenGridCoord(
  color: PlayerColor,
  slotIndex: 0 | 1 | 2 | 3,
  progress: number
): GridCoord {
  if (progress < 0) {
    return HOME_SLOT_COORDS[color][slotIndex];
  }
  if (progress <= 50) {
    const outerIdx = (START_OUTER_INDEX[color] + progress) % 52;
    const cell = OUTER_TRACK[outerIdx];
    return { row: cell.row, col: cell.col };
  }
  if (progress <= 55) {
    return HOME_STRETCH_COORDS[color][progress - 51];
  }
  return FINISH_TRIANGLE_SLOTS[color][slotIndex];
}

export function getCellKey(coord: GridCoord): string {
  return `${Math.round(coord.row * 100)}:${Math.round(coord.col * 100)}`;
}

export function gridToPercent(coord: GridCoord): { left: number; top: number } {
  return {
    left: ((coord.col + 0.5) / GRID_SIZE) * 100,
    top: ((coord.row + 0.5) / GRID_SIZE) * 100,
  };
}
