import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Paintbrush,
  Smile,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { COLOR_LABELS_AR, COLOR_PALETTE, TRACK_COLOR_ORDER } from './engine/boardMap';
import {
  chooseAIMove,
  createNewMatch,
  getCurrentColor,
  getFinalStandings,
  getLegalTokenIds,
  getNextUnfinishedTurnIndex,
  getStepProgressSequence,
  hasAnyLegalMoveForAnyRoll,
  resolveTokenLanding,
  rollSecureDie,
} from './engine/gameEngine';
import { soundEngine } from './engine/sound';
import {
  loadActiveMatch,
  loadSettings,
  loadStats,
  recordMatchWin,
  saveActiveMatch,
  saveSettings,
} from './engine/storage';
import { GameSettings, MatchState, PlayerColor } from './engine/types';
import { DiceCube, ROLL_DURATION_MS } from './components/DiceCube';
import { HomeLobby } from './components/HomeLobby';
import { LudoBoard } from './components/LudoBoard';
import { ResultsScreen } from './components/ResultsScreen';
import { RulesModal } from './components/RulesModal';
import { SettingsModal } from './components/SettingsModal';

const STEP_DURATION_MS = 180;

const RANK_WORD: Record<number, string> = {
  1: 'الأول',
  2: 'الثاني',
  3: 'الثالث',
  4: 'الرابع',
};

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedMatch, setSavedMatch] = useState<MatchState | null>(() => loadActiveMatch());
  const [activeMatch, setActiveMatch] = useState<MatchState | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showStandingsModal, setShowStandingsModal] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => {
    soundEngine.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  const sessionRef = useRef(0);
  const busyRef = useRef(false);
  const matchRef = useRef<MatchState | null>(null);
  const settingsRef = useRef<GameSettings>(settings);

  const tableRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    matchRef.current = activeMatch;
  }, [activeMatch]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const commitMatch = useCallback((next: MatchState | null, persist = true) => {
    matchRef.current = next;
    setActiveMatch(next);
    if (persist) {
      if (next && next.phase !== 'GAME_OVER') {
        saveActiveMatch(next);
        setSavedMatch(next);
      } else if (next && next.phase === 'GAME_OVER') {
        saveActiveMatch(null);
        setSavedMatch(null);
      }
    }
  }, []);

  const getPlayerName = useCallback(
    (color: PlayerColor, currentSettings: GameSettings) => {
      const custom = currentSettings.slots[color].name.trim();
      return custom || COLOR_LABELS_AR[color];
    },
    []
  );

  const advanceTurnState = useCallback(
    (base: MatchState, finishOrder: PlayerColor[], prefix?: string): MatchState => {
      const nextIdx = getNextUnfinishedTurnIndex(base, finishOrder);
      const nextColor = base.activeOrder[nextIdx];
      const nextName = getPlayerName(nextColor, settingsRef.current);
      return {
        ...base,
        updatedAt: Date.now(),
        finishOrder,
        currentTurnIndex: nextIdx,
        phase: 'AWAITING_ROLL',
        legalTokenIds: [],
        fadingTokenIds: [],
        statusMessage: prefix
          ? `${prefix} · دور ${nextName} الآن...`
          : `دور ${nextName} الآن...`,
      };
    },
    [getPlayerName]
  );

  const animateAndResolveMove = useCallback(
    async (tokenId: string, rolled: number, mySession: number) => {
      const startMatch = matchRef.current;
      if (!startMatch || sessionRef.current !== mySession) return;

      const movingColor = getCurrentColor(startMatch);
      const token = startMatch.tokens[movingColor].find((t) => t.id === tokenId);
      if (!token) return;

      busyRef.current = true;
      const playerName = getPlayerName(movingColor, settingsRef.current);
      const steps = getStepProgressSequence(token.progress, rolled);
      const wasInHome = token.progress === -1;

      let working: MatchState = {
        ...startMatch,
        phase: 'MOVING',
        legalTokenIds: [],
        statusMessage: wasInHome
          ? `خرج حجر ${playerName} إلى البداية`
          : `يتحرك حجر ${playerName}...`,
      };
      commitMatch(working, false);

      for (let i = 0; i < steps.length; i++) {
        if (sessionRef.current !== mySession) {
          busyRef.current = false;
          return;
        }
        const nextStepProgress = steps[i];
        if (i === 0 && wasInHome) {
          soundEngine.playExitHome();
        } else {
          soundEngine.playStepHop();
        }

        working = {
          ...working,
          tokens: {
            ...working.tokens,
            [movingColor]: working.tokens[movingColor].map((t) =>
              t.id === tokenId ? { ...t, progress: nextStepProgress } : t
            ),
          },
        };
        commitMatch(working, false);
        await sleep(STEP_DURATION_MS);
      }

      if (sessionRef.current !== mySession) {
        busyRef.current = false;
        return;
      }

      const preLanding: MatchState = {
        ...working,
        tokens: {
          ...working.tokens,
          [movingColor]: working.tokens[movingColor].map((t) =>
            t.id === tokenId ? { ...t, progress: token.progress } : t
          ),
        },
      };
      const resolution = resolveTokenLanding(
        preLanding,
        tokenId,
        rolled,
        settingsRef.current
      );

      if (resolution.capturedTokens.length > 0) {
        soundEngine.playCapture();
        const capturedIds = resolution.capturedTokens.map((c) => c.id);
        commitMatch(
          {
            ...working,
            fadingTokenIds: capturedIds,
            statusMessage: `${playerName} أكل حجر الخصم!`,
          },
          false
        );
        await sleep(280);
        if (sessionRef.current !== mySession) {
          busyRef.current = false;
          return;
        }
      }

      const nextCaptures = { ...working.capturesByColor };
      if (resolution.capturedTokens.length > 0) {
        nextCaptures[movingColor] =
          (nextCaptures[movingColor] ?? 0) + resolution.capturedTokens.length;
      }

      if (resolution.matchFinished) {
        soundEngine.playVictory();
        const firstColor = resolution.nextFinishOrder[0];
        const winnerName = getPlayerName(firstColor, settingsRef.current);
        const totalMatchCaptures = TRACK_COLOR_ORDER.reduce(
          (sum, c) => sum + (nextCaptures[c] ?? 0),
          0
        );
        recordMatchWin(firstColor, winnerName, totalMatchCaptures);

        commitMatch(
          {
            ...working,
            updatedAt: Date.now(),
            tokens: resolution.nextTokens,
            capturesByColor: nextCaptures,
            finishOrder: resolution.nextFinishOrder,
            fadingTokenIds: [],
            phase: 'GAME_OVER',
            legalTokenIds: [],
            statusMessage: 'انتهت المباراة',
          },
          true
        );
        busyRef.current = false;
        return;
      }

      if (resolution.playerCompletedAll) {
        soundEngine.playReachFinish();
      }

      const afterLanding: MatchState = {
        ...working,
        updatedAt: Date.now(),
        tokens: resolution.nextTokens,
        capturesByColor: nextCaptures,
        finishOrder: resolution.nextFinishOrder,
        fadingTokenIds: [],
      };

      if (resolution.grantExtraTurn) {
        const msg =
          resolution.capturedTokens.length > 0
            ? `رمية إضافية لـ ${playerName}!`
            : `دور ${playerName} مجدداً...`;

        commitMatch(
          {
            ...afterLanding,
            phase: 'AWAITING_ROLL',
            legalTokenIds: [],
            statusMessage: msg,
          },
          true
        );
      } else {
        const prefix = resolution.playerCompletedAll
          ? `أنهى ${playerName} المركز ${RANK_WORD[resolution.nextFinishOrder.length] ?? ''}`
          : undefined;
        commitMatch(
          advanceTurnState(afterLanding, resolution.nextFinishOrder, prefix),
          true
        );
      }

      busyRef.current = false;
    },
    [advanceTurnState, commitMatch, getPlayerName]
  );

  const handleRollDice = useCallback(async () => {
    const current = matchRef.current;
    if (!current || current.phase !== 'AWAITING_ROLL' || busyRef.current) return;

    const mySession = sessionRef.current;
    const currentColor = getCurrentColor(current);
    const playerName = getPlayerName(currentColor, settingsRef.current);

    const rolled = rollSecureDie();

    busyRef.current = true;
    soundEngine.playDiceRoll();

    commitMatch(
      {
        ...current,
        diceValue: rolled,
        phase: 'ROLLING',
        legalTokenIds: [],
        statusMessage: `يرمي ${playerName} النرد...`,
      },
      false
    );

    await sleep(ROLL_DURATION_MS);
    if (sessionRef.current !== mySession) {
      busyRef.current = false;
      return;
    }

    soundEngine.playDiceSettle();
    const afterRoll = matchRef.current;
    if (!afterRoll) {
      busyRef.current = false;
      return;
    }

    const legalIds = getLegalTokenIds(
      afterRoll,
      currentColor,
      rolled,
      settingsRef.current
    );

    if (legalIds.length === 0) {
      const canReroll =
        settingsRef.current.noMoveBehavior === 'reroll' &&
        hasAnyLegalMoveForAnyRoll(afterRoll, currentColor, settingsRef.current);

      commitMatch(
        {
          ...afterRoll,
          diceValue: rolled,
          phase: 'SELECTING_TOKEN',
          legalTokenIds: [],
          statusMessage: canReroll
            ? `الرقم ${rolled} · ارمِ مجدداً`
            : `الرقم ${rolled} · لا توجد حركة`,
        },
        false
      );
      await sleep(740);
      if (sessionRef.current !== mySession) {
        busyRef.current = false;
        return;
      }

      if (canReroll) {
        commitMatch(
          {
            ...afterRoll,
            diceValue: rolled,
            phase: 'AWAITING_ROLL',
            legalTokenIds: [],
            statusMessage: `دور ${playerName} الآن...`,
          },
          true
        );
      } else {
        commitMatch(
          advanceTurnState({ ...afterRoll, diceValue: rolled }, afterRoll.finishOrder),
          true
        );
      }
      busyRef.current = false;
      return;
    }

    const isAI = settingsRef.current.slots[currentColor].control === 'ai';

    const selectingState: MatchState = {
      ...afterRoll,
      diceValue: rolled,
      phase: 'SELECTING_TOKEN',
      legalTokenIds: isAI ? [] : legalIds,
      statusMessage: isAI
        ? `${playerName} حصل على ${rolled}`
        : `الرقم ${rolled} · اختر حجرك للتحريك`,
    };
    commitMatch(selectingState, true);

    if (isAI) {
      await sleep(460);
      if (sessionRef.current !== mySession) {
        busyRef.current = false;
        return;
      }
      const chosenId = chooseAIMove(
        selectingState,
        currentColor,
        rolled,
        legalIds,
        settingsRef.current
      );
      await animateAndResolveMove(chosenId, rolled, mySession);
      return;
    }

    busyRef.current = false;
  }, [advanceTurnState, animateAndResolveMove, commitMatch, getPlayerName]);

  const handleSelectToken = useCallback(
    (tokenId: string) => {
      const current = matchRef.current;
      if (
        !current ||
        current.phase !== 'SELECTING_TOKEN' ||
        busyRef.current ||
        current.diceValue === null
      ) {
        return;
      }
      const currentColor = getCurrentColor(current);
      if (settingsRef.current.slots[currentColor].control === 'ai') return;
      if (!current.legalTokenIds.includes(tokenId)) return;

      animateAndResolveMove(tokenId, current.diceValue, sessionRef.current);
    },
    [animateAndResolveMove]
  );

  // Automatic AI roll trigger
  useEffect(() => {
    if (!activeMatch || activeMatch.phase !== 'AWAITING_ROLL') return;
    const currentColor = getCurrentColor(activeMatch);
    if (settings.slots[currentColor].control !== 'ai') return;

    const mySession = sessionRef.current;
    const timer = window.setTimeout(() => {
      if (sessionRef.current === mySession && !busyRef.current) {
        handleRollDice();
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [activeMatch, settings.slots, handleRollDice]);

  // Resume an AI move if the app reloads after the die has already been rolled.
  useEffect(() => {
    if (
      !activeMatch ||
      activeMatch.phase !== 'SELECTING_TOKEN' ||
      activeMatch.diceValue === null
    ) return;

    const currentColor = getCurrentColor(activeMatch);
    if (settings.slots[currentColor].control !== 'ai') return;

    const mySession = sessionRef.current;
    const timer = window.setTimeout(() => {
      if (sessionRef.current !== mySession || busyRef.current) return;

      const current = matchRef.current;
      if (
        !current ||
        current.phase !== 'SELECTING_TOKEN' ||
        current.diceValue === null ||
        getCurrentColor(current) !== currentColor ||
        settingsRef.current.slots[currentColor].control !== 'ai'
      ) return;

      const rolled = current.diceValue;
      const legalIds = getLegalTokenIds(
        current,
        currentColor,
        rolled,
        settingsRef.current
      );

      if (legalIds.length === 0) {
        const canReroll =
          settingsRef.current.noMoveBehavior === 'reroll' &&
          hasAnyLegalMoveForAnyRoll(current, currentColor, settingsRef.current);

        if (canReroll) {
          commitMatch(
            {
              ...current,
              phase: 'AWAITING_ROLL',
              legalTokenIds: [],
              statusMessage: 'لا توجد حركة · أعد رمي النرد',
            },
            true
          );
        } else {
          commitMatch(advanceTurnState(current, current.finishOrder), true);
        }
        return;
      }

      const chosenId = chooseAIMove(
        current,
        currentColor,
        rolled,
        legalIds,
        settingsRef.current
      );
      void animateAndResolveMove(chosenId, rolled, mySession);
    }, 460);

    return () => window.clearTimeout(timer);
  }, [activeMatch, settings.slots, advanceTurnState, animateAndResolveMove, commitMatch]);

  const handleStartConfiguredMatch = useCallback(
    (nextSettings: GameSettings) => {
      soundEngine.playClick();
      sessionRef.current += 1;
      busyRef.current = false;
      setSettings(nextSettings);
      saveSettings(nextSettings);
      settingsRef.current = nextSettings;
      commitMatch(createNewMatch(nextSettings), true);
    },
    [commitMatch]
  );

  const handleSaveSettings = useCallback((next: GameSettings) => {
    soundEngine.playClick();
    setSettings(next);
    saveSettings(next);
    settingsRef.current = next;
    setShowSettings(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextSettings = {
      ...settingsRef.current,
      soundEnabled: !settingsRef.current.soundEnabled,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    settingsRef.current = nextSettings;
    soundEngine.setEnabled(nextSettings.soundEnabled);
    if (nextSettings.soundEnabled) {
      soundEngine.playClick();
    }
  }, []);

  const handleResumeMatch = useCallback(() => {
    if (!savedMatch) return;
    soundEngine.playClick();
    sessionRef.current += 1;
    busyRef.current = false;
    commitMatch(savedMatch, false);
  }, [commitMatch, savedMatch]);

  const handleReturnHome = useCallback(() => {
    soundEngine.playClick();
    sessionRef.current += 1;
    busyRef.current = false;
    setConfirmRestart(false);
    setShowStandingsModal(false);
    setActiveMatch(null);
  }, []);

  const handleRestartMatch = useCallback(() => {
    soundEngine.playClick();
    sessionRef.current += 1;
    busyRef.current = false;
    setConfirmRestart(false);
    commitMatch(createNewMatch(settingsRef.current), true);
  }, [commitMatch]);

  const standings = useMemo(
    () => (activeMatch ? getFinalStandings(activeMatch, settings) : []),
    [activeMatch, settings]
  );

  const stats = useMemo(() => loadStats(), [activeMatch]);

  return (
    <div className="h-full w-full bg-[#8c5d2c] overflow-hidden">
      {!activeMatch ? (
        <HomeLobby
          settings={settings}
          savedMatch={savedMatch}
          onStartConfiguredMatch={handleStartConfiguredMatch}
          onResumeMatch={handleResumeMatch}
          onDiscardSavedMatch={() => {
            saveActiveMatch(null);
            setSavedMatch(null);
          }}
          onOpenSettings={() => {
            soundEngine.playClick();
            setShowSettings(true);
          }}
          onOpenRules={() => {
            soundEngine.playClick();
            setShowRules(true);
          }}
        />
      ) : activeMatch.phase === 'GAME_OVER' ? (
        <ResultsScreen
          standings={standings}
          onPlayAgain={handleRestartMatch}
          onReturnHome={handleReturnHome}
        />
      ) : (
        /* Tall Light Wood Plank Table matching Reference Screenshot */
        <div
          ref={tableRef}
          className="relative h-full w-full max-w-[460px] mx-auto wood-planks-table flex flex-col justify-between overflow-hidden shadow-2xl"
        >
          {/* Top Circular Carved Wood Toolbar (dir=ltr: X on left, 5 buttons on right matching screenshot) */}
          <header
            dir="ltr"
            className="relative z-20 w-full flex items-center justify-between px-3 pt-3 sm:pt-4 shrink-0"
          >
            <button
              type="button"
              onClick={handleReturnHome}
              aria-label="خروج للرئيسية"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5 stroke-[2.8]" />
            </button>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmRestart(true);
                }}
                aria-label="إعادة اللوحة"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
              >
                <Paintbrush className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowStandingsModal(true);
                }}
                aria-label="الترتيب والإحصائيات"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
              >
                <BarChart2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowRules(true);
                }}
                aria-label="القواعد"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
              >
                <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              </button>
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={settings.soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowSettings(true);
                }}
                aria-label="الإعدادات"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
              >
                <Smile className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Upper Wood Expanse + Turn Status Directly Above Board */}
          <div className="flex-1 min-h-[54px] flex flex-col items-center justify-end pb-1.5 px-3">
            {(() => {
              const currentColor = getCurrentColor(activeMatch);
              const palette = COLOR_PALETTE[currentColor];
              return (
                <p
                  style={{
                    color: currentColor === 'yellow' ? '#6D5400' : palette.text,
                    textShadow: '0 1px 0 rgba(255, 248, 225, 0.7)',
                  }}
                  className="text-sm sm:text-base font-extrabold text-center truncate max-w-full"
                >
                  {activeMatch.statusMessage}
                </p>
              );
            })()}
          </div>

          {/* Edge-to-Edge 15x15 Wood Board */}
          <div ref={boardRef} className="w-full shrink-0">
            <LudoBoard
              match={activeMatch}
              settings={settings}
              onSelectToken={handleSelectToken}
            />
          </div>

          {/* Lower Wood Expanse (Clean Open Table Space for Rolling Dice) */}
          <div className="flex-1 min-h-[76px] w-full flex items-end justify-center pb-3 pointer-events-none">
            {(() => {
              const currentColor = getCurrentColor(activeMatch);
              const isHumanTurn = settings.slots[currentColor].control === 'human';
              if (activeMatch.phase === 'AWAITING_ROLL' && isHumanTurn) {
                return (
                  <span className="text-[11px] font-bold text-[#4A2E16]/75 bg-[#f7e7ca]/55 px-3 py-1 rounded-full">
                    المس النرد أو اسحبه للرمي فوق الطاولة
                  </span>
                );
              }
              return null;
            })()}
          </div>

          {/* Full-Table Live Rolling 3D Dice Overlay */}
          {(() => {
            const currentColor = getCurrentColor(activeMatch);
            const isHumanTurn = settings.slots[currentColor].control === 'human';
            const canRoll =
              activeMatch.phase === 'AWAITING_ROLL' && isHumanTurn && !busyRef.current;

            return (
              <DiceCube
                value={activeMatch.diceValue}
                phase={activeMatch.phase}
                canRoll={canRoll}
                playerColor={currentColor}
                tableRef={tableRef}
                boardRef={boardRef}
                onRoll={handleRollDice}
              />
            );
          })()}

          {/* Live Standings & Stats Modal */}
          {showStandingsModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-sm rounded-2xl sikla-panel-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#c9974c]/30 pb-2.5">
                  <h3 className="text-base font-bold text-[#e7c073]">ترتيب المباراة</h3>
                  <button
                    type="button"
                    onClick={() => setShowStandingsModal(false)}
                    className="w-8 h-8 rounded-full border border-[#c9974c]/40 flex items-center justify-center text-[#e7c073] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {standings.map((row) => (
                    <div
                      key={row.color}
                      className="flex items-center justify-between text-xs sm:text-sm bg-black/25 rounded-xl px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: COLOR_PALETTE[row.color].primary }}
                          className="w-3.5 h-3.5 rounded-full border border-white shrink-0"
                        />
                        <span className="font-bold truncate">{row.name}</span>
                      </div>
                      <span className="text-[#e7c073] font-bold tabular-nums">
                        {row.percent}% · أكل {row.captures}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#c9974c]/25 text-[11px] text-[#fdf5e6]/70 flex items-center justify-between">
                  <span>المباريات المكتملة: {stats.gamesPlayed}</span>
                  {stats.lastWinnerName && <span>آخر فائز: {stats.lastWinnerName}</span>}
                </div>
              </div>
            </div>
          )}

          {/* Calm Restart Confirmation */}
          {confirmRestart && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-xs rounded-2xl sikla-panel-card p-5 space-y-4 text-center">
                <h3 className="text-base font-bold text-[#e7c073]">إعادة اللوحة</h3>
                <p className="text-xs text-[#fdf5e6]/80">
                  هل تريد إعادة جميع الأحجار للبيوت والبدء من جديد؟
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="px-4 py-2 rounded-lg text-xs text-[#fdf5e6]/80 hover:text-[#fdf5e6] cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartMatch}
                    className="px-5 py-2 rounded-lg text-xs font-bold sikla-gold-btn cursor-pointer"
                  >
                    تأكيد
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          isMatchActive={Boolean(activeMatch)}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showRules && (
        <RulesModal settings={settings} onClose={() => setShowRules(false)} />
      )}
    </div>
  );
}
