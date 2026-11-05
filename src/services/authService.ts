/**
 * 登入 / 人員資料存取。
 *
 * 帳號來源：Google 登入（Supabase Auth）。
 * 權限來源：public.staff 白名單（由管理員在 App 內輸入對方的 Google 帳號加入）。
 * 角色判定在資料庫層（RLS）執行，前端只是依角色決定顯示哪些畫面。
 */

import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { requireSupabase } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';

export interface StaffRow {
  id: string;
  email: string;
  auth_user_id: string | null;
  name: string;
  role: UserRole;
  title: string | null;
  window_no: string | null;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
}

export function mapStaffRow(row: StaffRow): UserProfile {
  return {
    id: row.id,
    authUserId: row.auth_user_id ?? undefined,
    email: row.email,
    name: row.name,
    role: row.role,
    title: row.title ?? (row.role === 'admin' ? '管理員' : '組長'),
    windowNo: row.window_no ?? undefined,
    avatarColor: row.avatar_color || 'bg-zinc-800 text-white',
    isActive: row.is_active,
  };
}

/** 以 Google 帳號登入（會導向 Google 登入頁，回到本頁後由 onAuthStateChange 接手） */
export async function signInWithGoogle(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw new Error(error.message);
}

/** Email + 密碼登入（備援，需設定 VITE_ENABLE_PASSWORD_LOGIN=true） */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw new Error(error.message);
}

export async function signOut(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getSession(): Promise<Session | null> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error(error.message);
  return data.session;
}

/** 登入狀態已失效（token 過期、帳號已不存在等），需要重新登入 */
export class SessionInvalidError extends Error {
  constructor(message = '登入狀態已失效，請重新登入') {
    super(message);
    this.name = 'SessionInvalidError';
  }
}

/**
 * 取得目前登入者在 staff 白名單中的資料。
 * - 已登入但不在白名單（或已停用）→ null（RLS 會回傳 0 筆）
 * - token 失效／帳號已不存在 → 丟出 SessionInvalidError（呼叫端應清除登入狀態）
 */
export async function fetchMyStaffProfile(): Promise<UserProfile | null> {
  const client = requireSupabase();

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !user) {
    throw new SessionInvalidError();
  }

  const { data, error } = await client
    .from('staff')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (error) throw new Error(`讀取人員資料失敗：${error.message}`);
  if (!data) return null;

  return mapStaffRow(data as StaffRow);
}

/** 訂閱登入狀態變化（登出、token 更新等） */
export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  const client = requireSupabase();
  const { data } = client.auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}
