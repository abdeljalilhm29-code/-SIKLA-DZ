import React, { useState } from 'react';
import { X } from 'lucide-react';
import { COLOR_LABELS_AR, COLOR_PALETTE, TRACK_COLOR_ORDER } from '../engine/boardMap';
import { getDefaultSettings } from '../engine/storage';
import {
  AIDifficulty,
  GameSettings,
  PlayerColor,
  SlotControlType,
} from '../engine/types';

interface SettingsModalProps {
  settings: GameSettings;
  isMatchActive: boolean;
  onSave: (next: GameSettings) => void;
  onClose: () => void;
}

const WoodToggle: React.FC<{
  checked: boolean;
  onChange: () => void;
  label: string;
  hint?: string;
}> = ({ checked, onChange, label, hint }) => (
  <button
    type="button"
    onClick={onChange}
    className="w-full flex items-center justify-between gap-3 py-2.5 text-right cursor-pointer"
  >
    <div>
      <div className="text-xs sm:text-sm font-semibold text-[#fdf5e6]">{label}</div>
      {hint && <div className="text-[11px] text-[#fdf5e6]/60 mt-0.5">{hint}</div>}
    </div>
    <span
      className={`relative w-11 h-6 rounded-full border transition-colors shrink-0 ${
        checked
          ? 'bg-[#e7c073] border-[#f7dfa3]'
          : 'bg-black/40 border-[#c9974c]/40'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
          checked ? 'left-1 bg-[#241409]' : 'right-1 bg-[#e7c073]/75'
        }`}
      />
    </span>
  </button>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  isMatchActive,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<GameSettings>(() => JSON.parse(JSON.stringify(settings)));
  const [confirmReset, setConfirmReset] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);

  const updateSlotControl = (color: PlayerColor, control: SlotControlType) => {
    setSlotError(null);
    const nextSlots = {
      ...draft.slots,
      [color]: { ...draft.slots[color], control },
    };
    const nextActive = TRACK_COLOR_ORDER.filter((c) => nextSlots[c].control !== 'none');
    if (nextActive.length < 2) {
      setSlotError('يلزم وجود لاعبين اثنين على الأقل.');
      return;
    }
    const nextFirst =
      nextSlots[draft.firstColor].control === 'none' ? nextActive[0] : draft.firstColor;
    setDraft({ ...draft, slots: nextSlots, firstColor: nextFirst });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="الإعدادات"
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl sikla-panel-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#c9974c]/30">
          <div>
            <h2 className="text-lg font-bold text-[#e7c073]">الإعدادات</h2>
            {isMatchActive && (
              <p className="text-[11px] text-[#fdf5e6]/65 mt-0.5">
                أثناء المباراة، لا يمكن تغيير اللاعبين أو ألوانهم أو صاحب الدور الأول. يمكنك تعديل بقية الإعدادات.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full border border-[#c9974c]/40 flex items-center justify-center text-[#e7c073] hover:border-[#e7c073] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="rounded-xl bg-black/25 border border-[#c9974c]/25 p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#e7c073]">اللاعبون والألوان</h3>
            {slotError && <p className="text-xs text-[#fecaca]">{slotError}</p>}
            <div className="space-y-2">
              {TRACK_COLOR_ORDER.map((color) => {
                const slot = draft.slots[color];
                return (
                  <div
                    key={color}
                    className="flex items-center justify-between gap-2 border-b border-[#c9974c]/15 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        style={{ backgroundColor: COLOR_PALETTE[color].primary }}
                        className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                      />
                      <input
                        type="text"
                        maxLength={18}
                        disabled={isMatchActive || slot.control === 'none'}
                        value={slot.name}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            slots: {
                              ...draft.slots,
                              [color]: { ...slot, name: e.target.value },
                            },
                          })
                        }
                        placeholder={COLOR_LABELS_AR[color]}
                        className="w-full bg-transparent text-xs sm:text-sm text-[#fdf5e6] focus:outline-none disabled:opacity-40"
                      />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {(
                        [
                          { id: 'human', label: 'لاعب' },
                          { id: 'ai', label: 'كمبيوتر' },
                          { id: 'none', label: 'مغلق' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSlotControl(color, opt.id)}
                          disabled={isMatchActive}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                            slot.control === opt.id
                              ? 'bg-[#e7c073] text-[#241409]'
                              : 'text-[#fdf5e6]/60 hover:text-[#fdf5e6]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#c9974c]/20">
              <span className="text-xs text-[#fdf5e6]/80">يبدأ الرمي أولاً</span>
              <div className="flex items-center gap-2">
                {TRACK_COLOR_ORDER.map((color) => {
                  const disabled = draft.slots[color].control === 'none';
                  const selected = draft.firstColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      disabled={isMatchActive || disabled}
                      onClick={() => setDraft({ ...draft, firstColor: color })}
                      title={COLOR_LABELS_AR[color]}
                      style={{ backgroundColor: COLOR_PALETTE[color].primary }}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer disabled:opacity-20 ${
                        selected ? 'border-white ring-2 ring-[#e7c073]' : 'border-white/50'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#fdf5e6]/80">مستوى الكمبيوتر</span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'easy', label: 'سهل' },
                    { id: 'medium', label: 'متوسط' },
                    { id: 'hard', label: 'صعب' },
                  ] as Array<{ id: AIDifficulty; label: string }>
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, aiDifficulty: d.id })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      draft.aiDifficulty === d.id
                        ? 'bg-[#e7c073] text-[#241409]'
                        : 'text-[#fdf5e6]/60 hover:text-[#fdf5e6]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-black/25 border border-[#c9974c]/25 p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-[#e7c073]">الرقم السحري للخروج من البيت</h3>
            <div className="grid grid-cols-6 gap-2">
              {[1, 2, 3, 4, 5, 6].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setDraft({ ...draft, magicDiceNumber: num })}
                  className={`py-2 rounded-lg text-sm font-bold tabular-nums cursor-pointer transition-colors ${
                    draft.magicDiceNumber === num
                      ? 'sikla-gold-btn'
                      : 'border border-[#c9974c]/35 text-[#fdf5e6] hover:border-[#e7c073]'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-black/25 border border-[#c9974c]/25 px-4 py-2 divide-y divide-[#c9974c]/15">
            <WoodToggle
              checked={draft.captureEnabled}
              onChange={() => setDraft({ ...draft, captureEnabled: !draft.captureEnabled })}
              label="الأكل عند الهبوط على الخصم"
              hint="يعيد حجر الخصم لبيته ويمنح رمية إضافية"
            />
            <WoodToggle
              checked={draft.blockadeEnabled}
              onChange={() => setDraft({ ...draft, blockadeEnabled: !draft.blockadeEnabled })}
              label="قاعدة الحاجز"
              hint="حجران للاعب في خانة واحدة يمنعان الخصم من المرور"
            />
            <WoodToggle
              checked={draft.noMoveBehavior === 'reroll'}
              onChange={() =>
                setDraft({
                  ...draft,
                  noMoveBehavior: draft.noMoveBehavior === 'reroll' ? 'pass' : 'reroll',
                })
              }
              label="إعادة الرمي عند عدم توفر حركة"
              hint={
                draft.noMoveBehavior === 'reroll'
                  ? 'يعيد الرمي عند تعذر الحركة'
                  : 'الافتراضي: ينتقل الدور للاعب التالي'
              }
            />
            <WoodToggle
              checked={draft.adsEnabled}
              onChange={() => setDraft({ ...draft, adsEnabled: !draft.adsEnabled })}
              label="الإعلانات عند الاتصال بالإنترنت"
              hint="يعرض إعلاناً عند توفر الإنترنت، ويتوقف مؤقتاً عند انقطاعه"
            />
            <WoodToggle
              checked={draft.soundEnabled}
              onChange={() => setDraft({ ...draft, soundEnabled: !draft.soundEnabled })}
              label="الأصوات"
            />
          </div>

          {confirmReset && (
            <div className="rounded-xl bg-[#4a1c1c]/60 border border-[#e7c073] p-3.5 flex items-center justify-between gap-3">
              <span className="text-xs text-[#fdf5e6]">استعادة الإعدادات الافتراضية؟</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(getDefaultSettings());
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#b91c1c] text-white cursor-pointer"
                >
                  نعم
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[#fdf5e6]/80 cursor-pointer"
                >
                  لا
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#c9974c]/30">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={isMatchActive}
            className="text-xs text-[#fdf5e6]/65 hover:text-[#e7c073] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            استعادة الافتراضي
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-[#fdf5e6]/75 hover:text-[#fdf5e6] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={() =>
                onSave(
                  isMatchActive
                    ? { ...draft, slots: settings.slots, firstColor: settings.firstColor }
                    : draft
                )
              }
              className="px-5 py-2 rounded-lg text-xs font-bold sikla-gold-btn cursor-pointer"
            >
              حفظ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
