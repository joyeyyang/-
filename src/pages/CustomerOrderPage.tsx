import React, { useEffect, useMemo, useState } from 'react';
import { getShopDisplayName } from '../lib/shop';
import {
  Loader2,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { ProductItem, ProductCategory } from '../types';
import { FruitBowlSvg } from '../components/FruitBowlSvg';
import { BarcodePanel } from '../components/BarcodePanel';
import { OrderTutorial, type TourStep } from '../components/OrderTutorial';
import {
  createCustomerOrder,
  listPublicMenu,
  type CustomerOrder,
} from '../services/customerOrderService';

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  bowl: '經典水果碗',
  addon: '特選加料',
  beverage: '冷飲良品',
  other: '其他',
};

interface DraftLine {
  product: ProductItem;
  quantity: number;
}

/**
 * 消費者自助點餐頁（公開，無需登入）。
 *
 * 流程：選品項 → 產生點單條碼 → 把畫面給工作人員掃描 → 現場付現。
 */
export const CustomerOrderPage: React.FC = () => {
  const [menu, setMenu] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<CustomerOrder | null>(null);

  const loadMenu = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setMenu(await listPublicMenu());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '無法載入菜單');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMenu();
  }, []);

  const totalAmount = useMemo(
    () => draft.reduce((sum, line) => sum + line.product.price * line.quantity, 0),
    [draft]
  );
  const totalItems = useMemo(
    () => draft.reduce((sum, line) => sum + line.quantity, 0),
    [draft]
  );

  const addItem = (product: ProductItem) => {
    setSubmitError(null);
    setDraft((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx === -1) return [...prev, { product, quantity: 1 }];
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
      return copy;
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setDraft((prev) => {
      const copy = [...prev];
      const idx = copy.findIndex((l) => l.product.id === productId);
      if (idx === -1) return prev;
      const next = copy[idx].quantity + delta;
      if (next <= 0) copy.splice(idx, 1);
      else copy[idx] = { ...copy[idx], quantity: next };
      return copy;
    });
  };

  const clearDraft = () => {
    setDraft([]);
    setSubmitError(null);
  };

  const handleSubmit = async () => {
    if (draft.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const order = await createCustomerOrder(
        draft.map((l) => ({ productId: l.product.id, quantity: l.quantity }))
      );
      setCreatedOrder(order);
      setDraft([]);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '產生條碼失敗，請再試一次');
    } finally {
      setSubmitting(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<ProductCategory, ProductItem[]>();
    menu.forEach((p) => {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    });
    return Array.from(map.entries());
  }, [menu]);

  const firstProductId = grouped[0]?.[1]?.[0]?.id;

  // 奶龍操作教學：點餐畫面與條碼畫面各自在進入時播一次（2026-11-07）
  const [showMenuTour, setShowMenuTour] = useState(false);
  const [showBarcodeTour, setShowBarcodeTour] = useState(false);

  useEffect(() => {
    if (menu.length === 0) return;
    try {
      if (!localStorage.getItem('tour_menu_v1')) setShowMenuTour(true);
    } catch {
      setShowMenuTour(true);
    }
  }, [menu.length]);

  useEffect(() => {
    if (!createdOrder) return;
    try {
      if (!localStorage.getItem('tour_barcode_v1')) setShowBarcodeTour(true);
    } catch {
      setShowBarcodeTour(true);
    }
  }, [createdOrder]);

  const menuTourSteps: TourStep[] = [
    { target: 'first-add', bubble: '點「加入」，把想吃的餐點放進清單。' },
    { target: 'first-card', bubble: '加入後，品項下方會出現 ＋／－，可以調整數量或移除。' },
    {
      target: 'cart-bar',
      bubble: '這裡固定顯示共幾件和總金額，確認品項與數量都對，再按「產生點單條碼」。',
    },
  ];

  const barcodeTourSteps: TourStep[] = [
    {
      target: 'barcode-panel',
      bubble: '點單完成！把這個條碼畫面拿給工作人員掃描，再用現金付款就可以了。',
    },
    {
      target: 'order-again',
      bubble: '想加點就按「再點一單」。如果條碼掃不到，把下方的代碼直接念給工作人員也可以。',
    },
  ];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans">
      <header className="bg-zinc-900 text-stone-100">
        <div className="max-w-3xl mx-auto px-4 py-5 flex items-center gap-3">
          <FruitBowlSvg size={44} className="w-11 h-11 rounded-2xl shrink-0" />
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-widest text-stone-400">{getShopDisplayName()}</p>
            <h1 className="text-lg font-bold tracking-tight text-white">自助點餐</h1>
          </div>
          <button
            onClick={() => setShowMenuTour(true)}
            className="shrink-0 rounded-full border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold text-stone-300 active:bg-zinc-800"
          >
            操作教學
          </button>
        </div>
        <div className="bg-zinc-800/60 border-t border-zinc-700/60">
          <div className="max-w-3xl mx-auto px-4 py-2.5 space-y-1.5">
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold text-stone-100">
              <li className="flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-stone-100 text-zinc-900 text-[10px] font-bold flex items-center justify-center">1</span>
                選品項
              </li>
              <li aria-hidden="true" className="text-stone-500">→</li>
              <li className="flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-stone-100 text-zinc-900 text-[10px] font-bold flex items-center justify-center">2</span>
                確認並產生條碼
              </li>
              <li aria-hidden="true" className="text-stone-500">→</li>
              <li className="flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-stone-100 text-zinc-900 text-[10px] font-bold flex items-center justify-center">3</span>
                給工作人員掃描付款
              </li>
            </ol>
            <p className="text-[11px] text-stone-300 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 shrink-0 text-stone-400" />
              <span>
                選好品項後會產生條碼，把畫面給工作人員掃描即可；現場以現金付款。
              </span>
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5 pb-36 space-y-6">
        {loading && (
          <div className="py-16 flex flex-col items-center gap-2 text-stone-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <p className="text-xs">正在載入菜單…</p>
          </div>
        )}

        {!loading && loadError && (
          <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-3">
            <AlertCircle className="w-5 h-5 text-stone-500 mx-auto" />
            <p className="text-xs text-stone-600">{loadError}</p>
            <button
              onClick={loadMenu}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重新載入
            </button>
          </div>
        )}

        {!loading && !loadError && menu.length === 0 && (
          <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center space-y-2">
            <ShoppingBag className="w-6 h-6 text-stone-400 mx-auto" />
            <p className="text-sm font-semibold text-zinc-900">目前尚未開放點餐</p>
            <p className="text-[11px] text-stone-500">請稍後再試，或直接向攤位工作人員點餐。</p>
          </div>
        )}

        {!loading &&
          !loadError &&
          grouped.map(([category, items]) => (
            <section key={category} className="space-y-2.5">
              <h2 className="text-xs font-bold text-stone-500 tracking-wider uppercase">
                {CATEGORY_LABELS[category] ?? category}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {items.map((product) => {
                  const line = draft.find((l) => l.product.id === product.id);
                  return (
                    <div
                      key={product.id}
                      {...(product.id === firstProductId ? { 'data-tour': 'first-card' } : {})}
                      className="bg-white rounded-2xl border border-stone-200 p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-900 leading-tight">
                            {product.name}
                          </p>
                          {product.description && (
                            <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                              {product.description}
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-bold font-mono text-zinc-900 tabular-nums shrink-0">
                          NT${product.price}
                        </span>
                      </div>

                      {line ? (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => changeQty(product.id, -1)}
                              aria-label={`減少 ${product.name}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-stone-200 text-stone-700 active:bg-stone-100"
                            >
                              {line.quantity === 1 ? (
                                <Trash2 className="w-3.5 h-3.5" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <span className="w-8 text-center text-sm font-bold font-mono tabular-nums">
                              {line.quantity}
                            </span>
                            <button
                              onClick={() => changeQty(product.id, 1)}
                              aria-label={`增加 ${product.name}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-stone-200 text-stone-700 active:bg-stone-100"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-semibold text-stone-600 font-mono tabular-nums">
                            NT${line.product.price * line.quantity}
                          </span>
                        </div>
                      ) : (
                        <button
                          onClick={() => addItem(product)}
                          {...(product.id === firstProductId ? { 'data-tour': 'first-add' } : {})}
                          className="w-full py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold active:bg-zinc-800 flex items-center justify-center gap-1.5 min-h-[38px]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          加入
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
      </main>

      {/* 底部購物車列（進頁即固定顯示，滑動不收起；0 件時產生按鈕禁用） */}
      <div
        className="anim-bar-slide-up fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 shadow-2xl"
        data-tour="cart-bar"
      >
        <div
          className="max-w-3xl mx-auto px-4 py-3 space-y-2"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
            {submitError && (
              <div className="flex items-center gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-100 rounded-xl px-2.5 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
            <p className="text-[10px] text-stone-400">
              {draft.length === 0
                ? '從上方菜單點「加入」選品項'
                : '確認品項與數量後，再按「產生點單條碼」'}
            </p>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-stone-500">
                  共 <span key={totalItems} className="anim-count-bump font-semibold">{totalItems}</span> 件
                </p>
                <p className="text-lg font-bold font-mono text-zinc-900 tabular-nums">
                  NT${totalAmount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={clearDraft}
                  disabled={draft.length === 0}
                  className="px-3 py-2.5 border border-stone-200 rounded-xl text-xs font-semibold text-stone-600 disabled:opacity-40"
                >
                  清空
                </button>
                <button
                  key={totalItems}
                  onClick={handleSubmit}
                  disabled={submitting || draft.length === 0}
                  className={`${draft.length > 0 ? 'anim-btn-glow ' : ''}px-4 py-2.5 bg-zinc-900 text-white rounded-xl text-xs font-bold disabled:opacity-50 min-h-[42px] flex items-center gap-1.5`}
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  產生點單條碼
                </button>
              </div>
            </div>
        </div>
      </div>

      {/* 產生完成的條碼畫面 */}
      {createdOrder && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto">
          <div className="max-w-md mx-auto px-4 py-6 space-y-5 text-center">
            <div className="space-y-1">
              <CheckCircle2 className="anim-pop-in w-7 h-7 text-emerald-600 mx-auto" />
              <h2 className="text-base font-bold text-zinc-900">點單完成，請將此畫面給工作人員掃描</h2>
              <p className="text-[11px] text-stone-500 leading-relaxed">
                工作人員掃描後會直接帶入你的品項，現場以現金付款即可。
              </p>
            </div>

            <div className="anim-fade-in-up" data-tour="barcode-panel" style={{ animationDelay: '0.15s' }}>
              <BarcodePanel code={createdOrder.code} />
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 text-left space-y-1.5">
              {createdOrder.items.map((item) => (
                <div key={item.productId} className="flex items-center justify-between text-xs">
                  <span className="text-stone-700">
                    {item.productName}
                    <span className="text-stone-400 font-mono"> ×{item.quantity}</span>
                  </span>
                  <span className="font-mono text-zinc-900 tabular-nums">NT${item.subtotal}</span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                <span className="text-xs font-bold text-zinc-900">合計</span>
                <span className="text-sm font-bold font-mono text-zinc-900 tabular-nums">
                  NT${createdOrder.totalAmount}
                </span>
              </div>
            </div>

            <button
              onClick={() => setCreatedOrder(null)}
              data-tour="order-again"
              className="w-full py-3 rounded-xl bg-zinc-900 text-white text-sm font-bold min-h-[44px]"
            >
              再點一單
            </button>
            <p className="text-[10px] text-stone-400 pb-4">
              若條碼掃不到，可直接告知工作人員代碼：{createdOrder.code}
            </p>
          </div>
          {showBarcodeTour && (
            <OrderTutorial
              steps={barcodeTourSteps}
              storageKey="tour_barcode_v1"
              onClose={() => setShowBarcodeTour(false)}
            />
          )}
        </div>
      )}

      {showMenuTour && !createdOrder && (
        <OrderTutorial
          steps={menuTourSteps}
          storageKey="tour_menu_v1"
          onClose={() => setShowMenuTour(false)}
        />
      )}

      <footer className="py-6 text-center text-[11px] text-stone-400">
        {getShopDisplayName()} · 自助點餐
      </footer>
    </div>
  );
};

