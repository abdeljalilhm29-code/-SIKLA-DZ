import React from 'react';
import { COLOR_PALETTE } from '../engine/boardMap';
import { PlayerColor } from '../engine/types';

export interface StandingRow {
  rank: number;
  color: PlayerColor;
  name: string;
  captures: number;
  finishedCount: number;
  percent: number;
}

interface ResultsScreenProps {
  standings: StandingRow[];
  onPlayAgain: () => void;
  onReturnHome: () => void;
}

const RANK_TITLES: Record<number, string> = {
  1: 'المركز الأول',
  2: 'المركز الثاني',
  3: 'المركز الثالث',
  4: 'المركز الرابع',
};

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  standings,
  onPlayAgain,
  onReturnHome,
}) => {
  return (
    <div className="h-full w-full max-w-[460px] mx-auto wood-planks-table flex flex-col items-center justify-center px-5 py-8 shadow-2xl">
      <div className="w-full sikla-panel-card rounded-2xl p-6 space-y-5">
        <div className="text-center space-y-1">
          <h2 className="text-3xl font-extrabold text-[#e7c073]">انتهت المباراة</h2>
          <p className="text-xs sm:text-sm text-[#fdf5e6]/75">الترتيب النهائي للاعبين</p>
        </div>

        <div>
          {standings.map((row, idx) => (
            <React.Fragment key={row.color}>
              {idx > 0 && <div className="h-px bg-[#c9974c]/35 my-1" />}
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    style={{ backgroundColor: COLOR_PALETTE[row.color].primary }}
                    className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                  />
                  <div className="min-w-0">
                    <div
                      className={`font-bold truncate ${
                        row.rank === 1
                          ? 'text-xl text-[#e7c073]'
                          : 'text-base text-[#fdf5e6]'
                      }`}
                    >
                      {RANK_TITLES[row.rank] ?? `المركز ${row.rank}`}
                    </div>
                    <div className="text-xs sm:text-sm text-[#fdf5e6]/75 truncate">
                      {row.name}
                    </div>
                  </div>
                </div>

                <div className="text-left shrink-0 text-xs text-[#e7c073] font-bold tabular-nums">
                  {row.captures > 0 ? `أكل ${row.captures}` : `${row.finishedCount}/٤`}
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onReturnHome}
            className="py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-[#c9974c]/45 text-[#fdf5e6] hover:border-[#e7c073] cursor-pointer"
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="py-2.5 rounded-xl text-xs sm:text-sm font-extrabold sikla-gold-btn cursor-pointer"
          >
            مباراة جديدة
          </button>
        </div>
      </div>
    </div>
  );
};
