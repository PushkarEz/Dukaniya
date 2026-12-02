import React from 'react';
import { Settings, ArrowLeft } from 'lucide-react';
import { Language } from '../types';

interface HeaderProps {
  title: string;
  subtitle?: string;
  language: Language;
  onToggleLanguage: () => void;
  onBack?: () => void;
  onSettings?: () => void;
  green?: boolean;
  rightBadge?: string;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  language,
  onToggleLanguage,
  onBack,
  onSettings,
  green = false,
  rightBadge,
}) => {
  return (
    <header
      className={`sticky top-0 z-30 px-4 py-3 border-b ${
        green
          ? 'bg-brandGreen text-white border-brandGreen-dark'
          : 'bg-cream text-ink border-borderWarm'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Back"
              className={`tap-target flex items-center justify-center rounded-xl ${
                green ? 'hover:bg-brandGreen-dark' : 'hover:bg-borderWarm/50'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold leading-tight truncate">{title}</h1>
            {subtitle && (
              <p className={`text-xs truncate ${green ? 'text-white/90' : 'text-muted'}`}>
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightBadge && (
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-white text-brandGreen">
              {rightBadge}
            </span>
          )}
          <button
            onClick={onToggleLanguage}
            className={`tap-target px-3 py-1.5 rounded-xl text-sm font-bold border ${
              green
                ? 'bg-brandGreen-dark border-white/30 text-white'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {language === 'hi' ? 'हिं / EN' : 'EN / हिं'}
          </button>
          {onSettings && (
            <button
              onClick={onSettings}
              aria-label="Settings"
              className="tap-target flex items-center justify-center rounded-xl bg-white border border-borderWarm text-ink"
            >
              <Settings className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};