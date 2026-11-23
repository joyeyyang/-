import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CustomerOrderPage } from './pages/CustomerOrderPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { CreateShopPage } from './pages/CreateShopPage.tsx';
import { SiteFooter } from './components/SiteFooter.tsx';
import { configureStoreService } from './services/storeService.ts';
import {
  fetchShopBySlug,
  resolveRoute,
  setCurrentShop,
  type ShopInfo,
} from './lib/shop.ts';
import './index.css';

/**
 * 路由（純前端，依網址判斷；未來自有網域上線後自動支援子網域）：
 * - /                  → 平台首頁（建立店家、我的店家）
 * - /new               → 建立新店（需登入）
 * - /order             → 101 店的顧客自助點餐頁（舊網址相容）
 * - /<店名代號>        → 該店的店內收銀系統（需登入且在白名單）
 * - /<店名代號>/order  → 該店的顧客自助點餐頁（免登入）
 */

const root = createRoot(document.getElementById('root')!);

function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-stone-50 text-stone-500">
      <p className="text-xs">正在載入…</p>
    </div>
  );
}

function ShopNotFound({ slug }: { slug: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-stone-50 text-stone-900 px-4">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 text-center max-w-sm space-y-3">
        <p className="text-sm font-bold text-zinc-900">找不到「{slug}」這家店</p>
        <p className="text-[11px] text-stone-500 leading-relaxed">
          請確認網址是否正確；如果你是想開店的人，可以免費建立這個店名。
        </p>
        <div className="flex gap-2 justify-center">
          <a
            href="/"
            className="px-4 py-2 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            回首頁
          </a>
          <a
            href="/new"
            className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-zinc-800"
          >
            建立店家
          </a>
        </div>
      </div>
    </div>
  );
}

async function bootstrap() {
  const route = resolveRoute();
  document.title = '點餐小舖';

  if (route.kind === 'landing') {
    document.title = '點餐小舖';
    root.render(
      <StrictMode>
        <LandingPage />
        <SiteFooter />
      </StrictMode>
    );
    return;
  }

  if (route.kind === 'createShop') {
    document.title = '建立店家 | 點餐小舖';
    root.render(
      <StrictMode>
        <CreateShopPage />
        <SiteFooter />
      </StrictMode>
    );
    return;
  }

  // 需要店家的頁面：先解析店家，設定好資料服務再渲染
  root.render(
    <>
      <LoadingScreen />
      <SiteFooter />
    </>
  );

  let shop: ShopInfo | null = null;
  try {
    shop = await fetchShopBySlug(route.slug);
  } catch (err) {
    console.error('[bootstrap] 讀取店家失敗', err);
    root.render(
      <>
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-stone-50 px-4 text-center">
          <p className="text-sm font-semibold">暫時無法讀取店家，請稍後再試</p>
          <button className="rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white" onClick={() => window.location.reload()}>重新載入</button>
        </div>
        <SiteFooter />
      </>
    );
    return;
  }

  if (!shop) {
    document.title = '找不到店家 | 點餐小舖';
    root.render(
      <>
        <ShopNotFound slug={route.slug} />
        <SiteFooter />
      </>
    );
    return;
  }

  document.title = `${shop.name}園遊會結帳系統`;
  setCurrentShop(shop);
  configureStoreService(shop);

  root.render(
    <>
      {route.kind === 'customerOrder' ? (
        <>
          <CustomerOrderPage />
          {/* 點餐頁底部有固定購物車列，頁尾預留空間避免被遮住 */}
          <SiteFooter className="pb-28" />
        </>
      ) : (
        <>
          <App shop={shop} />
          <SiteFooter />
        </>
      )}
    </>
  );
}

void bootstrap();
