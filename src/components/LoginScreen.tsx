import React, { useEffect, useState } from 'react';
import { Loader2, Mail, ShieldCheck, LogOut, RefreshCw, AlertCircle } from 'lucide-react';
import { FruitBowlSvg } from './FruitBowlSvg';
import { isPasswordLoginEnabled } from '../lib/supabase';
import { signInWithGoogle, signInWithPassword } from '../services/authService';
import type { AuthStatus } from '../hooks/useAuth';

interface LoginScreenProps {
  status: AuthStatus;
  pendingEmail: string | null;
  error: string | null;
  onRefresh: () => void;
  onSignOut: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  status,
  pendingEmail,
  error,
  onRefresh,
  onSignOut,
}) => {
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Google 登入失敗時，Supabase 會把錯誤放在網址參數
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const message =
      hash.get('error_description') ||
      query.get('error_description') ||
      hash.get('error') ||
      query.get('error');

    if (message) {
      setOauthError(decodeURIComponent(message.replace(/\+/g, ' ')));
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleGoogle = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Google 登入失敗');
      setBusy(false);
    }
  };

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      await signInWithPassword(email, password);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '登入失敗');
    } finally {
      setBusy(false);
    }
  };

  const isNotProvisioned = status === 'notProvisioned';
  const isLoading = status === 'loading';

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 font-sans">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-white rounded-3xl border border-stone-200 shadow-2xs p-6 sm:p-7 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 flex items-center justify-center text-white shadow-2xs">
              <FruitBowlSvg size={26} className="w-6 h-6 text-stone-100" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">101水果碗任你吃啊</h1>
            <p className="text-[11px] text-stone-500 tracking-widest uppercase">
              園遊會結帳系統
            </p>
          </div>

          {(oauthError || error || formError) && (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-xl text-zinc-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-stone-700" />
              <span className="leading-relaxed">{formError || error || oauthError}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-8 flex flex-col items-center gap-2 text-stone-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <p className="text-xs">正在確認登入狀態…</p>
            </div>
          ) : isNotProvisioned ? (
            <div className="space-y-4">
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl text-center space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-stone-600 mx-auto" />
                <p className="text-xs font-bold text-zinc-900">此帳號尚未開通</p>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  請把以下 Google 帳號提供給總召管理員，由他在「人員與權限」加入後即可使用。
                  若您先前已使用其他帳號登入過，請按下方「登出改用其他帳號」重新登入。
                </p>
                <p className="text-[11px] font-mono bg-white border border-stone-200 rounded-lg px-2 py-1.5 mt-1 break-all">
                  {pendingEmail || '（無法取得 email）'}
                </p>
              </div>

              <div className="space-y-2">
                <button
                  onClick={onRefresh}
                  className="w-full py-2.5 px-4 border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 min-h-[40px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>已加入？重新檢查</span>
                </button>
                <button
                  onClick={onSignOut}
                  className="w-full py-2.5 px-4 text-stone-500 hover:text-zinc-900 text-xs font-medium rounded-xl transition-colors flex items-center justify-center gap-1.5 min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>登出改用其他帳號</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                onClick={handleGoogle}
                disabled={busy}
                className="w-full py-3 px-4 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold rounded-xl transition-all shadow-2xs flex items-center justify-center gap-2 min-h-[44px]"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mail className="w-4 h-4" />
                )}
                <span>使用 Google 帳號登入</span>
              </button>

              <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                僅限已開通的工作人員。帳號由總召管理員於「人員與權限」新增。
              </p>

              {isPasswordLoginEnabled && (
                <form onSubmit={handlePassword} className="pt-3 border-t border-stone-100 space-y-2">
                  <p className="text-[11px] font-semibold text-stone-500">備援登入（Email / 密碼）</p>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="username"
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-zinc-500"
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="密碼"
                    autoComplete="current-password"
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={busy || !email || !password}
                    className="w-full py-2 px-4 border border-stone-300 hover:bg-stone-50 disabled:opacity-50 text-stone-700 text-xs font-semibold rounded-xl transition-colors min-h-[38px]"
                  >
                    以密碼登入
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="py-4 text-center text-[11px] text-stone-400">
        101水果碗任你吃啊 · 園遊會即時收銀與管理員監看系統
      </footer>
    </div>
  );
};
