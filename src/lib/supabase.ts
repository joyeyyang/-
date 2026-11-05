import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase 用戶端（瀏覽器端）。
 *
 * 僅使用「可公開」的 publishable / anon key，切勿把 service_role / secret key 放進前端。
 * 未設定環境變數時回傳 null，storeService 會自動退回 localStorage 模式，
 * 方便在沒有 Supabase 專案時仍可本機開發。
 */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

/** 是否開放 Email/密碼登入（備援用；正式環境預設關閉） */
export const isPasswordLoginEnabled =
  import.meta.env.VITE_ENABLE_PASSWORD_LOGIN === 'true';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase 尚未設定：請在環境變數設定 VITE_SUPABASE_URL 與 VITE_SUPABASE_PUBLISHABLE_KEY'
    );
  }
  return supabase;
}
