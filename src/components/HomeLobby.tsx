import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob';
import { BookOpen, Settings as SettingsIcon } from 'lucide-react';
import { COLOR_LABELS_AR, COLOR_PALETTE, TRACK_COLOR_ORDER } from '../engine/boardMap';
import { getCurrentColor } from '../engine/gameEngine';
import {
  AIDifficulty,
  GameSettings,
  MatchState,
  PlayerColor,
  SlotControlType,
} from '../engine/types';

interface HomeLobbyProps {
  settings: GameSettings;
  savedMatch: MatchState | null;
  onStartConfiguredMatch: (nextSettings: GameSettings) => void;
  onResumeMatch: () => void;
  onDiscardSavedMatch: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
}

export const HomeLobby: React.FC<HomeLobbyProps> = ({
  settings,
  savedMatch,
  onStartConfiguredMatch,
  onResumeMatch,
  onDiscardSavedMatch,
  onOpenSettings,
  onOpenRules,
}) => {
  const [configuring, setConfiguring] = useState(false);
  const [draftSlots, setDraftSlots] = useState(() => ({ ...settings.slots }));
  const [difficulty, setDifficulty] = useState<AIDifficulty>(settings.aiDifficulty);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adStatus, setAdStatus] = useState('جارٍ فحص الإعلان التجريبي...');

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !settings.adsEnabled) {
      if (Capacitor.isNativePlatform()) void AdMob.hideBanner().catch(() => undefined);
      setAdStatus(settings.adsEnabled ? 'الإعلانات تعمل عند توفر الإنترنت.' : 'الإعلانات متوقفة من الإعدادات.');
      return;
    }

    let active = true;
    let initialized = false;
    let eventHandles: Array<{ remove: () => Promise<void> }> = [];

    const describeAdError = (error: unknown) => {
      try {
        if (error instanceof Error) return error.message || error.name;
        if (typeof error === 'string') return error;
        if (error && typeof error === 'object') {
          const details = error as { message?: unknown; code?: unknown; error?: unknown };
          const parts = [details.code, details.message, details.error]
            .filter((value) => value !== undefined && value !== null)
            .map((value) => String(value));
          return parts.join(' · ') || JSON.stringify(error);
        }
        return String(error);
      } catch {
        return 'تعذر قراءة تفاصيل الخطأ';
      }
    };

    const startBannerAd = async () => {
      if (!active) return;
      let stage = 'إعداد مستمع الإعلان';
      try {
        if (!initialized) {
          const [loadedHandle, failedHandle] = await Promise.all([
            AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
              if (active) setAdStatus('الإعلان التجريبي ظهر بنجاح.');
            }),
            AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (error) => {
              console.error('AdMob banner failed to load:', error);
              if (active) {
                const details = describeAdError(error).slice(0, 180);
                setAdStatus(`فشل تحميل الإعلان: ${details || 'سبب غير محدد'}`);
              }
            }),
          ]);
          eventHandles = [loadedHandle, failedHandle];

          stage = 'فحص إعدادات الموافقة';
          const consentInfo = await AdMob.requestConsentInfo();
          let finalConsent = consentInfo;
          if (consentInfo.isConsentFormAvailable && consentInfo.status === AdmobConsentStatus.REQUIRED) {
            stage = 'عرض نموذج الموافقة';
            finalConsent = await AdMob.showConsentForm();
          }
          if (!active) return;
          if (!finalConsent.canRequestAds) {
            setAdStatus('إعلان الاختبار متوقف حالياً بسبب إعدادات الموافقة.');
            return;
          }
          stage = 'تهيئة خدمة AdMob';
          await AdMob.initialize();
          initialized = true;
        }
        if (!active) return;
        stage = 'طلب عرض إعلان البانر التجريبي';
        await AdMob.showBanner({
          adId: 'ca-app-pub-5802719363436294/1625051081',
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: 48,
        });
        if (active) setAdStatus('تم طلب الإعلان التجريبي؛ ننتظر نتيجة التحميل...');
      } catch (error) {
        console.error('AdMob test banner could not be shown:', error);
        if (active) {
          const details = describeAdError(error).slice(0, 220);
          setAdStatus(`فشل الإعلان في مرحلة: ${stage}. السبب: ${details || 'غير معروف'}`);
        }
      }
    };

    let networkHandle: { remove: () => Promise<void> } | null = null;
    void Network.addListener('networkStatusChange', (status) => {
      if (status.connected) {
        void startBannerAd();
      } else {
        setAdStatus('انقطع الإنترنت؛ تم إيقاف الإعلان مؤقتاً.');
        void AdMob.hideBanner().catch((error) => console.error('AdMob hide failed:', error));
      }
    }).then((handle) => {
      networkHandle = handle;
      return startBannerAd();
    }).catch((error) => {
      console.error('Network status listener failed:', error);
      void startBannerAd();
    });

    return () => {
      active = false;
      if (networkHandle) void networkHandle.remove();
      void Promise.all(eventHandles.map((handle) => handle.remove())).catch((error) => {
        console.error('AdMob listener cleanup failed:', error);
      });
      void AdMob.removeBanner().catch((error) => {
        console.error('AdMob banner cleanup failed:', error);
      });
    };
  }, [settings.adsEnabled]);

  const savedCurrentColor = savedMatch ? getCurrentColor(savedMatch) : null;

  const setControl = (color: PlayerColor, control: SlotControlType) => {
    setErrorMsg(null);
    const next = {
      ...draftSlots,
      [color]: { ...draftSlots[color], control },
    };
    const active = TRACK_COLOR_ORDER.filter((c) => next[c].control !== 'none');
    if (active.length < 2) {
      setErrorMsg('يلزم مشاركة لاعبين اثنين على الأقل.');
      return;
    }
    setDraftSlots(next);
  };

  const applyPreset = (mode: 'local4' | 'local2' | 'ai4') => {
    setErrorMsg(null);
    if (mode === 'local4') {
      setDraftSlots({
        green: { color: 'green', control: 'human', name: 'اللاعب 1' },
        red: { color: 'red', control: 'human', name: 'اللاعب 2' },
        blue: { color: 'blue', control: 'human', name: 'اللاعب 3' },
        yellow: { color: 'yellow', control: 'human', name: 'اللاعب 4' },
      });
    } else if (mode === 'local2') {
      setDraftSlots({
        green: { color: 'green', control: 'human', name: 'اللاعب 1' },
        red: { color: 'red', control: 'none', name: 'كمبيوتر' },
        blue: { color: 'blue', control: 'human', name: 'اللاعب 2' },
        yellow: { color: 'yellow', control: 'none', name: 'كمبيوتر' },
      });
    } else {
      setDraftSlots({
        green: { color: 'green', control: 'human', name: 'اللاعب 1' },
        red: { color: 'red', control: 'ai', name: 'كمبيوتر' },
        blue: { color: 'blue', control: 'ai', name: 'كمبيوتر' },
        yellow: { color: 'yellow', control: 'ai', name: 'كمبيوتر' },
      });
    }
  };

  const handleLaunch = () => {
    const active = TRACK_COLOR_ORDER.filter((c) => draftSlots[c].control !== 'none');
    if (active.length < 2) {
      setErrorMsg('يلزم مشاركة لاعبين اثنين على الأقل.');
      return;
    }
    const firstColor = active.includes(settings.firstColor) ? settings.firstColor : active[0];
    onStartConfiguredMatch({
      ...settings,
      slots: draftSlots,
      firstColor,
      aiDifficulty: difficulty,
    });
  };

  return (
    <div className={`h-full w-full max-w-[460px] mx-auto wood-planks-table flex flex-col items-center justify-between px-5 py-6 overflow-y-auto shadow-2xl ${Capacitor.isNativePlatform() ? 'pb-20' : ''}`}>
      {/* Top Circular Wood Buttons */}
      <div className="w-full flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onOpenRules}
          aria-label="قواعد اللعب"
          className="w-10 h-10 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
        >
          <BookOpen className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="الإعدادات"
          className="w-10 h-10 rounded-full wood-circle-btn flex items-center justify-center cursor-pointer"
        >
          <SettingsIcon className="w-4 h-4" />
        </button>
      </div>

      <main className="w-full my-auto py-6 flex flex-col items-center text-center">
        {/* Wood-carved Logo & Emblem */}
        <div className="space-y-3 mb-7">
          <div className="mx-auto w-20 h-20 rounded-full border-[3px] border-[#4A2E16] bg-[#d8ab6e] shadow-lg grid grid-cols-2 grid-rows-2 overflow-hidden p-1.5 gap-1">
            <span className="rounded-tl-full bg-[#26731E]" />
            <span className="rounded-tr-full bg-[#C41E1E]" />
            <span className="rounded-bl-full bg-[#EDE000]" />
            <span className="rounded-br-full bg-[#144A9E]" />
          </div>
          <h1
            style={{ textShadow: '0 2px 0 rgba(255, 240, 210, 0.65)' }}
            className="text-4xl sm:text-5xl font-extrabold text-[#3D1D06] tracking-wide"
          >
            سيكلا · SIKLA
          </h1>
          <p className="text-sm font-bold text-[#5C3412]">
            اللوحة الخشبية الكلاسيكية
          </p>
        </div>

        {!configuring ? (
          <div className="w-full max-w-xs space-y-3.5">
            <button
              type="button"
              onClick={() => setConfiguring(true)}
              className="w-full py-3.5 px-6 rounded-2xl text-base font-extrabold sikla-gold-btn cursor-pointer"
            >
              ابدأ اللعب
            </button>

            {savedMatch && savedMatch.phase !== 'GAME_OVER' && savedCurrentColor && (
              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={onResumeMatch}
                  className="w-full py-3 px-4 rounded-2xl text-sm font-bold sikla-panel-card hover:brightness-110 transition-all cursor-pointer"
                >
                  استكمال المباراة · دور{' '}
                  {settings.slots[savedCurrentColor]?.name || COLOR_LABELS_AR[savedCurrentColor]}
                </button>
                <button
                  type="button"
                  onClick={onDiscardSavedMatch}
                  className="text-xs font-bold text-[#4A2E16]/80 hover:text-[#2B180A] cursor-pointer"
                >
                  حذف المباراة المحفوظة
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full sikla-panel-card rounded-2xl p-4 sm:p-5 space-y-4 text-right">
            <div className="flex items-center justify-between border-b border-[#c9974c]/30 pb-2.5">
              <h2 className="text-base font-bold text-[#e7c073]">اختيار اللاعبين</h2>
              <button
                type="button"
                onClick={() => setConfiguring(false)}
                className="text-xs text-[#fdf5e6]/70 hover:text-[#fdf5e6] cursor-pointer"
              >
                رجوع
              </button>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyPreset('ai4')}
                className="py-2 px-2 rounded-lg text-xs font-bold border border-[#c9974c]/40 text-[#fdf5e6] hover:border-[#e7c073] cursor-pointer"
              >
                ضد الكمبيوتر
              </button>
              <button
                type="button"
                onClick={() => applyPreset('local2')}
                className="py-2 px-2 rounded-lg text-xs font-bold border border-[#c9974c]/40 text-[#fdf5e6] hover:border-[#e7c073] cursor-pointer"
              >
                لاعبان
              </button>
              <button
                type="button"
                onClick={() => applyPreset('local4')}
                className="py-2 px-2 rounded-lg text-xs font-bold border border-[#c9974c]/40 text-[#fdf5e6] hover:border-[#e7c073] cursor-pointer"
              >
                ٤ لاعبين
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs text-[#fecaca] bg-[#7f1d1d]/60 border border-[#ef4444]/50 rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="space-y-2">
              {TRACK_COLOR_ORDER.map((color) => {
                const slot = draftSlots[color];
                return (
                  <div
                    key={color}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-[#c9974c]/25 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        style={{ backgroundColor: COLOR_PALETTE[color].primary }}
                        className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                      />
                      <input
                        type="text"
                        maxLength={18}
                        value={slot.name}
                        disabled={slot.control === 'none'}
                        onChange={(e) =>
                          setDraftSlots({
                            ...draftSlots,
                            [color]: { ...slot, name: e.target.value },
                          })
                        }
                        placeholder={COLOR_LABELS_AR[color]}
                        className="w-full bg-transparent text-xs sm:text-sm text-[#fdf5e6] placeholder-[#fdf5e6]/40 focus:outline-none disabled:opacity-40"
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
                          onClick={() => setControl(color, opt.id)}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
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

            {TRACK_COLOR_ORDER.some((c) => draftSlots[c].control === 'ai') && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-[#e7c073]">مستوى الكمبيوتر</span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'easy', label: 'سهل' },
                      { id: 'medium', label: 'متوسط' },
                      { id: 'hard', label: 'صعب' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        difficulty === d.id
                          ? 'bg-[#e7c073] text-[#241409]'
                          : 'text-[#fdf5e6]/60 hover:text-[#fdf5e6]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleLaunch}
              className="w-full py-3 rounded-xl text-sm font-extrabold sikla-gold-btn cursor-pointer"
            >
              بدء المباراة
            </button>
          </div>
        )}
      </main>

      {!configuring && !Capacitor.isNativePlatform() && (
        <section
          aria-label="مساحة إعلانية"
          className="w-full max-w-xs mb-3 rounded-xl border border-[#8a5a22]/45 bg-[#fff2d7]/80 px-3 py-2 text-center shadow-md"
        >
          <p className="text-[10px] font-extrabold tracking-wide text-[#8a5a22]">مساحة إعلانية</p>
          <p className="text-xs font-extrabold text-[#3D1D06]">إعلان محلك أو شركتك يظهر هنا</p>
          <p className="mt-0.5 text-[10px] font-semibold text-[#5C3412]/75">متاحة للمعلنين</p>
        </section>
      )}

      {Capacitor.isNativePlatform() && (
        <p className="text-[10px] font-semibold text-[#4A2E16]/75 text-center px-2">{adStatus}</p>
      )}

      <footer className="text-[11px] font-bold text-[#4A2E16]/75">
        SIKLA · العب بالإنترنت أو بدونه
      </footer>
    </div>
  );
};
