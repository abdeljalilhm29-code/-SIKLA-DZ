import React from 'react';
import { X } from 'lucide-react';
import { GameSettings } from '../engine/types';

interface RulesModalProps {
  settings: GameSettings;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ settings, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="قواعد سيكلا"
    >
      <div className="w-full max-w-md rounded-2xl sikla-panel-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#c9974c]/30">
          <h2 className="text-base font-bold text-[#e7c073]">قواعد لعبة سيكلا</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full border border-[#c9974c]/40 flex items-center justify-center text-[#e7c073] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs sm:text-sm text-[#fdf5e6]/90 leading-relaxed">
          <p>
            <span className="font-bold text-[#e7c073]">١. حركة النرد: </span>
            المس النرد أو اسحبه بأصبعك لينطلق ويتدحرج فوق الطاولة كاملة.
          </p>
          <div className="h-px bg-[#c9974c]/20" />
          <p>
            <span className="font-bold text-[#e7c073]">٢. الخروج من البيت: </span>
            يخرج الحجر بالرقم السحري ({settings.magicDiceNumber}) ويمنح رمية إضافية، ثم يتحرك مع عقارب الساعة حسب الأسهم.
          </p>
          <div className="h-px bg-[#c9974c]/20" />
          <p>
            <span className="font-bold text-[#e7c073]">٣. الأكل والحماية: </span>
            مربعات البداية آمنة من الأكل. الهبوط على حجر خصم في الخانات العادية{' '}
            {settings.captureEnabled
              ? 'يعيده لبيته ويمنح رمية إضافية.'
              : 'مُعطّل حالياً من الإعدادات.'}
          </p>
          <div className="h-px bg-[#c9974c]/20" />
          <p>
            <span className="font-bold text-[#e7c073]">٤. الفوز والترتيب: </span>
            دخول المركز النهائي يشترط الرقم الدقيق ولا يمنح رمية إضافية، وتستمر المباراة حتى يتحدد ترتيب الجميع.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-[#c9974c]/30 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-xs font-bold sikla-gold-btn cursor-pointer"
          >
            حسناً
          </button>
        </div>
      </div>
    </div>
  );
};
