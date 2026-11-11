/**
 * 店家路由與目前店家狀態。
 *
 * 網址設計（兩種模式，未來可共存）：
 * 1. 路徑式（目前）：https://<host>/<店名代號> 與 /<店名代號>/order
 * 2. 子網域式（未來，需自有網域）：https://<店名代號>.<平台網域>
 *    只要設定 VITE_PLATFORM_DOMAIN，同一套 resolveRoute() 就會自動改用子網域判斷，
 *    不需要改程式。
 *
 * 相容舊網址：
 * - /order → 101 店的自助點餐頁
 * - /      → 平台首頁（101 店員登入後會自動導向自己的店）
 */

import { isSupabaseConfigured, requireSupabase } from './supabase';

export interface ShopInfo {
  id: string;
  slug: string;
  name: string;
  orderPrefix: string;
}

/** 平台第一家店（既有 101 水果碗） */
export const DEFAULT_SHOP_SLUG = '101';
export const DEFAULT_SHOP_NAME = '101水果碗任你吃啊';

export const PLATFORM_NAME = '點餐小舖';

/** 系統保留路徑，不可作為店家代號 */
const RESERVED_SLUGS = new Set(['new', 'order', 'api', 'admin', 'login', 'assets']);

export type RouteInfo =
  | { kind: 'landing' }
  | { kind: 'createShop' }
  | { kind: 'shopHome'; slug: string }
  | { kind: 'customerOrder'; slug: string };

/** 由網址判斷目前要顯示的頁面與店家 */
export function resolveRoute(): RouteInfo {
  const host = window.location.hostname.toLowerCase();
  const platformDomain = (import.meta.env.VITE_PLATFORM_DOMAIN ?? '')
    .trim()
    .toLowerCase();

  // 子網域模式（未來自有網域）：<店名代號>.<平台網域>
  let slugFromHost: string | null = null;
  if (platformDomain && host.endsWith(`.${platformDomain}`)) {
    const sub = host.slice(0, host.length - platformDomain.length - 1);
    slugFromHost = sub.split('.')[0] || null;
    if (slugFromHost === 'www') slugFromHost = null;
  }

  const segments = window.location.pathname
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try { return decodeURIComponent(s).toLowerCase(); } catch { return s.toLowerCase(); }
    });

  if (slugFromHost) {
    // 子網域模式：/<…>/order 是點餐頁，其餘是店內系統
    if (segments[0] === 'order') return { kind: 'customerOrder', slug: slugFromHost };
    return { kind: 'shopHome', slug: slugFromHost };
  }

  // 路徑模式
  const [first, second] = segments;
  if (!first) return { kind: 'landing' };
  if (first === 'order' && !second) {
    // 舊網址相容：/order → 101 店點餐頁
    return { kind: 'customerOrder', slug: DEFAULT_SHOP_SLUG };
  }
  if (first === 'new') return { kind: 'createShop' };
  if (second === 'order') return { kind: 'customerOrder', slug: first };
  return { kind: 'shopHome', slug: first };
}

/** 由店家代號取得店家資料（找不到回傳 null） */
export async function fetchShopBySlug(slug: string): Promise<ShopInfo | null> {
  if (!isSupabaseConfigured) {
    // 本機示範模式：沒有資料庫，用代號拼一個假店家
    if (RESERVED_SLUGS.has(slug)) return null;
    return {
      id: `local-${slug}`,
      slug,
      name: slug === DEFAULT_SHOP_SLUG ? DEFAULT_SHOP_NAME : slug,
      orderPrefix: slug === DEFAULT_SHOP_SLUG ? '#101-' : '#',
    };
  }

  const { data, error } = await requireSupabase().rpc('get_shop_by_slug', {
    p_slug: slug,
  });
  if (error) throw new Error(`讀取店家資料失敗：${error.message}`);
  if (!data) return null;

  const row = data as { id: string; slug: string; name: string; order_prefix: string };
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    orderPrefix: row.order_prefix,
  };
}

// ---------------------------------------------------------------------------
// 目前店家（bootstrap 時設定一次，給需要顯示店名的元件使用）
// ---------------------------------------------------------------------------

let currentShop: ShopInfo | null = null;

export function setCurrentShop(shop: ShopInfo | null) {
  currentShop = shop;
}

export function getCurrentShop(): ShopInfo | null {
  return currentShop;
}

/** 元件顯示用店名（未設定時維持原本的 101 品牌） */
export function getShopDisplayName(): string {
  return currentShop?.name ?? DEFAULT_SHOP_NAME;
}
