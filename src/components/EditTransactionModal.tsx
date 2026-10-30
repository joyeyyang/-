import React, { useState } from 'react';
import { Transaction, UserProfile, ProductItem } from '../types';
import { X, Plus, Minus, Trash2, AlertCircle } from 'lucide-react';

interface EditTransactionModalProps {
  transaction: Transaction | null;
  currentUser: UserProfile;
  products: ProductItem[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<Transaction>) => Promise<void>;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  transaction,
  currentUser,
  products,
  onClose,
  onSave,
}) => {
  if (!transaction) return null;

  const [items, setItems] = useState(transaction.items.map((i) => ({ ...i })));
  const [note, setNote] = useState(transaction.note || '');
  const [cashReceived, setCashReceived] = useState(transaction.cashReceived);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const changeGiven = Math.max(0, cashReceived - totalAmount);

  const handleUpdateQty = (index: number, delta: number) => {
    setItems((prev) => {
      const copy = [...prev];
      const newQty = copy[index].quantity + delta;
      if (newQty <= 0) {
        copy.splice(index, 1);
      } else {
        copy[index].quantity = newQty;
        copy[index].subtotal = copy[index].price * newQty;
      }
      return copy;
    });
  };

  const handleAddItem = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === productId);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx].quantity += 1;
        copy[idx].subtotal = copy[idx].price * copy[idx].quantity;
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          price: prod.price,
          quantity: 1,
          subtotal: prod.price,
        },
      ];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('訂單中至少必須包含一項商品');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSave(transaction.id, {
        items,
        totalAmount,
        cashReceived,
        changeGiven,
        note,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '儲存修改失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div>
            <h3 className="font-bold text-zinc-900 text-base">
              修改交易明細 <span className="font-mono text-xs text-stone-500">{transaction.orderNumber}</span>
            </h3>
            <p className="text-[11px] text-stone-500">
              原窗口：<span className="font-semibold text-zinc-800">{transaction.leaderName}</span> · 
              審計操作者：<span className="font-semibold text-zinc-900">{currentUser.name}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-zinc-900 p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto py-4 space-y-4">
          {error && (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-xl text-zinc-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-stone-700" />
              <span>{error}</span>
            </div>
          )}

          {/* Items list */}
          <div>
            <label className="block text-xs font-bold text-zinc-800 uppercase tracking-wider mb-2">
              訂單品項與數量
            </label>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <p className="text-xs text-stone-500 py-2">無品項，請點選下方商品加入</p>
              ) : (
                items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl border border-stone-200"
                  >
                    <div className="flex-1">
                      <p className="text-xs font-bold text-zinc-900">{item.productName}</p>
                      <p className="text-[10px] text-stone-500 font-mono">
                        單價 NT${item.price} · 小計 NT${item.subtotal}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(idx, -1)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100"
                      >
                        {item.quantity === 1 ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                      </button>
                      <span className="w-7 text-center font-bold text-xs text-zinc-900 font-mono tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(idx, 1)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Add more items */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">
              追加現有商品
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {products
                .filter((p) => p.isAvailable)
                .map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => handleAddItem(prod.id)}
                    className="px-2.5 py-1 text-xs font-medium bg-white hover:bg-stone-100 text-zinc-800 border border-stone-200 rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <span>{prod.name}</span>
                    <span className="font-mono font-bold text-zinc-900 tabular-nums">+${prod.price}</span>
                  </button>
                ))}
            </div>
          </div>

          {/* Cash & Change */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-100">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                修正實收金額 (NT$)
              </label>
              <input
                type="number"
                min="0"
                value={cashReceived}
                onChange={(e) => setCashReceived(Number(e.target.value))}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm font-bold text-zinc-900 focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 flex flex-col justify-center">
              <span className="text-[11px] text-stone-500">更新後應收</span>
              <span className="text-base font-bold text-zinc-900 font-mono tabular-nums">NT${totalAmount}</span>
              <span className="text-[10px] text-stone-500">
                應找零：NT${changeGiven}
              </span>
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              修改備註說明
            </label>
            <input
              type="text"
              placeholder="例如：補扣差額、更換水果碗規格"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-zinc-500"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex gap-2 pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-3 border border-stone-200 rounded-xl text-stone-600 text-xs font-semibold hover:bg-stone-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors disabled:opacity-50"
            >
              {isSubmitting ? '儲存中...' : '確認更新訂單'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
