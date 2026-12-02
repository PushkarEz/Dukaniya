import React from 'react';
import { Home, Package, ShoppingBag, BookOpen } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Language } from '../types';
import { STRINGS } from '../i18n/strings';

export const BottomNav: React.FC<{ language: Language }> = ({ language }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const t = STRINGS[language];

  const tabs = [
    { path: '/owner', label: t.navHome, icon: Home },
    { path: '/owner/inventory', label: t.navInventory, icon: Package },
    { path: '/owner/orders', label: t.navOrders, icon: ShoppingBag },
    { path: '/owner/udhaar', label: t.navUdhaar, icon: BookOpen },
  ];

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-borderWarm z-30 flex">
      {tabs.map((tab) => {
        const active = pathname === tab.path;
        const Icon = tab.icon;
        return (
          <button
            key={tab.path}
            onClick={() => navigate(tab.path)}
            className={`flex-1 py-2.5 min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
              active ? 'text-brandGreen' : 'text-muted'
            }`}
          >
            <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};