/**
 * 101水果碗任你吃啊 園遊會結帳系統 - 資料庫介面與存取服務 (Repository / Service Adapter)
 *
 * 依使用者需求：
 * 1. 資料庫介面保留於服務層 (IStoreService)，前端不展示資料庫細節。
 * 2. 初始狀態完全清空，不包含任何預設餐點與交易紀錄 (純淨空白資料庫)。
 *
 * 後端選擇：
 * - 設定了 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY → 使用 Supabase（跨裝置共用、即時同步）
 * - 未設定 → 自動退回 localStorage（單機離線備援）
 */

import { Transaction } from '../types';
import { isSupabaseConfigured } from '../lib/supabase';
import { IStoreService, SAMPLE_MENU } from './storeShared';
import { LocalStorageStoreService } from './localStoreService';
import { SupabaseStoreService } from './supabaseStoreService';

export type { IStoreService };
export { SAMPLE_MENU, isSupabaseConfigured };

export type StoreService = IStoreService & {
  exportCSV(transactions: Transaction[]): string;
};

export const storeService: StoreService = isSupabaseConfigured
  ? new SupabaseStoreService()
  : new LocalStorageStoreService();

if (!isSupabaseConfigured) {
  console.warn(
    '[storeService] 未設定 Supabase 環境變數，目前使用 localStorage 模式（資料不會跨裝置同步）。'
  );
}
