import React from 'react';

interface BilingualTextProps {
  text: string;
  className?: string;
}

/**
 * Renders Arabic prose containing inline English medical terms (in parentheses or standalone Latin runs)
 * with explicit `dir="ltr"` isolation so punctuation and English phrasing stay crisp in RTL layouts.
 */
export const BilingualText: React.FC<BilingualTextProps> = ({ text, className = '' }) => {
  const paragraphs = text.split(/\n+/).filter((p) => p.trim().length > 0);

  const renderSegment = (line: string, lineIdx: number) => {
    const parts = line.split(/(\([A-Za-z0-9\s,.\-/+':]+\)|[A-Za-z][A-Za-z0-9\s\-/+']{2,}[A-Za-z0-9])/g);
    return (
      <p key={lineIdx} className="leading-[1.85] text-[#0A1F44]/90 mb-2.5 last:mb-0">
        {parts.map((part, idx) => {
          if (!part) return null;
          const isParenEn = /^\([A-Za-z0-9\s,.\-/+':]+\)$/.test(part);
          const isLatinRun = /^[A-Za-z][A-Za-z0-9\s\-/+']{2,}[A-Za-z0-9]$/.test(part);
          if (isParenEn) {
            const inner = part.slice(1, -1);
            return (
              <span
                key={idx}
                dir="ltr"
                className="font-medical-en inline-block font-semibold text-[#0E7490] mx-1"
              >
                ({inner})
              </span>
            );
          }
          if (isLatinRun) {
            return (
              <span
                key={idx}
                dir="ltr"
                className="font-medical-en inline-block font-semibold text-[#0E7490] mx-0.5"
              >
                {part}
              </span>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </p>
    );
  };

  return <div className={className}>{paragraphs.map((p, i) => renderSegment(p, i))}</div>;
};
