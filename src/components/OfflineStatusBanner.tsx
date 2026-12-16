import React from 'react';
import { Wifi, WifiOff, RefreshCw, HardDriveDownload } from 'lucide-react';
import { useOfflineStudy } from '../context/OfflineStudyContext';

interface OfflineStatusBannerProps {
  onOpenOfflineVault?: () => void;
}

export const OfflineStatusBanner: React.FC<OfflineStatusBannerProps> = ({
  onOpenOfflineVault,
}) => {
  const { isOnline, isSyncing, syncQueue, syncNow, syncMessage } = useOfflineStudy();

  return (
    <div className="space-y-2 mb-5">
      <div
        role="status"
        aria-live="polite"
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          isOnline
            ? 'bg-white border-slate-200 text-[#0A1F44]'
            : 'bg-[#0A1F44] border-[#06B6D4] text-white'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          {isOnline ? (
            <Wifi className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <WifiOff className="h-4 w-4 text-[#22D3EE] shrink-0 mt-0.5 sm:mt-0" />
          )}

          <div className="text-xs leading-relaxed">
            <span className="font-extrabold">
              {isOnline ? 'متصل بالإنترنت (Online)' : 'وضع الدراسة دون إنترنت (Offline Mode)'}
            </span>
            <span className="mx-2 opacity-60" aria-hidden="true">
              ·
            </span>
            {isOnline ? (
              <span className="text-slate-600">
                {syncQueue.length > 0
                  ? `${syncQueue.length} تعديلات محفوظة محلياً بانتظار المزامنة مع Firebase.`
                  : 'جميع الشروحات والاختبارات والذاكرة الذكية متاحة للمزامنة والحفظ المحلي.'}
              </span>
            ) : (
              <span className="text-slate-200">
                يمكنك فتح ملفات PDF، الشروحات، الملخصات، الصور، البطاقات، والاختبارات المحفوظة. المعلم الذكي يتطلب إنترنت لتوليد إجابات جديدة.
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isOnline && syncQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={isSyncing}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'جارٍ المزامنة...' : `مزامنة الآن (${syncQueue.length})`}</span>
            </button>
          )}

          {onOpenOfflineVault && (
            <button
              type="button"
              onClick={onOpenOfflineVault}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                isOnline
                  ? 'border-slate-200 hover:border-[#06B6D4] text-[#0E7490]'
                  : 'border-[#22D3EE] bg-[#06B6D4] text-[#0A1F44]'
              }`}
            >
              <HardDriveDownload className="h-3.5 w-3.5" />
              <span>مكتبة الأوفلاين</span>
            </button>
          )}
        </div>
      </div>

      {syncMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">
          {syncMessage}
        </div>
      )}
    </div>
  );
};
