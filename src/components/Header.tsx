import React, { useState } from 'react';
import { UserProfile, FinancialSummary } from '../types';
import { SYSTEM_USERS } from '../data/users';
import { ChevronDown, ShieldCheck, User, Check, ShoppingBag, LayoutDashboard } from 'lucide-react';
import { FruitBowlSvg } from './FruitBowlSvg';

interface HeaderProps {
  currentView: 'pos' | 'admin';
  onViewChange: (view: 'pos' | 'admin') => void;
  currentUser: UserProfile;
  onSwitchUser: (user: UserProfile) => void;
  summary: FinancialSummary;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  currentUser,
  onSwitchUser,
  summary,
}) => {
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200 shadow-2xs">
      {/* Mobile-first compact top bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Wordmark with SVG Minimalist Fruit Bowl */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-zinc-900 flex items-center justify-center text-white shadow-2xs">
            <FruitBowlSvg size={20} className="w-5 h-5 text-stone-100" />
          </div>
          <button
            onClick={() => onViewChange('pos')}
            className="text-left leading-none"
          >
            <span className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 hover:text-stone-600 transition-colors block">
              101 水果碗
            </span>
            <span className="text-[10px] text-stone-500 font-medium hidden sm:block tracking-widest uppercase">
              園遊會結帳系統
            </span>
          </button>
        </div>

        {/* 2 Core Navigation Views (Monochrome Minimalist Segmented Bar) */}
        <nav className="flex items-center p-1 bg-stone-100 rounded-xl">
          <button
            onClick={() => onViewChange('pos')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap min-h-[36px] ${
              currentView === 'pos'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>組長結帳</span>
          </button>
          <button
            onClick={() => onViewChange('admin')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap min-h-[36px] ${
              currentView === 'admin'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>管理員監看</span>
          </button>
        </nav>

        {/* User Switcher (Monochrome clean trigger) */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 transition-all text-xs font-medium text-stone-700 min-h-[36px]"
          >
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs ${currentUser.avatarColor}`}
            >
              {currentUser.role === 'admin' ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <User className="w-3.5 h-3.5" />
              )}
            </div>
            <span className="font-semibold text-zinc-900 text-xs hidden sm:inline">
              {currentUser.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
          </button>

          {/* User Switcher Dropdown */}
          {showUserDropdown && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-stone-200 p-2 z-50 animate-fade-in">
              <div className="px-3 py-2 border-b border-stone-100 mb-1">
                <p className="text-xs font-bold text-zinc-900">切換操作身份</p>
                <p className="text-[10px] text-stone-500">
                  組長專注收銀且僅能查閱流水帳；管理員具備監看權限。
                </p>
              </div>

              <div className="space-y-1">
                {SYSTEM_USERS.map((u) => {
                  const isSelected = u.id === currentUser.id;
                  return (
                    <button
                      key={u.id}
                      onClick={() => {
                        onSwitchUser(u);
                        setShowUserDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-colors min-h-[44px] ${
                        isSelected
                          ? 'bg-stone-100 text-zinc-900 font-bold'
                          : 'hover:bg-stone-50 text-stone-600'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${u.avatarColor}`}
                        >
                          {u.role === 'admin' ? (
                            <ShieldCheck className="w-4 h-4" />
                          ) : (
                            <User className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-bold leading-tight">{u.name}</p>
                          <p className="text-[10px] text-stone-500 leading-tight">{u.title}</p>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-zinc-900" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Real-time Ticker Ribbon (Monochrome Minimalist) */}
      <div className="bg-stone-100/70 border-t border-stone-200 py-1.5 px-3 sm:px-6 text-[11px] sm:text-xs text-stone-700 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="font-semibold text-zinc-800">全場即時總結:</span>
          <span>
            營業收入 <strong className="font-mono text-zinc-900 font-bold tabular-nums">NT${summary.totalRevenue}</strong>
          </span>
          <span aria-hidden="true" className="text-stone-300">·</span>
          <span>
            售出數量 <strong className="font-mono text-zinc-900 tabular-nums">{summary.totalBowlsSold}</strong> 份
          </span>
          <span aria-hidden="true" className="text-stone-300">·</span>
          <span>
            進貨支出 <strong className="font-mono text-zinc-600 tabular-nums">NT${summary.totalExpenses}</strong>
          </span>
          <span aria-hidden="true" className="text-stone-300">·</span>
          <span>
            目前淨利 <strong className="font-mono text-zinc-900 font-bold tabular-nums">NT${summary.netProfit}</strong>
          </span>
        </div>

        <div className="text-[10px] sm:text-xs text-stone-500 whitespace-nowrap shrink-0">
          <span>{currentUser.name}</span>
          <span className="text-stone-700 font-medium ml-1">
            {currentUser.role === 'admin' ? '[管理員]' : '[組長]'}
          </span>
        </div>
      </div>
    </header>
  );
};
