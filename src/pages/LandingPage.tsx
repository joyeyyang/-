import React, { useEffect, useState } from 'react';
import { Loader2, Store, PlusCircle, ArrowRight, LogIn } from 'lucide-react';
import { FruitBowlSvg } from '../components/FruitBowlSvg';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEFAULT_SHOP_SLUG, PLATFORM_NAME } from '../lib/shop';
import { fetchMyShops, signInWithGoogle } from '../services/authService';
import type { ShopInfo } from '../lib/shop';
import type { UserRole } from '../types';

/**
 * 平台首頁（/）。
 *
 * - 任何人都可以從這裡建立屬於自己的店（免費）
 * - 已登入的店員會看到自己任職的店家；若只有一家，直接導向店內系統
 *   （101 的舊書籤「/」因此仍然會把店員帶回 101）
 */
export const LandingPage: React.FC = () => {
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [myShops, setMyShops] = useState<{ shop: ShopInfo; role: UserRole }[]>([]);

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const oauthError = query.get('error_description') || hash.get('error_description') || query.get('error') || hash.get('error');
    if (oauthError) setError(oauthError);
    (async () => {
      if (!isSupabaseConfigured || !supabase) {
        setChecking(false);
        return;
      }
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          if (!cancelled) setChecking(false);
          return;
        }
        setSignedIn(true);
        const returnPath = sessionStorage.getItem('shop-auth-return');
        sessionStorage.removeItem('shop-auth-return');
        if (returnPath && /^\/(?:new|[a-z0-9][a-z0-9-]{0,31})(?:\/order)?$/.test(returnPath)) {
          window.location.replace(returnPath);
          return;
        }
        const shops = await fetchMyShops();
        if (cancelled) return;
        setSignedIn(true);
        setMyShops(shops);
        // 只有一家店 → 直接進店（舊行為：開網址就進收銀系統）
        if (shops.length === 1) {
          window.location.replace(`/${shops[0].shop.slug}`);
          return;
        }
        setChecking(false);
      } catch {
        if (!cancelled) { setError('暫時無法讀取店家，請重新整理後再試'); setChecking(false); }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登入失敗，請再試一次');
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-stone-50 text-stone-500">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-xs">正在載入…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 font-sans">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <FruitBowlSvg size={56} className="w-14 h-14 rounded-2xl shadow-2xs" />
            <div className="space-y-1">
              <p className="text-[11px] font-semibold tracking-[0.35em] text-stone-400">作者</p>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 leading-tight">
                楊知頤、林中取
              </p>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900">{PLATFORM_NAME}</h1>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                免費的線上點餐與收銀系統：自己的菜單、自己的店員、顧客掃碼自助點餐。
              </p>
            </div>
          </div>

          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}

          {myShops.length > 0 && (
            <div className="bg-white rounded-3xl border border-stone-200 p-5 space-y-3">
              <h2 className="text-xs font-bold text-stone-500 tracking-wider uppercase">我的店家</h2>
              <div className="space-y-2">
                {myShops.map(({ shop, role }) => (
                  <a
                    key={shop.id}
                    href={`/${shop.slug}`}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 px-4 py-3 hover:bg-stone-50 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Store className="w-4 h-4 text-stone-500 shrink-0" />
                      <span className="text-sm font-semibold text-zinc-900 truncate">{shop.name}</span>
                      <span className="text-[10px] text-stone-400 shrink-0">
                        {role === 'admin' ? '管理員' : '組長'}
                      </span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-stone-200 p-5 space-y-3">
            <a
              href="/new"
              className="w-full py-3 px-4 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-bold rounded-2xl transition-colors flex items-center justify-center gap-2 min-h-[44px]"
            >
              <PlusCircle className="w-4 h-4" />
              建立我的店家
            </a>
            {!signedIn && (
              <button
                onClick={handleSignIn}
                className="w-full py-2.5 px-4 border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 min-h-[40px]"
              >
                <LogIn className="w-3.5 h-3.5" />
                已有店家？以 Google 登入
              </button>
            )}
            <p className="text-[11px] text-stone-400 text-center leading-relaxed">
              開店後會得到專屬網址（網址/店名代號），顧客點餐免登入。
            </p>
          </div>

          <p className="text-center text-[11px] text-stone-400">
            第一家店：
            <a href={`/${DEFAULT_SHOP_SLUG}/order`} className="underline hover:text-stone-600">
              101水果碗任你吃啊（點餐範例）
            </a>
          </p>
        </div>
      </main>
      <footer className="py-5 text-center text-[11px] text-stone-400">
        {PLATFORM_NAME} · 每一家店都有自己的點餐與收銀系統
      </footer>
    </div>
  );
};
