import React, { useEffect, useState } from 'react';
import { Loader2, Store, AlertCircle, CheckCircle2, Copy, ArrowRight } from 'lucide-react';
import { FruitBowlSvg } from '../components/FruitBowlSvg';
import { isSupabaseConfigured, supabase, isPasswordLoginEnabled } from '../lib/supabase';
import { PLATFORM_NAME, type ShopInfo } from '../lib/shop';
import {
  createShop,
  signInWithGoogle,
  signInWithPassword,
  getCurrentEmail,
} from '../services/authService';

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;

/**
 * 建立新店（/new）。
 *
 * 任何登入使用者都可以免費開店：
 * 填店名與網址代號 → 後端 RPC create_shop 建立店家、
 * 建立者自動成為該店管理員 → 取得店內系統與顧客點餐頁兩個網址。
 */
export const CreateShopPage: React.FC = () => {
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ShopInfo | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseConfigured || !supabase) {
        if (!cancelled) setChecking(false);
        return;
      }
      const current = await getCurrentEmail().catch(() => null);
      if (!cancelled) {
        setEmail(current);
        setChecking(false);
      }
    })();
    const sub = supabase
      ? supabase.auth.onAuthStateChange(() => {
          setTimeout(async () => {
            setEmail(await getCurrentEmail().catch(() => null));
          }, 0);
        })
      : null;
    return () => {
      cancelled = true;
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google 登入失敗');
      setBusy(false);
    }
  };

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(loginEmail, loginPassword);
      setEmail(await getCurrentEmail());
    } catch (err) {
      setError(err instanceof Error ? err.message : '登入失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    if (!trimmedName) {
      setError('請輸入店名');
      return;
    }
    if (!SLUG_PATTERN.test(trimmedSlug)) {
      setError('網址代號格式錯誤：小寫英文、數字、連字號，1–32 字，開頭需為英文或數字');
      return;
    }
    setBusy(true);
    try {
      const shop = await createShop(trimmedName, trimmedSlug);
      setCreated(shop);
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立店家失敗，請再試一次');
    } finally {
      setBusy(false);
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

  const origin = window.location.origin;

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 font-sans">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm space-y-5">
          <div className="flex flex-col items-center text-center space-y-2">
            <FruitBowlSvg size={48} className="w-12 h-12 rounded-2xl shadow-2xs" />
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {created ? '店家建立完成' : '建立我的店家'}
            </h1>
            <p className="text-[11px] text-stone-500">{PLATFORM_NAME}</p>
          </div>

          {error && (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-xl text-zinc-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-stone-700" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {created ? (
            <div className="bg-white rounded-3xl border border-stone-200 p-6 space-y-4">
              <div className="text-center space-y-1">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-zinc-900">{created.name}</p>
                <p className="text-[11px] text-stone-500">你已經是這家店的管理員</p>
              </div>

              <div className="space-y-2 text-xs">
                <ShopLinkRow label="店內收銀系統" url={`${origin}/${created.slug}`} />
                <ShopLinkRow label="顧客自助點餐頁" url={`${origin}/${created.slug}/order`} />
              </div>

              <a
                href={`/${created.slug}`}
                className="w-full py-3 px-4 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-bold rounded-2xl transition-colors flex items-center justify-center gap-2 min-h-[44px]"
              >
                進入店內系統（先建立菜單）
                <ArrowRight className="w-4 h-4" />
              </a>
              <p className="text-[11px] text-stone-400 text-center leading-relaxed">
                提示：到「管理員監看 → 商品」新增品項，或一鍵帶入水果碗範本菜單。
              </p>
            </div>
          ) : !email ? (
            <div className="bg-white rounded-3xl border border-stone-200 p-6 space-y-4">
              <p className="text-xs text-stone-600 text-center leading-relaxed">
                開店前請先登入，店家會綁定在你的帳號下。
              </p>
              <button
                onClick={handleGoogle}
                disabled={busy}
                className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50 min-h-[40px]"
              >
                以 Google 登入
              </button>
              {isPasswordLoginEnabled && (
                <form onSubmit={handlePassword} className="space-y-2 pt-2 border-t border-stone-100">
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Email"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="密碼"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 px-4 border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-semibold rounded-xl transition-colors disabled:opacity-50"
                  >
                    以 Email 登入
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleCreate}
              className="bg-white rounded-3xl border border-stone-200 p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-600">店名</label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：三年二班園遊會攤位"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-600">網址代號</label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-stone-400 shrink-0">{origin}/</span>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="my-shop"
                    pattern="[a-z0-9][a-z0-9-]{0,31}"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-mono"
                  />
                </div>
                <p className="text-[10px] text-stone-400 leading-relaxed">
                  小寫英文、數字、連字號。之後顧客點餐網址會是 {origin}/代號/order
                </p>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-4 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-bold rounded-2xl transition-colors disabled:opacity-50 min-h-[44px] flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Store className="w-4 h-4" />}
                建立店家
              </button>
              <p className="text-[10px] text-stone-400 text-center">登入帳號:{email}</p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};

const ShopLinkRow: React.FC<{ label: string; url: string }> = ({ label, url }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 px-3 py-2">
      <div className="min-w-0">
        <p className="text-[10px] text-stone-400">{label}</p>
        <p className="font-mono text-[11px] text-zinc-900 truncate">{url}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(url).catch(() => undefined);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-stone-600 border border-stone-200 rounded-lg px-2 py-1 hover:bg-stone-50"
      >
        <Copy className="w-3 h-3" />
        {copied ? '已複製' : '複製'}
      </button>
    </div>
  );
};
