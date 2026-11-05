import React, { useState } from 'react';
import {
  ProductItem,
  CartItem,
  Transaction,
  UserProfile,
  PaymentMethod,
} from '../types';
import { sounds } from '../utils/audio';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Receipt,
  FileText,
  PackagePlus,
  ChevronUp,
  X,
  CreditCard,
  Banknote,
  Ticket,
  Check,
  AlertCircle,
  ScanLine,
} from 'lucide-react';
import { FruitBowlSvg } from './FruitBowlSvg';
import { CustomerOrderPanel } from './CustomerOrderPanel';
import {
  completeCustomerOrder,
  type CustomerOrder,
} from '../services/customerOrderService';

interface LeaderPOSProps {
  products: ProductItem[];
  currentUser: UserProfile;
  transactions: Transaction[];
  onAddTransaction: (
    tx: Omit<Transaction, 'id' | 'orderNumber' | 'timestamp'>
  ) => Promise<Transaction>;
  onViewReceipt: (tx: Transaction) => void;
  onGoToAdminProducts?: () => void;
}

export const LeaderPOS: React.FC<LeaderPOSProps> = ({
  products,
  currentUser,
  transactions,
  onAddTransaction,
  onViewReceipt,
  onGoToAdminProducts,
}) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [orderNote, setOrderNote] = useState<string>('');
  const [activeMobileView, setActiveMobileView] = useState<'pos' | 'history' | 'customer'>('pos');
  // 由「顧客自助單」帶入的點單（結帳後會標記為已完成）
  const [linkedCustomerOrder, setLinkedCustomerOrder] = useState<CustomerOrder | null>(null);
  const [showMobileCartModal, setShowMobileCartModal] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Cart Calculations
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const parsedCash = cashReceivedInput === '' ? totalAmount : Number(cashReceivedInput);
  const changeGiven = Math.max(0, parsedCash - totalAmount);
  const isCashInsufficient = paymentMethod === 'cash' && parsedCash < totalAmount;

  // Transactions belonging to this squad leader
  const myTransactions = transactions.filter((t) => t.leaderId === currentUser.id);
  const myCompletedTransactions = myTransactions.filter((t) => t.status === 'completed');
  const myTotalRevenue = myCompletedTransactions.reduce((sum, t) => sum + t.totalAmount, 0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  };

  const handleAddToCart = (product: ProductItem) => {
    sounds.playTap();
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx].quantity += 1;
        return copy;
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          price: product.price,
          quantity: 1,
          category: product.category,
        },
      ];
    });
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    sounds.playTap();
    setCart((prev) => {
      const copy = [...prev];
      const idx = copy.findIndex((i) => i.productId === productId);
      if (idx === -1) return prev;

      const newQty = copy[idx].quantity + delta;
      if (newQty <= 0) {
        copy.splice(idx, 1);
      } else {
        copy[idx].quantity = newQty;
      }
      return copy;
    });
  };

  const handleClearCart = () => {
    sounds.playTap();
    setCart([]);
    setCashReceivedInput('');
    setOrderNote('');
    setLinkedCustomerOrder(null);
  };

  /** 把顧客自助單帶入購物車並切回收銀檯 */
  const handleLoadCustomerOrder = (order: CustomerOrder) => {
    const nextCart: CartItem[] = order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      price: item.price,
      quantity: item.quantity,
      category: products.find((p) => p.id === item.productId)?.category ?? 'bowl',
    }));

    sounds.playTap();
    setCart(nextCart);
    setLinkedCustomerOrder(order);
    setCashReceivedInput('');
    setOrderNote(order.note ?? '');
    setActiveMobileView('pos');
    showToast(`已帶入顧客自助單 ${order.code}，收款後按確認出單即可`);
  };

  const handleQuickCash = (amount: number | 'exact') => {
    sounds.playTap();
    if (amount === 'exact') {
      setCashReceivedInput(totalAmount.toString());
    } else {
      setCashReceivedInput(amount.toString());
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (isCashInsufficient) {
      showToast('實收金額不足，請確認收取金額');
      return;
    }

    try {
      setIsSubmitting(true);
      const newTx = await onAddTransaction({
        leaderId: currentUser.id,
        leaderName: currentUser.name,
        items: cart.map((c) => ({
          productId: c.productId,
          productName: c.productName,
          price: c.price,
          quantity: c.quantity,
          subtotal: c.price * c.quantity,
        })),
        totalAmount,
        cashReceived: parsedCash,
        changeGiven,
        paymentMethod,
        note: orderNote.trim() || undefined,
        status: 'completed',
      });

      // 若這筆是由顧客自助單帶入，結帳後將該自助單標記完成
      if (linkedCustomerOrder) {
        try {
          await completeCustomerOrder(linkedCustomerOrder.id, newTx.id, currentUser.id);
        } catch (err) {
          console.error('標記顧客自助單狀態失敗', err);
        }
      }

      sounds.playSuccess();
      showToast(`結帳完成 [單號 ${newTx.orderNumber}] 應找零 NT$${changeGiven}`);
      handleClearCart();
      setShowMobileCartModal(false);
      onViewReceipt(newTx);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : '結帳發生錯誤，請重試');
    } finally {
      setIsSubmitting(false);
    }
  };

  const categories = [
    { id: 'all', label: '全部品項' },
    { id: 'bowl', label: '經典水果碗' },
    { id: 'addon', label: '特選加料' },
    { id: 'beverage', label: '冷飲良品' },
  ];

  const filteredProducts =
    selectedCategory === 'all'
      ? products
      : products.filter((p) => p.category === selectedCategory);

  return (
    <div className="space-y-4 pb-24 lg:pb-8 max-w-5xl mx-auto">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-16 left-4 right-4 z-50 bg-zinc-900 text-stone-100 text-xs font-medium px-4 py-3 rounded-2xl shadow-xl flex items-center justify-center gap-2 animate-fade-in border border-stone-700">
          <Check className="w-4 h-4 text-stone-300 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Literary Minimalist Banner with Vector SVG Art */}
      <div className="bg-zinc-900 text-stone-100 rounded-3xl p-5 sm:p-6 shadow-sm border border-zinc-800 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-stone-200">
              <FruitBowlSvg size={36} className="w-9 h-9 text-stone-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-400 bg-zinc-800 px-2 py-0.5 rounded">
                  收銀結帳檯
                </span>
                <span className="text-stone-500 text-xs">/ {currentUser.name}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                點單出餐
              </h1>
              <p className="text-xs text-stone-400 mt-0.5">
                觸控選取品項即可試算金額與找零，流水紀錄自動存查。
              </p>
            </div>
          </div>

          <div className="bg-zinc-800/80 rounded-2xl px-4 py-2.5 border border-zinc-700/80 shrink-0 text-right">
            <span className="text-[10px] text-stone-400 block font-medium">本窗口累計經手</span>
            <span className="text-xl font-bold font-mono text-stone-100 tabular-nums">
              NT${myTotalRevenue}
            </span>
            <span className="text-[10px] text-stone-500 block">
              已完成 {myCompletedTransactions.length} 筆交易
            </span>
          </div>
        </div>
      </div>

      {/* Segmented View Switcher for Mobile Ergonomics */}
      <div className="flex items-center justify-between gap-2 bg-white p-1 rounded-2xl border border-stone-200 shadow-2xs">
        <div className="flex items-center gap-1 flex-1">
          <button
            onClick={() => setActiveMobileView('pos')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-all min-h-[40px] ${
              activeMobileView === 'pos'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900 hover:bg-stone-50'
            }`}
          >
            點單收銀檯
          </button>
          <button
            onClick={() => setActiveMobileView('customer')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-all min-h-[40px] flex items-center justify-center gap-1 ${
              activeMobileView === 'customer'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900 hover:bg-stone-50'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>顧客自助單</span>
          </button>
          <button
            onClick={() => setActiveMobileView('history')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-all min-h-[40px] flex items-center justify-center gap-1 ${
              activeMobileView === 'history'
                ? 'bg-zinc-900 text-white shadow-2xs font-bold'
                : 'text-stone-600 hover:text-zinc-900 hover:bg-stone-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>流水清單 ({myTransactions.length})</span>
          </button>
        </div>
      </div>

      {/* VIEW C: CUSTOMER SELF-SERVICE ORDERS */}
      {activeMobileView === 'customer' && (
        <CustomerOrderPanel onLoadIntoCart={handleLoadCustomerOrder} />
      )}

      {/* VIEW A: CASHIER POS */}
      {activeMobileView === 'pos' && (
        <>
          {products.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-stone-200 text-center space-y-4 shadow-2xs my-4">
              <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center mx-auto border border-stone-200">
                <FruitBowlSvg size={32} className="w-8 h-8 text-stone-700" />
              </div>
              <h3 className="text-base font-bold text-zinc-900">
                目前攤位菜單尚未建立品項
              </h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto leading-relaxed">
                系統處於純淨初始狀態。請由管理員前往「管理員監看」後台新增第一個水果碗品項與售價，儲存後即時同步於此。
              </p>
              {onGoToAdminProducts && (
                <button
                  onClick={onGoToAdminProducts}
                  className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl shadow-2xs transition-colors"
                >
                  前往管理員監看新增品項
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Product Catalog Grid (Full width on mobile, 7 cols on lg) */}
              <div className="lg:col-span-7 space-y-3">
                {/* Category Pills (Monochrome Touch Strip) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        sounds.playTap();
                        setSelectedCategory(cat.id);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap min-h-[38px] shrink-0 ${
                        selectedCategory === cat.id
                          ? 'bg-zinc-900 text-white font-bold shadow-2xs'
                          : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* 2-Column Mobile Touch Products Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredProducts.map((product) => {
                    const inCartItem = cart.find((c) => c.productId === product.id);
                    const inCartQty = inCartItem?.quantity || 0;

                    return (
                      <div
                        key={product.id}
                        role="button"
                        tabIndex={product.isAvailable ? 0 : -1}
                        aria-disabled={!product.isAvailable}
                        onClick={() => {
                          if (product.isAvailable) handleAddToCart(product);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && product.isAvailable) handleAddToCart(product);
                        }}
                        className={`relative p-3.5 rounded-2xl text-left transition-all border flex flex-col justify-between min-h-[110px] sm:min-h-[120px] ${
                          !product.isAvailable
                            ? 'bg-stone-100 border-stone-200 opacity-50 cursor-not-allowed'
                            : inCartQty > 0
                            ? 'bg-stone-100/80 border-zinc-900 ring-1 ring-zinc-900 shadow-2xs'
                            : 'bg-white border-stone-200 shadow-2xs hover:border-zinc-400 active:scale-[0.98]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-bold text-xs sm:text-sm text-zinc-900 line-clamp-2 leading-tight">
                              {product.name}
                            </span>
                            {product.popular && (
                              <span className="shrink-0 text-[9px] font-semibold text-zinc-700 bg-stone-100 border border-stone-300 px-1 py-0.5 rounded">
                                推薦
                              </span>
                            )}
                          </div>
                          {product.description && (
                            <p className="text-[10px] text-stone-500 mt-1 line-clamp-1">
                              {product.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-end justify-between gap-1 mt-2 pt-2 border-t border-stone-100">
                          <span className="text-sm sm:text-base font-bold text-zinc-900 font-mono tabular-nums">
                            NT${product.price}
                          </span>

                          {!product.isAvailable ? (
                            <span className="text-[10px] font-semibold text-stone-400">售完</span>
                          ) : inCartQty > 0 ? (
                            /* 已在點單中：可直接在菜單上增減數量 */
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`減少 ${product.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateQty(product.id, -1);
                                }}
                                className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-stone-300 text-stone-700 active:bg-stone-100"
                              >
                                {inCartQty === 1 ? (
                                  <Trash2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Minus className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <span className="w-7 text-center text-sm font-bold font-mono tabular-nums text-zinc-900">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                aria-label={`增加 ${product.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddToCart(product);
                                }}
                                className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-900 text-white active:bg-zinc-800"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center">
                              <Plus className="w-3.5 h-3.5" />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Desktop / Tablet Cart Box (5 cols on lg) */}
              <div className="hidden lg:block lg:col-span-5 bg-white rounded-3xl p-5 border border-stone-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-zinc-800" />
                    <h2 className="font-bold text-zinc-900 text-sm">目前點單明細</h2>
                    <span className="text-xs font-mono bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md font-semibold">
                      {totalItemsCount} 樣
                    </span>
                  </div>
                  {cart.length > 0 && (
                    <button
                      onClick={handleClearCart}
                      className="text-xs text-stone-500 hover:text-zinc-900 font-medium flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      清空
                    </button>
                  )}
                </div>

                {/* Cart Items List */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {cart.length === 0 ? (
                    <div className="py-8 text-center text-stone-400 space-y-1">
                      <p className="text-xs font-medium">購物車目前為空</p>
                      <p className="text-[11px] text-stone-400">點擊品項即可加入清單</p>
                    </div>
                  ) : (
                    cart.map((item) => (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between p-2 bg-stone-50 rounded-xl border border-stone-100"
                      >
                        <div className="flex-1 pr-2">
                          <p className="text-xs font-bold text-zinc-800">{item.productName}</p>
                          <p className="text-[10px] text-stone-500 font-mono">
                            NT${item.price} × {item.quantity} = NT${item.price * item.quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleUpdateQty(item.productId, -1)}
                            className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-100"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-bold font-mono">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateQty(item.productId, 1)}
                            className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-100"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Note */}
                <input
                  type="text"
                  placeholder="備註 (如：少冰、特選淋醬、自備餐具)"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl text-zinc-900 focus:outline-none focus:border-zinc-500"
                />

                {/* Payment Selector */}
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'cash', label: '現金結帳' },
                    { id: 'voucher', label: '園遊券' },
                    { id: 'linepay', label: '行動支付' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setPaymentMethod(m.id as PaymentMethod)}
                      className={`py-2 text-xs font-semibold rounded-xl border text-center transition-all ${
                        paymentMethod === m.id
                          ? 'border-zinc-900 bg-zinc-900 text-white font-bold shadow-2xs'
                          : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Cash Quick Tenders */}
                {paymentMethod === 'cash' && (
                  <div className="space-y-2 pt-1 border-t border-stone-100">
                    <div className="grid grid-cols-4 gap-1">
                      <button
                        onClick={() => handleQuickCash('exact')}
                        className="py-1.5 text-xs font-semibold bg-stone-100 rounded-lg text-stone-800 hover:bg-stone-200"
                      >
                        剛好
                      </button>
                      {[100, 200, 500].map((amt) => (
                        <button
                          key={amt}
                          onClick={() => handleQuickCash(amt)}
                          className="py-1.5 text-xs font-semibold bg-white border border-stone-200 rounded-lg text-zinc-800 hover:bg-stone-50 font-mono"
                        >
                          ${amt}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <span className="text-[10px] text-stone-500 block">收取金額</span>
                        <input
                          type="number"
                          min="0"
                          value={cashReceivedInput}
                          onChange={(e) => setCashReceivedInput(e.target.value)}
                          placeholder={`${totalAmount}`}
                          className="w-full px-2.5 py-1.5 border border-stone-200 rounded-xl font-bold font-mono text-sm"
                        />
                      </div>
                      <div className="p-2 bg-stone-50 rounded-xl border border-stone-200">
                        <span className="text-[10px] text-stone-500 block">應找零</span>
                        <span className="text-base font-bold text-zinc-900 font-mono tabular-nums">
                          NT${changeGiven}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Total & CTA */}
                <div className="pt-2 border-t border-stone-100 space-y-2">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs font-semibold text-stone-600">應收總計</span>
                    <span className="text-2xl font-black text-zinc-900 font-mono tabular-nums">
                      NT${totalAmount}
                    </span>
                  </div>
                  <button
                    onClick={handleCheckout}
                    disabled={cart.length === 0 || isCashInsufficient || isSubmitting}
                    className="w-full py-3.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-2xl shadow-sm transition-all disabled:opacity-40"
                  >
                    {isSubmitting ? '出單中...' : `確認出單 (NT$${totalAmount})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MOBILE STICKY BOTTOM BAR (Trigger Bottom Sheet) */}
          {cart.length > 0 && (
            <div className="fixed bottom-0 left-0 right-0 p-3 bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-xl z-40 lg:hidden animate-fade-in">
              <div className="max-w-md mx-auto flex items-center gap-3">
                <button
                  onClick={() => setShowMobileCartModal(true)}
                  className="flex-1 flex items-center justify-between px-4 py-3 bg-zinc-900 text-white rounded-2xl shadow-md min-h-[48px]"
                >
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-stone-300" />
                    <span className="font-bold text-xs">{totalItemsCount} 樣品項</span>
                    <span className="text-stone-500 text-xs">·</span>
                    <span className="font-mono font-bold text-base text-white">
                      NT${totalAmount}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold text-stone-300">
                    <span>收銀結帳</span>
                    <ChevronUp className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* MOBILE CASHIER BOTTOM SHEET MODAL */}
          {showMobileCartModal && (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs lg:hidden animate-fade-in">
              <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 shadow-2xl flex flex-col max-h-[85vh] space-y-4">
                <div className="space-y-2">
                  <div className="w-10 h-1 bg-stone-300 rounded-full mx-auto"></div>
                  <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                    <h3 className="font-bold text-zinc-900 text-sm flex items-center gap-2">
                      <ShoppingCart className="w-4 h-4 text-zinc-800" />
                      結帳清單與收銀找零
                    </h3>
                    <button
                      onClick={() => setShowMobileCartModal(false)}
                      className="p-1.5 text-stone-400 hover:text-stone-600 rounded-full"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-48">
                  {cart.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl border border-stone-100"
                    >
                      <div className="flex-1 pr-2">
                        <p className="text-xs font-bold text-zinc-900">{item.productName}</p>
                        <p className="text-[10px] text-stone-500 font-mono">
                          NT${item.price} × {item.quantity} = NT${item.price * item.quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleUpdateQty(item.productId, -1)}
                          className="w-8 h-8 rounded-lg bg-white border border-stone-200 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5 text-stone-700" />
                        </button>
                        <span className="w-6 text-center font-bold text-xs font-mono">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => handleUpdateQty(item.productId, 1)}
                          className="w-8 h-8 rounded-lg bg-white border border-stone-200 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5 text-stone-700" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  placeholder="備註 (如：少冰、自備餐盒)"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl"
                />

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'cash', label: '現金結帳', icon: Banknote },
                    { id: 'voucher', label: '園遊券', icon: Ticket },
                    { id: 'linepay', label: '行動支付', icon: CreditCard },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setPaymentMethod(m.id as PaymentMethod)}
                      className={`py-2 text-xs font-semibold rounded-xl border text-center ${
                        paymentMethod === m.id
                          ? 'border-zinc-900 bg-zinc-900 text-white font-bold'
                          : 'border-stone-200 text-stone-600'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'cash' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        onClick={() => handleQuickCash('exact')}
                        className="py-1.5 text-xs font-semibold bg-stone-100 rounded-xl"
                      >
                        剛好
                      </button>
                      {[100, 200, 500].map((amt) => (
                        <button
                          key={amt}
                          onClick={() => handleQuickCash(amt)}
                          className="py-1.5 text-xs font-semibold bg-white border border-stone-200 rounded-xl text-zinc-900 font-mono"
                        >
                          ${amt}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-stone-500 block">收取金額</span>
                        <input
                          type="number"
                          min="0"
                          value={cashReceivedInput}
                          onChange={(e) => setCashReceivedInput(e.target.value)}
                          placeholder={`${totalAmount}`}
                          className="w-full px-3 py-2 border border-stone-200 rounded-xl font-bold font-mono text-base"
                        />
                      </div>
                      <div className="p-2 bg-stone-50 rounded-xl border border-stone-200 flex flex-col justify-center">
                        <span className="text-[10px] text-stone-500 block">應找零</span>
                        <span className="text-lg font-bold text-zinc-900 font-mono tabular-nums">
                          NT${changeGiven}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-stone-100">
                  <button
                    onClick={handleCheckout}
                    disabled={cart.length === 0 || isCashInsufficient || isSubmitting}
                    className="w-full py-3.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm rounded-2xl shadow-sm min-h-[48px] flex items-center justify-center gap-2"
                  >
                    <span>確認結帳出單 (NT${totalAmount})</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* VIEW B: SQUAD LEADER READ-ONLY TRANSACTION HISTORY */}
      {activeMobileView === 'history' && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-zinc-700" />
                本窗口經手交易流水紀錄（唯讀）
              </h2>
              <p className="text-[11px] text-stone-500">
                組長專注於收銀，如遇退款或品項更正，請聯繫管理員協助。
              </p>
            </div>
            <span className="text-xs font-mono bg-stone-100 px-2.5 py-1 rounded-xl text-stone-600 font-bold">
              共 {myTransactions.length} 筆
            </span>
          </div>

          {myTransactions.length === 0 ? (
            <div className="text-center py-12 text-stone-400 space-y-1">
              <p className="text-xs">目前尚無已完成的交易紀錄</p>
              <p className="text-[11px]">收銀出單後即時呈現。</p>
            </div>
          ) : (
            <div className="space-y-2">
              {myTransactions.map((tx) => {
                const isVoided = tx.status === 'voided';

                return (
                  <div
                    key={tx.id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isVoided
                        ? 'bg-stone-50 border-stone-200 opacity-60'
                        : 'bg-stone-50/60 border-stone-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-zinc-900">
                            {tx.orderNumber}
                          </span>
                          <span className="text-[10px] text-stone-400 font-mono">
                            {new Date(tx.timestamp).toLocaleTimeString('zh-TW', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isVoided && (
                            <span className="text-[9px] font-semibold text-stone-500 bg-stone-200 px-1.5 py-0.5 rounded">
                              已作廢
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-semibold text-zinc-800 mt-1 leading-snug">
                          {tx.items.map((i) => `${i.productName} ×${i.quantity}`).join('、')}
                        </p>
                        {tx.note && (
                          <p className="text-[10px] text-stone-500 mt-0.5">備註：{tx.note}</p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-sm text-zinc-900 block tabular-nums">
                          NT${tx.totalAmount}
                        </span>
                        <span className="text-[10px] text-stone-400">
                          {tx.paymentMethod === 'cash'
                            ? '現金'
                            : tx.paymentMethod === 'voucher'
                            ? '園遊券'
                            : 'LinePay'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-stone-200 flex items-center justify-between">
                      <span className="text-[10px] text-stone-500">
                        經手人：{tx.leaderName}
                      </span>
                      <button
                        onClick={() => onViewReceipt(tx)}
                        className="px-2.5 py-1 text-xs font-semibold text-zinc-800 bg-white hover:bg-stone-100 rounded-lg border border-stone-200 transition-colors flex items-center gap-1 shadow-2xs min-h-[32px]"
                      >
                        <Receipt className="w-3.5 h-3.5 text-stone-600" />
                        <span>查閱收據</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
