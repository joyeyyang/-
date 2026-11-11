/**
 * 多店家點餐收銀系統 - 資料庫介面與存取服務 (Repository / Service Adapter)
 *
 * 依使用者需求：
 * 1. 資料庫介面保留於服務層 (IStoreService)，前端不展示資料庫細節。
 * 2. 初始狀態完全清空，不包含任何預設餐點與交易紀錄 (純淨空白資料庫)。
 *
 * 後端選擇：
 * - 設定了 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY → 使用 Supabase（跨裝置共用、即時同步）
 * - 未設定 → 自動退回 localStorage（單機離線備援）
 *
 * 多店家：
 * - 進入某家店的路由後，main.tsx 會先呼叫 configureStoreService(shop)，
 *   之後所有 storeService 操作都只作用在該店的資料上。
 */

import { Transaction } from '../types';
import { isSupabaseConfigured } from '../lib/supabase';
import { ShopInfo } from '../lib/shop';
import { IStoreService, SAMPLE_MENU } from './storeShared';
import { LocalStorageStoreService } from './localStoreService';
import { SupabaseStoreService } from './supabaseStoreService';
import { setCustomerOrderShopContext } from './customerOrderService';

export type { IStoreService };
export { SAMPLE_MENU, isSupabaseConfigured };

export type StoreService = IStoreService & {
  exportCSV(transactions: Transaction[]): string;
};

const notConfigured = (): never => {
  throw new Error('店家尚未設定：請先呼叫 configureStoreService()');
};

/**
 * 目前的資料存取服務（由 configureStoreService 設定）。
 * 初始為拋錯佔位，避免在店家解析完成前誤用。
 */
export let storeService: StoreService = new Proxy({} as StoreService, {
  get: (_target, prop) => {
    if (prop === 'exportCSV') return notConfigured;
    return notConfigured;
  },
});

/** 設定目前店家；之後所有資料操作都只作用在這家店 */
export function configureStoreService(shop: ShopInfo) {
  if (isSupabaseConfigured) {
    storeService = new SupabaseStoreService(shop.id);
    setCustomerOrderShopContext(shop);
  } else {
    storeService = new LocalStorageStoreService(shop.slug, shop.orderPrefix);
    setCustomerOrderShopContext(shop);
  }
}
