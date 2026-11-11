import React, { useState } from 'react';
import { getShopDisplayName } from '../lib/shop';
import { UserProfile, FinancialSummary } from '../types';
import {
  ChevronDown,
  ShieldCheck,
  User,
  Check,
  LayoutDashboard,
  LogOut,
  ShoppingBag,
} from 'lucide-react';
import { FruitBowlSvg } from './FruitBowlSvg';

interface HeaderProps {
  currentView: 'pos' | 'admin';
  onViewChange: (view: 'pos' | 'admin') => void;
  currentUser: UserProfile;
  summary: FinancialSummary;
  /** 本機示範模式：可切換操作身份 */
  onSwitchUser?: (user: UserProfile) => void;
  /** 本機示範模式：可切換的身份清單 */
  users?: UserProfile[];
  /** 登入模式：登出 */
  onSignOut?: () => void;
  /** 是否顯示「管理員監看」分頁 */
  canAccessAdmin?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  currentUser,
  summary,
  onSwitchUser,
  users,
  onSignOut,
  canAccessAdmin = true,
}) => {
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200 shadow-2xs">
      {/* Mobile-first compact top bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Wordmark with SVG Minimalist Fruit Bowl */}
        <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none">
          <FruitBowlSvg size={32} className="w-8 h-8 rounded-xl shadow-2xs" />
          <button
            onClick={() => onViewChange('pos')}
            className="text-left leading-none min-w-0"
          >
            <span className="text-xs sm:text-base font-bold tracking-tight text-zinc-900 hover:text-stone-600 transition-colors block truncate">
              {getShopDisplayName()}
            </span>
            <span className="text-[10px] text-stone-500 font-medium hidden sm:block tracking-widest uppercase">
              園遊會結帳系統
            </span>
          </button>
        </div>

        {/* 2 Core Navigation Views (Monochrome Minimalist Segmented Bar) */}
        <nav className="flex items-center p-1 bg-stone-100 rounded-xl shrink-0">
          <button
            onClick={() => onViewChange('pos')}
            className={`flex items-center gap-1.5 px-2 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap min-h-[36px] ${
              currentView === 'pos'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 hidden sm:block" />
            <span>組長結帳</span>
          </button>
          {canAccessAdmin && (
            <button
              onClick={() => onViewChange('admin')}
              className={`flex items-center gap-1.5 px-2 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap min-h-[36px] ${
                currentView === 'admin'
                  ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-zinc-900'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 hidden sm:block" />
              <span>管理員監看</span>
            </button>
          )}
        </nav>

        {/* Account / Identity menu */}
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

          {showUserDropdown && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-stone-200 p-2 z-50 animate-fade-in">
              {users && onSwitchUser ? (
                <>
                  <div className="px-3 py-2 border-b border-stone-100 mb-1">
                    <p className="text-xs font-bold text-zinc-900">切換操作身份</p>
                    <p className="text-[10px] text-stone-500">
                      本機示範模式（未連接 Supabase 登入）。
                    </p>
                  </div>

                  <div className="space-y-1">
                    {users.map((u) => {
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
                </>
              ) : (
                <>
                  <div className="px-3 py-2 border-b border-stone-100 mb-1 space-y-0.5">
                    <p className="text-xs font-bold text-zinc-900">{currentUser.name}</p>
                    {currentUser.email && (
                      <p className="text-[10px] text-stone-500 break-all">{currentUser.email}</p>
                    )}
                    <p className="text-[10px] text-stone-500">
                      {currentUser.role === 'admin' ? '管理員 · 全場審計與後台維護' : '組長 · 收銀（流水唯讀）'}
                    </p>
                  </div>

                  {onSignOut && (
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2 p-2 rounded-xl text-left text-stone-600 hover:bg-stone-50 transition-colors min-h-[44px]"
                    >
                      <LogOut className="w-4 h-4" />
                      <span className="text-xs font-semibold">登出</span>
                    </button>
                  )}
                </>
              )}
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
          {canAccessAdmin && (
            <>
              <span aria-hidden="true" className="text-stone-300">·</span>
              <span>
                進貨支出 <strong className="font-mono text-zinc-600 tabular-nums">NT${summary.totalExpenses}</strong>
              </span>
              <span aria-hidden="true" className="text-stone-300">·</span>
              <span>
                目前淨利 <strong className="font-mono text-zinc-900 font-bold tabular-nums">NT${summary.netProfit}</strong>
              </span>
            </>
          )}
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
