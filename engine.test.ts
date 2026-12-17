import assert from 'node:assert/strict';
import {
  HOME_STRETCH_COORDS,
  OUTER_TRACK,
  SAFE_OUTER_INDICES,
  START_OUTER_INDEX,
  STAR_SAFE_INDICES,
  TRACK_COLOR_ORDER,
  getOuterIndex,
} from './src/engine/boardMap';
import {
  FINISH_PROGRESS,
  chooseAIMove,
  createNewMatch,
  getFinalStandings,
  getLegalTokenIds,
  getNextUnfinishedTurnIndex,
  getStepProgressSequence,
  resolveTokenLanding,
  rollSecureDie,
} from './src/engine/gameEngine';
import {
  getDefaultSettings,
  loadActiveMatch,
  loadSettings,
  loadStats,
  recordMatchWin,
  saveActiveMatch,
  saveSettings,
} from './src/engine/storage';

function runTests() {
  const settings = getDefaultSettings();

  // 1. Verify exact 52 clockwise outer coordinates, starts, stars, and home stretches
  assert.equal(OUTER_TRACK.length, 52);
  const coordSet = new Set(OUTER_TRACK.map((c) => `${c.row},${c.col}`));
  assert.equal(coordSet.size, 52, 'All 52 cells must have unique coordinates');

  assert.deepEqual([OUTER_TRACK[1].row, OUTER_TRACK[1].col], [6, 1]);
  assert.deepEqual([OUTER_TRACK[14].row, OUTER_TRACK[14].col], [1, 8]);
  assert.deepEqual([OUTER_TRACK[27].row, OUTER_TRACK[27].col], [8, 13]);
  assert.deepEqual([OUTER_TRACK[40].row, OUTER_TRACK[40].col], [13, 6]);
  assert.deepEqual([OUTER_TRACK[51].row, OUTER_TRACK[51].col], [7, 0]);

  assert.equal(START_OUTER_INDEX.green, 1);
  assert.equal(START_OUTER_INDEX.red, 14);
  assert.equal(START_OUTER_INDEX.blue, 27);
  assert.equal(START_OUTER_INDEX.yellow, 40);
  assert.deepEqual([...STAR_SAFE_INDICES], [9, 22, 35, 48]);
  assert.equal(SAFE_OUTER_INDICES.size, 8);

  assert.deepEqual(HOME_STRETCH_COORDS.green[0], { row: 7, col: 1 });
  assert.deepEqual(HOME_STRETCH_COORDS.red[0], { row: 1, col: 7 });
  assert.deepEqual(HOME_STRETCH_COORDS.blue[0], { row: 7, col: 13 });
  assert.deepEqual(HOME_STRETCH_COORDS.yellow[0], { row: 13, col: 7 });

  // Verify each color finishes outer track (progress 50) directly adjacent to its home stretch entry
  for (const color of TRACK_COLOR_ORDER) {
    const endOuterIdx = getOuterIndex(color, 50)!;
    const endCell = OUTER_TRACK[endOuterIdx];
    const stretchStart = HOME_STRETCH_COORDS[color][0];
    const manhattan = Math.abs(endCell.row - stretchStart.row) + Math.abs(endCell.col - stretchStart.col);
    assert.equal(manhattan, 1, `${color} outer end [progress 50] must be right next to home stretch entry`);
  }

  // 2. Verify cryptographic dice range 1..6
  for (let i = 0; i < 200; i++) {
    const d = rollSecureDie();
    assert.ok(d >= 1 && d <= 6 && Number.isInteger(d));
  }

  // 3. Magic dice exit & selectable 1..6
  const match = createNewMatch(settings);
  const magic4 = { ...settings, magicDiceNumber: 4 };
  assert.equal(getLegalTokenIds(match, 'green', 6, magic4).length, 0);
  assert.equal(getLegalTokenIds(match, 'green', 4, magic4).length, 4);
  assert.deepEqual(getStepProgressSequence(-1, 4), [0]);

  // 4. Capture enabled vs disabled
  const capMatch = createNewMatch(settings);
  capMatch.tokens.green[0].progress = 2; // outer idx 3
  // Move +3 -> outer idx 6 (unsafe). Red at outer idx 6 => progress (6 - 14 + 52) = 44
  capMatch.tokens.red[0].progress = 44;
  assert.equal(getOuterIndex('red', 44), 6);
  assert.equal(getOuterIndex('green', 5), 6);

  const capOnRes = resolveTokenLanding(capMatch, 'green-0', 3, { ...settings, captureEnabled: true });
  assert.equal(capOnRes.capturedTokens.length, 1);
  assert.equal(capOnRes.nextTokens.red[0].progress, -1);
  assert.equal(capOnRes.grantExtraTurn, true);

  const capOffRes = resolveTokenLanding(capMatch, 'green-0', 3, { ...settings, captureEnabled: false });
  assert.equal(capOffRes.capturedTokens.length, 0);
  assert.equal(capOffRes.nextTokens.red[0].progress, 44);
  assert.equal(capOffRes.grantExtraTurn, false);

  // 5. Safe star & start squares protect from capture
  const safeMatch = createNewMatch(settings);
  safeMatch.tokens.green[0].progress = 5; // +3 -> outer idx 9 (STAR SAFE)
  safeMatch.tokens.red[0].progress = 47; // outer idx (14+47)%52 = 9
  assert.equal(getOuterIndex('red', 47), 9);
  const safeRes = resolveTokenLanding(safeMatch, 'green-0', 3, settings);
  assert.equal(safeRes.capturedTokens.length, 0);

  // 6. Blockade: 2 own tokens block opponent passing when blockadeEnabled is true
  const blockMatch = createNewMatch(settings);
  blockMatch.tokens.green[0].progress = 1; // wants to roll 4 -> steps 2,3,4,5 (outer 3,4,5,6)
  // Red places 2 tokens at outer idx 4 -> progress 42
  blockMatch.tokens.red[0].progress = 42;
  blockMatch.tokens.red[1].progress = 42;
  assert.equal(getOuterIndex('red', 42), 4);

  assert.equal(
    getLegalTokenIds(blockMatch, 'green', 4, { ...settings, blockadeEnabled: false }).length,
    1,
    'When blockade is OFF, passing 2 opponent tokens is allowed'
  );
  assert.equal(
    getLegalTokenIds(blockMatch, 'green', 4, { ...settings, blockadeEnabled: true }).length,
    0,
    'When blockade is ON, passing 2 opponent tokens is blocked'
  );

  // 7. Exact finish & NO extra roll on entering final home (56)
  const finishMatch = createNewMatch(settings);
  finishMatch.tokens.green[0].progress = 54; // needs 2 for 56
  assert.equal(getLegalTokenIds(finishMatch, 'green', 3, settings).length, 0, 'Cannot overshoot 56');
  assert.equal(getLegalTokenIds(finishMatch, 'green', 2, settings).length, 1, 'Exact 2 reaches 56');

  const noExtraFinishRes = resolveTokenLanding(finishMatch, 'green-0', 2, settings);
  assert.equal(noExtraFinishRes.nextTokens.green[0].progress, FINISH_PROGRESS);
  assert.equal(noExtraFinishRes.grantExtraTurn, false, 'No extra roll upon entering final home');

  // 8. Match continues until everyone gets their rank
  finishMatch.tokens.green[1].progress = FINISH_PROGRESS;
  finishMatch.tokens.green[2].progress = FINISH_PROGRESS;
  finishMatch.tokens.green[3].progress = FINISH_PROGRESS;
  const firstWinnerRes = resolveTokenLanding(finishMatch, 'green-0', 2, settings);
  assert.equal(firstWinnerRes.playerCompletedAll, true);
  assert.deepEqual(firstWinnerRes.nextFinishOrder, ['green']);
  assert.equal(firstWinnerRes.matchFinished, false, '4-player match must continue after 1st player finishes');

  // Turn skipping finished player
  const nextTurn = getNextUnfinishedTurnIndex(
    { ...finishMatch, currentTurnIndex: 3 },
    ['green']
  );
  assert.equal(finishMatch.activeOrder[nextTurn], 'red', 'Must skip finished green and move to red');

  // When 3rd of 4 finishes, 4th automatically gets rank 4 and match finishes
  finishMatch.finishOrder = ['green', 'red'];
  finishMatch.tokens.blue[0].progress = 54;
  finishMatch.tokens.blue[1].progress = FINISH_PROGRESS;
  finishMatch.tokens.blue[2].progress = FINISH_PROGRESS;
  finishMatch.tokens.blue[3].progress = FINISH_PROGRESS;
  const thirdFinishRes = resolveTokenLanding(finishMatch, 'blue-0', 2, settings, 'blue');
  assert.equal(thirdFinishRes.matchFinished, true);
  assert.deepEqual(thirdFinishRes.nextFinishOrder, ['green', 'red', 'blue', 'yellow']);

  const standings = getFinalStandings(
    { ...finishMatch, finishOrder: thirdFinishRes.nextFinishOrder },
    settings
  );
  assert.equal(standings.length, 4);
  assert.equal(standings[0].rank, 1);
  assert.equal(standings[3].rank, 4);

  // 9. AI chooses valid move cleanly
  const aiMatch = createNewMatch({ ...settings, aiDifficulty: 'hard' });
  aiMatch.tokens.red[0].progress = 2;
  const aiPick = chooseAIMove(aiMatch, 'red', 6, ['red-0', 'red-1'], {
    ...settings,
    aiDifficulty: 'hard',
  });
  assert.ok(aiPick === 'red-0' || aiPick === 'red-1');


  // 10. Turn transitions skip every finished player and wrap safely
  const fourPlayerMatch = createNewMatch(settings);
  fourPlayerMatch.currentTurnIndex = 0;
  assert.equal(
    fourPlayerMatch.activeOrder[getNextUnfinishedTurnIndex(fourPlayerMatch, ['red', 'blue'])],
    'yellow',
    'Turn advancement must skip consecutive finished players'
  );
  fourPlayerMatch.currentTurnIndex = 3;
  assert.equal(
    fourPlayerMatch.activeOrder[getNextUnfinishedTurnIndex(fourPlayerMatch, ['green'])],
    'red',
    'Turn advancement must wrap around and skip finished players'
  );

  const twoPlayerSettings = {
    ...settings,
    slots: {
      ...settings.slots,
      blue: { ...settings.slots.blue, control: 'none' as const },
      yellow: { ...settings.slots.yellow, control: 'none' as const },
    },
  };
  const twoPlayerMatch = createNewMatch(twoPlayerSettings);
  twoPlayerMatch.currentTurnIndex = 1;
  assert.equal(
    twoPlayerMatch.activeOrder[getNextUnfinishedTurnIndex(twoPlayerMatch, ['red'])],
    'green',
    'In a two-player match, the remaining player must receive the next turn'
  );

  // 11. Persistence round-trip and interrupted-turn recovery
  const memory = new Map<string, string>();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    },
  });

  try {
    const persistedSettings = {
      ...settings,
      aiDifficulty: 'hard' as const,
      soundEnabled: false,
    };
    saveSettings(persistedSettings);
    assert.deepEqual(loadSettings(), persistedSettings, 'Settings must survive a save/load round-trip');

    const pendingHumanMatch = createNewMatch(settings);
    pendingHumanMatch.phase = 'SELECTING_TOKEN';
    pendingHumanMatch.diceValue = 4;
    pendingHumanMatch.legalTokenIds = ['green-0'];
    pendingHumanMatch.fadingTokenIds = ['red-0'];
    saveActiveMatch(pendingHumanMatch);

    const restoredHumanMatch = loadActiveMatch();
    assert.ok(restoredHumanMatch, 'A valid active match must be restored');
    assert.equal(restoredHumanMatch.phase, 'SELECTING_TOKEN');
    assert.equal(restoredHumanMatch.diceValue, 4);
    assert.deepEqual(restoredHumanMatch.legalTokenIds, ['green-0']);
    assert.deepEqual(restoredHumanMatch.fadingTokenIds, [], 'Transient fade effects must not survive reload');

    const interruptedRoll = { ...pendingHumanMatch, phase: 'ROLLING' as const, legalTokenIds: [] };
    saveActiveMatch(interruptedRoll);
    const recoveredRoll = loadActiveMatch();
    assert.equal(recoveredRoll?.phase, 'AWAITING_ROLL', 'An interrupted dice animation must return to a safe roll state');

    const interruptedMove = { ...pendingHumanMatch, phase: 'MOVING' as const, legalTokenIds: [] };
    saveActiveMatch(interruptedMove);
    const recoveredMove = loadActiveMatch();
    assert.equal(recoveredMove?.phase, 'AWAITING_ROLL', 'An interrupted move animation must not resume halfway through');

    saveActiveMatch(null);
    assert.equal(loadActiveMatch(), null, 'Clearing a saved match must remove it');

    assert.deepEqual(loadStats(), {
      gamesPlayed: 0,
      winsByColor: { green: 0, red: 0, blue: 0, yellow: 0 },
      totalCaptures: 0,
      lastWinnerName: null,
    });
    const updatedStats = recordMatchWin('green', 'اللاعب 1', 3);
    assert.equal(updatedStats.gamesPlayed, 1);
    assert.equal(updatedStats.winsByColor.green, 1);
    assert.equal(updatedStats.totalCaptures, 3);
    assert.equal(loadStats().lastWinnerName, 'اللاعب 1', 'Match statistics must persist');
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  }

  console.log('ALL SIKLA ENGINE AND PERSISTENCE TESTS PASSED (11/11)');
}

runTests();
