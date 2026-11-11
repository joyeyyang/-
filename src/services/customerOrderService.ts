/**
 * 消費者自助點餐服務。
 *
 * - 消費者端（未登入）：只能讀取公開菜單、透過 RPC 建立點單
 * - 工作人員端：可查詢待處理點單、以代碼查詢、標記完成
 *
 * 價格一律由資料庫依 products 現價重算，前端只是顯示。
 */

import { requireSupabase } from '../lib/supabase';
import type { ShopInfo } from '../lib/shop';
import { ProductItem, ProductCategory, TransactionItem } from '../types';

// ---------------------------------------------------------------------------
// 目前店家（由 configureStoreService 設定）；多店家隔離的關鍵。
// ---------------------------------------------------------------------------

let currentShop: ShopInfo | null = null;

export function setCustomerOrderShopContext(shop: ShopInfo) {
  currentShop = shop;
}

function requireShop(): ShopInfo {
  if (!currentShop) throw new Error('店家尚未設定');
  return currentShop;
}

export type CustomerOrderStatus = 'pending' | 'done' | 'cancelled';

export interface CustomerOrderRow {
  id: string;
  code: string;
  items: TransactionItem[];
  total_amount: number;
  item_count: number;
  note: string | null;
  status: CustomerOrderStatus;
  claimed_by: string | null;
  claimed_at: string | null;
  transaction_id: string | null;
  created_at: string;
}

export interface CustomerOrder {
  id: string;
  code: string;
  items: TransactionItem[];
  totalAmount: number;
  itemCount: number;
  note?: string;
  status: CustomerOrderStatus;
  createdBy?: string | null;
  transactionId?: string | null;
  createdAt: number;
}

export interface CustomerOrderDraftItem {
  productId: string;
  quantity: number;
}

const toOrder = (row: CustomerOrderRow): CustomerOrder => ({
  id: row.id,
  code: row.code,
  items: Array.isArray(row.items) ? row.items : [],
  totalAmount: row.total_amount,
  itemCount: row.item_count,
  note: row.note ?? undefined,
  status: row.status,
  createdBy: row.claimed_by ?? null,
  transactionId: row.transaction_id ?? null,
  createdAt: new Date(row.created_at).getTime(),
});

/** 公開菜單（消費者可讀，價格與品項由店家維護，僅上架品項） */
export async function listPublicMenu(): Promise<ProductItem[]> {
  const shop = requireShop();
  const { data, error } = await requireSupabase().rpc('get_public_menu', {
    p_slug: shop.slug,
  });

  if (error) throw new Error(`讀取菜單失敗：${error.message}`);

  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    price: row.price as number,
    category: row.category as ProductCategory,
    description: (row.description as string | null) ?? undefined,
    isAvailable: row.is_available as boolean,
    popular: (row.popular as boolean) ?? undefined,
  }));
}

/** 消費者建立點單（回傳條碼代碼） */
export async function createCustomerOrder(
  items: CustomerOrderDraftItem[],
  note?: string
): Promise<CustomerOrder> {
  const shop = requireShop();
  const { data, error } = await requireSupabase().rpc('create_customer_order_v2', {
    p_slug: shop.slug,
    p_items: items,
    p_note: note?.trim() || null,
  });

  if (error) throw new Error(error.message);

  const payload = data as {
    code: string;
    items: TransactionItem[];
    total_amount: number;
    item_count: number;
    created_at: string;
  };

  return {
    id: payload.code,
    code: payload.code,
    items: payload.items ?? [],
    totalAmount: payload.total_amount,
    itemCount: payload.item_count,
    note: note?.trim() || undefined,
    status: 'pending',
    createdAt: new Date(payload.created_at).getTime(),
  };
}

/** 待處理點單（工作人員） */
export async function listPendingCustomerOrders(): Promise<CustomerOrder[]> {
  const { data, error } = await requireSupabase()
    .from('customer_orders')
    .select('*')
    .eq('shop_id', requireShop().id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw new Error(`讀取自助點單失敗：${error.message}`);
  return ((data ?? []) as CustomerOrderRow[]).map(toOrder);
}

/** 以條碼代碼查詢（工作人員） */
export async function findCustomerOrderByCode(code: string): Promise<CustomerOrder | null> {
  const normalized = code.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) return null;

  const { data, error } = await requireSupabase()
    .from('customer_orders')
    .select('*')
    .eq('shop_id', requireShop().id)
    .eq('code', normalized)
    .maybeSingle();

  if (error) throw new Error(`查詢點單失敗：${error.message}`);
  return data ? toOrder(data as CustomerOrderRow) : null;
}

/** 標記點單已完成（結帳後呼叫） */
export async function completeCustomerOrder(
  id: string,
  transactionId: string | null,
  staffId: string
): Promise<void> {
  const { error } = await requireSupabase()
    .from('customer_orders')
    .update({
      status: 'done',
      transaction_id: transactionId,
      claimed_by: staffId,
      claimed_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) throw new Error(`更新點單狀態失敗：${error.message}`);
}

/** 全部自助點單（管理員條碼紀錄用；最新在前） */
export async function listAllCustomerOrders(limit = 100): Promise<CustomerOrder[]> {
  const { data, error } = await requireSupabase()
    .from('customer_orders')
    .select('*')
    .eq('shop_id', requireShop().id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`讀取條碼紀錄失敗：${error.message}`);
  return ((data ?? []) as CustomerOrderRow[]).map(toOrder);
}

/** 依關聯交易查自助點單（刪除訂單前的確認資訊） */
export async function listCustomerOrdersByTransaction(
  transactionId: string
): Promise<CustomerOrder[]> {
  const { data, error } = await requireSupabase()
    .from('customer_orders')
    .select('*')
    .eq('shop_id', requireShop().id)
    .eq('transaction_id', transactionId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`查詢關聯條碼失敗：${error.message}`);
  return ((data ?? []) as CustomerOrderRow[]).map(toOrder);
}

/** 永久刪除自助點單條碼紀錄（管理員；單列刪除，不影響關聯的銷售訂單） */
export async function deleteCustomerOrder(id: string): Promise<void> {
  const { error } = await requireSupabase().from('customer_orders').delete().eq('id', id);
  if (error) throw new Error(`刪除條碼紀錄失敗：${error.message}`);
}

/** 訂閱自助點單變化（工作人員端即時更新） */
export function subscribeCustomerOrders(callback: () => void): () => void {
  const client = requireSupabase();
  const channel = client
    .channel(`customer-orders-watch-${requireShop().id}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'customer_orders',
        filter: `shop_id=eq.${requireShop().id}`,
      },
      () => callback()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
