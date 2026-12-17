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
import { getDefaultSettings } from './src/engine/storage';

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

  console.log('ALL SIKLA CLOCKWISE ENGINE TESTS PASSED (9/9)');
}

runTests();
