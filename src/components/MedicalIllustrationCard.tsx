import React, { useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
  BookmarkCheck,
  Download,
  ExternalLink,
  X,
  Crosshair,
  ShieldAlert,
} from 'lucide-react';
import type { MedicalIllustration } from '../types/medai';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { BilingualText } from './BilingualText';

interface MedicalIllustrationCardProps {
  illustration: MedicalIllustration;
  compact?: boolean;
}

export const MedicalIllustrationCard: React.FC<MedicalIllustrationCardProps> = ({
  illustration,
  compact = false,
}) => {
  const { images, saveIllustrationOffline } = useOfflineStudy();
  const [selectedPinId, setSelectedPinId] = useState<string>(
    illustration.pins?.[0]?.id || ''
  );
  const [showPins, setShowPins] = useState(true);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [saving, setSaving] = useState(false);

  const isSavedOffline = images.some((img) => img.id === `ill_${illustration.id}`);
  const activePin = illustration.pins?.find((p) => p.id === selectedPinId) || illustration.pins?.[0];

  const handleSaveOffline = async () => {
    if (saving || isSavedOffline) return;
    setSaving(true);
    try {
      await saveIllustrationOffline(illustration);
    } finally {
      setSaving(false);
    }
  };

  const renderInteractiveStage = (isModal = false) => (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white flex items-center justify-center ${
        isModal ? 'min-h-[340px] max-h-[65vh]' : compact ? 'max-h-[300px]' : 'max-h-[420px]'
      }`}
    >
      <div
        className="relative inline-block transition-transform duration-200 origin-center"
        style={{ transform: isModal ? `scale(${zoomScale})` : 'scale(1)' }}
      >
        <img
          src={illustration.imageUrl}
          alt={illustration.titleEnglish}
          referrerPolicy="no-referrer"
          className={`block w-full h-auto object-contain select-none ${
            isModal ? 'max-h-[62vh]' : compact ? 'max-h-[290px]' : 'max-h-[400px]'
          }`}
        />

        {showPins &&
          illustration.pins?.map((pin, index) => {
            const isSelected = activePin?.id === pin.id;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => setSelectedPinId(pin.id)}
                title={`${pin.labelEnglish}`}
                style={{
                  left: `${pin.xPercent}%`,
                  top: `${pin.yPercent}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-7 min-w-[28px] px-1.5 rounded-full text-[11px] font-extrabold tabular-nums flex items-center justify-center shadow-md border-2 transition-transform cursor-pointer ${
                  isSelected
                    ? 'bg-[#06B6D4] text-[#0A1F44] border-[#0A1F44] scale-125 z-20'
                    : 'bg-[#0A1F44]/90 text-white border-white hover:scale-110 z-10'
                }`}
              >
                {index + 1}
              </button>
            );
          })}
      </div>
    </div>
  );

  return (
    <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 md:p-5 space-y-3.5">
      {/* Unboxed Metadata Header (Zero static pills) */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span dir="ltr" className="font-medical-en font-extrabold text-[#0E7490]">
              {illustration.discipline}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-bold ${
                illustration.sourceKind === 'real_scientific'
                  ? 'text-emerald-700'
                  : 'text-[#0A1F44]'
              }`}
            >
              {illustration.sourceKind === 'real_scientific'
                ? 'صورة علمية/مجهرية حقيقية موثّقة المصدر'
                : 'رسم توضيحي تعليمي مولّد بالذكاء الاصطناعي'}
            </span>
          </div>

          <h4 className="text-sm md:text-base font-extrabold text-[#0A1F44]">
            {illustration.titleArabic}
          </h4>
          <p dir="ltr" className="font-medical-en text-xs font-semibold text-slate-500 text-right">
            {illustration.titleEnglish}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {illustration.pins?.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPins((v) => !v)}
              className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 bg-white hover:border-[#06B6D4] text-xs font-bold text-[#0A1F44] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {showPins ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPins ? 'إخفاء المؤشرات' : 'إظهار المؤشرات'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setZoomScale(1);
              setZoomOpen(true);
            }}
            className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 bg-white hover:border-[#06B6D4] text-xs font-bold text-[#0A1F44] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5 text-[#0E7490]" />
            <span>تكبير الصورة</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveOffline()}
            disabled={saving || isSavedOffline}
            className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              isSavedOffline
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 hover:border-[#06B6D4] text-[#0E7490]'
            }`}
          >
            {isSavedOffline ? (
              <>
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>محفوظة دون إنترنت</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الصورة أوفلاين'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Linked Paragraph Context */}
      {illustration.linkedParagraphSnippet && (
        <div className="rounded-xl bg-white border border-slate-200/80 px-3.5 py-2 text-xs text-slate-600">
          <span className="font-bold text-[#0E7490] ml-1.5">مرتبط بالفقرة المشروحة:</span>
          <span className="text-[#0A1F44]">«{illustration.linkedParagraphSnippet}»</span>
        </div>
      )}

      {/* Interactive Stage */}
      {renderInteractiveStage(false)}

      {/* Interactive Pointer Explanation Bar */}
      {illustration.pins?.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {illustration.pins.map((pin, idx) => {
              const selected = activePin?.id === pin.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => setSelectedPinId(pin.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    selected
                      ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                      : 'bg-white text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                  }`}
                >
                  <span className="tabular-nums">{idx + 1}.</span>
                  <span dir="ltr" className="font-medical-en">
                    {pin.labelEnglish}
                  </span>
                </button>
              );
            })}
          </div>

          {activePin && (
            <div className="rounded-xl bg-[#ECFEFF]/80 border border-[#06B6D4]/40 px-4 py-3 text-xs md:text-sm text-[#0A1F44] flex items-start gap-2.5">
              <Crosshair className="h-4 w-4 text-[#0E7490] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p dir="ltr" className="font-medical-en text-xs font-extrabold text-[#0E7490] text-right">
                  {activePin.labelEnglish}
                </p>
                <BilingualText text={activePin.explanationArabic} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Scientific Caption */}
      <div className="text-xs md:text-sm text-slate-700 leading-relaxed bg-white rounded-xl border border-slate-200/80 px-4 py-3">
        <span className="font-bold text-[#0A1F44] ml-1.5">الوصف العلمي:</span>
        <BilingualText text={illustration.scientificCaptionArabic} className="inline" />
      </div>

      {/* Trusted Source Attribution & Non-Diagnostic Boundary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold text-[#0A1F44]">المصدر:</span>
          <span>{illustration.sourceName}</span>
          {illustration.sourceAuthor && (
            <>
              <span aria-hidden="true">·</span>
              <span>{illustration.sourceAuthor}</span>
            </>
          )}
          {illustration.sourceLicense && (
            <>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-medical-en">
                {illustration.sourceLicense}
              </span>
            </>
          )}
          {illustration.sourceUrl && (
            <a
              href={illustration.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#0E7490] font-bold inline-flex items-center gap-1 hover:underline"
            >
              <span>المصدر الأصلي</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-[#0E7490] shrink-0" />
          <span>{illustration.nonDiagnosticNoteArabic}</span>
        </div>
      </div>

      {/* Interactive Zoom Lightbox Modal */}
      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={illustration.titleArabic}
          className="fixed inset-0 z-50 bg-[#0A1F44]/80 backdrop-blur-sm p-4 md:p-8 flex items-center justify-center"
        >
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 md:p-6 space-y-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                  {illustration.discipline} · {illustration.titleEnglish}
                </p>
                <h3 className="text-lg font-extrabold text-[#0A1F44]">{illustration.titleArabic}</h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.25).toFixed(2))))}
                  aria-label="تصغير"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 flex items-center justify-center cursor-pointer hover:border-[#06B6D4]"
                >
                  <ZoomOut className="h-4 w-4 text-[#0A1F44]" />
                </button>
                <span className="text-xs font-bold tabular-nums text-[#0A1F44] min-w-[44px] text-center">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
                  aria-label="تكبير"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 flex items-center justify-center cursor-pointer hover:border-[#06B6D4]"
                >
                  <ZoomIn className="h-4 w-4 text-[#0A1F44]" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  aria-label="إعادة الضبط"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 flex items-center justify-center cursor-pointer hover:border-[#06B6D4]"
                >
                  <RotateCcw className="h-4 w-4 text-[#0A1F44]" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomOpen(false)}
                  aria-label="إغلاق"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-[#0A1F44] text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-auto">{renderInteractiveStage(true)}</div>

            {illustration.pins?.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {illustration.pins.map((pin, idx) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => setSelectedPinId(pin.id)}
                    className={`text-right rounded-xl border p-3 transition-colors cursor-pointer ${
                      activePin?.id === pin.id
                        ? 'bg-[#ECFEFF] border-[#06B6D4]'
                        : 'bg-[#F8FAFC] border-slate-200'
                    }`}
                  >
                    <p dir="ltr" className="font-medical-en text-xs font-extrabold text-[#0E7490] text-right">
                      {idx + 1}. {pin.labelEnglish}
                    </p>
                    <p className="text-xs text-[#0A1F44] mt-1 leading-relaxed">
                      {pin.explanationArabic}
                    </p>
                  </button>
                ))}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              {illustration.scientificCaptionArabic}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
