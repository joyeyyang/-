import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  fetchMyStaffProfile,
  SessionInvalidError,
  signOut as signOutRequest,
} from '../services/authService';
import { UserProfile } from '../types';

export type AuthStatus =
  | 'loading' // 正在確認登入狀態
  | 'signedOut' // 未登入
  | 'notProvisioned' // 已登入，但不在 staff 白名單（或已停用）
  | 'ready' // 已登入且已開通
  | 'error';

export interface AuthState {
  status: AuthStatus;
  profile: UserProfile | null;
  /** 已登入但未開通時，用來提示管理員加入的 email */
  pendingEmail: string | null;
  error: string | null;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useAuth(shopId?: string): AuthState {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setStatus('signedOut');
      return;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setProfile(null);
        setPendingEmail(null);
        setStatus('signedOut');
        return;
      }

      let staff: UserProfile | null;
      try {
        if (!shopId) {
          setProfile(null);
          setPendingEmail(null);
          setStatus('signedOut');
          return;
        }
        staff = await fetchMyStaffProfile(shopId);
      } catch (err) {
        if (err instanceof SessionInvalidError) {
          // 失效的舊 session：清掉並回到登入頁，避免誤顯示「尚未開通」
          await supabase.auth.signOut().catch(() => undefined);
          setProfile(null);
          setPendingEmail(null);
          setError('登入狀態已失效，請重新登入');
          setStatus('signedOut');
          return;
        }
        throw err;
      }

      if (!staff) {
        setProfile(null);
        setPendingEmail(session.user.email ?? null);
        setError(null);
        setStatus('notProvisioned');
        return;
      }

      setProfile(staff);
      setPendingEmail(null);
      setStatus('ready');
    } catch (err) {
      console.error('[useAuth] 載入登入狀態失敗', err);
      setError(err instanceof Error ? err.message : '無法確認登入狀態');
      setStatus('error');
    }
  }, [shopId]);

  useEffect(() => {
    load();

    if (!isSupabaseConfigured || !supabase) return;

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setPendingEmail(null);
        setStatus('signedOut');
        return;
      }

      // 避免在 callback 內直接呼叫其他 Supabase API（官方建議延後執行）
      setTimeout(() => {
        load();
      }, 0);
    });

    return () => data.subscription.unsubscribe();
  }, [load]);

  const signOut = useCallback(async () => {
    try {
      await signOutRequest();
    } finally {
      setProfile(null);
      setPendingEmail(null);
      setStatus('signedOut');
    }
  }, []);

  return { status, profile, pendingEmail, error, signOut, refresh: load };
}
