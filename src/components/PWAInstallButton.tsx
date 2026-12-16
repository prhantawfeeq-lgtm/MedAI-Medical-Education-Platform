import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, triggerInstall } = usePWAInstall();
  if (!canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => void triggerInstall()}
      className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Download className="h-3.5 w-3.5" />
      <span>تثبيت التطبيق للدراسة دون إنترنت</span>
    </button>
  );
};
