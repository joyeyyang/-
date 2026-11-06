import React, { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import type { CustomerOrder } from '../services/customerOrderService';

interface DeleteCustomerOrderModalProps {
  order: CustomerOrder | null;
  onClose: () => void;
  onConfirmDelete: (id: string) => Promise<void>;
}

const statusLabel = (status: CustomerOrder['status']) =>
  status === 'pending' ? '待處理' : status === 'done' ? '已完成' : '已取消';

/**
 * 永久刪除自助點單條碼紀錄的確認對話框。
 * 只刪條碼紀錄本身；已結帳的關聯銷售訂單會保留在收支流水帳。
 */
export const DeleteCustomerOrderModal: React.FC<DeleteCustomerOrderModalProps> = ({
  order,
  onClose,
  onConfirmDelete,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!order) return null;

  const handleDelete = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirmDelete(order.id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '刪除條碼紀錄失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="w-4 h-4" />
            <h3 className="font-bold text-base">永久刪除條碼紀錄</h3>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-zinc-900 p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">
              {error}
            </div>
          )}

          {/* 即將刪除的內容 */}
          <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl text-xs space-y-1">
            <div className="flex justify-between font-bold text-zinc-900">
              <span>
                欲刪除條碼：<span className="font-mono tracking-widest">{order.code}</span>
              </span>
              <span className="font-mono tabular-nums text-sm">NT${order.totalAmount}</span>
            </div>
            <p className="text-stone-600">
              品項：{order.items.map((i) => `${i.productName}x${i.quantity}`).join('、')}
            </p>
            <p className="text-stone-400 text-[11px]">
              狀態：{statusLabel(order.status)} · 產生時間：
              {new Date(order.createdAt).toLocaleString('zh-TW')}
            </p>
          </div>

          {order.status === 'pending' && (
            <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 leading-relaxed">
              此條碼尚未結帳。刪除後，消費者畫面上的這組條碼將無法再掃描使用。
            </p>
          )}
          {order.status === 'done' && order.transactionId && (
            <p className="text-[11px] text-stone-500 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2.5 leading-relaxed">
              此條碼已結帳。刪除只會移除條碼紀錄，關聯的銷售訂單仍保留在收支流水帳。
            </p>
          )}

          <p className="text-[11px] text-stone-500">* 刪除後無法復原。</p>

          <div className="flex gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-3 border border-stone-200 rounded-xl text-stone-600 text-xs font-semibold hover:bg-stone-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isSubmitting}
              className="flex-1 py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors disabled:opacity-50"
            >
              {isSubmitting ? '刪除中...' : '確認永久刪除'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
