import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface DisclaimerBannerProps {
  compact?: boolean;
}

export const DisclaimerBanner: React.FC<DisclaimerBannerProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <ShieldAlert className="h-4 w-4 text-[#0E7490] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#0A1F44]">تنبيه تعليمي:</span> هذا المحتوى مخصص للتعليم الطبي الأكاديمي والمراجعة فقط، ولا يُعد تشخيصاً طبياً أو بديلاً عن الاستشارة السريرية أو العلاج.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#06B6D4]/30 bg-[#ECFEFF]/60 px-5 py-4 text-sm text-[#0A1F44]">
      <div className="flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-[#0E7490] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#0A1F44]">إخلاء مسؤولية تعليمي</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span dir="ltr" className="font-medical-en text-xs font-semibold text-[#0E7490]">
              Medical Education Only
            </span>
          </div>
          <p className="text-slate-700 leading-relaxed text-[13px] md:text-sm">
            تطبيق <span dir="ltr" className="font-medical-en font-semibold">MedAI</span> مصمم لدعم طلاب الطب والعلوم الصحية في الفهم الأكاديمي والمذاكرة. المعلومات والصور والاختبارات المعروضة هنا لا تُستخدم للتشخيص السريري أو وصف العلاج للمرضى.
          </p>
        </div>
      </div>
    </div>
  );
};
