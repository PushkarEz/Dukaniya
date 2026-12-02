import React from 'react';
import { Info } from 'lucide-react';
import { Language } from '../types';
import { STRINGS } from '../i18n/strings';

export const DemoBanner: React.FC<{ language: Language; isDemo?: boolean }> = ({
  language,
  isDemo,
}) => {
  if (!isDemo) return null;
  return (
    <div className="bg-marigold-tint border-b border-marigold px-4 py-2 flex items-center gap-2 text-xs font-semibold text-ink">
      <Info className="w-4 h-4 shrink-0" />
      <span>{STRINGS[language].demoBanner}</span>
    </div>
  );
};