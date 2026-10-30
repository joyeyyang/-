import React, { useState } from 'react';
import { Transaction, UserProfile } from '../types';
import { X, AlertTriangle } from 'lucide-react';

interface VoidTransactionModalProps {
  transaction: Transaction | null;
  currentUser: UserProfile;
  onClose: () => void;
  onConfirmVoid: (id: string, reason: string) => Promise<void>;
}

export const VoidTransactionModal: React.FC<VoidTransactionModalProps> = ({
  transaction,
  currentUser,
  onClose,
  onConfirmVoid,
}) => {
  if (!transaction) return null;

  const [reason, setReason] = useState('客人更換品項重開');
  const [customReason, setCustomReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const presetReasons = [
    '客人更換品項重開',
    '點錯商品金額',
    '客人取消不買了',
    '誤刷/重複送出',
    '其他原因',
  ];

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = reason === '其他原因' ? customReason.trim() || '其他原因' : reason;

    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirmVoid(transaction.id, finalReason);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '作廢訂單失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 text-zinc-900">
            <AlertTriangle className="w-4 h-4 text-stone-600" />
            <h3 className="font-bold text-zinc-900 text-base">作廢交易紀錄</h3>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-zinc-900 p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleVoid} className="py-4 space-y-4">
          {error && (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-xl text-zinc-800 text-xs">
              {error}
            </div>
          )}

          <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl text-xs space-y-1">
            <div className="flex justify-between font-bold text-zinc-900">
              <span>欲作廢單號：{transaction.orderNumber}</span>
              <span className="font-mono tabular-nums text-sm">NT${transaction.totalAmount}</span>
            </div>
            <p className="text-stone-600">
              品項：{transaction.items.map((i) => `${i.productName}x${i.quantity}`).join('、')}
            </p>
            <p className="text-stone-400 text-[11px]">
              經手人：{transaction.leaderName} · 時間：{new Date(transaction.timestamp).toLocaleTimeString('zh-TW')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-800 mb-2">請選擇作廢原因</label>
            <div className="space-y-1.5">
              {presetReasons.map((r) => (
                <label
                  key={r}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                    reason === r
                      ? 'border-zinc-900 bg-stone-100 text-zinc-900 font-bold'
                      : 'border-stone-200 hover:bg-stone-50 text-stone-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="voidReason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="text-zinc-900 focus:ring-zinc-900"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </div>

          {reason === '其他原因' && (
            <div>
              <input
                type="text"
                placeholder="請輸入具體原因..."
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl focus:outline-none focus:border-zinc-500"
              />
            </div>
          )}

          <p className="text-[11px] text-stone-400">
            * 作廢後該筆金額將自動從總營業額扣除，留存流水審計紀錄。
          </p>

          <div className="flex gap-2 pt-2 border-t border-stone-100">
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
              {isSubmitting ? '作廢中...' : '確認作廢退款'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
