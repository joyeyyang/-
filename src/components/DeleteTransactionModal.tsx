import React, { useEffect, useState } from 'react';
import { Transaction } from '../types';
import { X, AlertTriangle, Loader2, QrCode } from 'lucide-react';
import { isSupabaseConfigured } from '../services/storeService';
import {
  listCustomerOrdersByTransaction,
  type CustomerOrder,
} from '../services/customerOrderService';

interface DeleteTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  onConfirmDelete: (id: string) => Promise<void>;
}

const orderStatusLabel = (status: CustomerOrder['status']) =>
  status === 'pending' ? '待處理' : status === 'done' ? '已完成' : '已取消';

/**
 * 永久刪除訂單的確認對話框。
 * 與「作廢」不同：刪除會把整筆紀錄（連同關聯的自助點單條碼）從資料庫移除，
 * 金額從營收與統計中消失，且不保留審計紀錄。
 */
export const DeleteTransactionModal: React.FC<DeleteTransactionModalProps> = ({
  transaction,
  onClose,
  onConfirmDelete,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linked, setLinked] = useState<CustomerOrder[] | null>(null);

  const transactionId = transaction?.id;

  useEffect(() => {
    setError(null);
    setIsSubmitting(false);
    if (!transactionId || !isSupabaseConfigured) {
      setLinked([]);
      return;
    }
    let cancelled = false;
    setLinked(null);
    listCustomerOrdersByTransaction(transactionId)
      .then((rows) => {
        if (!cancelled) setLinked(rows);
      })
      .catch(() => {
        if (!cancelled) setLinked([]);
      });
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  if (!transaction) return null;

  const handleDelete = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirmDelete(transaction.id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '刪除訂單失敗');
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
            <h3 className="font-bold text-base">永久刪除訂單</h3>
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
              <span>欲刪除單號：{transaction.orderNumber}</span>
              <span className="font-mono tabular-nums text-sm">
                NT${transaction.totalAmount}
              </span>
            </div>
            <p className="text-stone-600">
              品項：{transaction.items.map((i) => `${i.productName}x${i.quantity}`).join('、')}
            </p>
            <p className="text-stone-400 text-[11px]">
              經手人：{transaction.leaderName} · 時間：
              {new Date(transaction.timestamp).toLocaleString('zh-TW')} · 狀態：
              {transaction.status === 'completed' ? '已完成' : `已作廢（${transaction.voidReason || '退款'}）`}
            </p>
          </div>

          {/* 關聯的自助點單條碼 */}
          {isSupabaseConfigured && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs space-y-1.5">
              <p className="font-bold text-red-800 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5" />
                關聯的自助點單條碼
              </p>
              {linked === null ? (
                <p className="text-stone-500 flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  正在查詢關聯條碼…
                </p>
              ) : linked.length === 0 ? (
                <p className="text-stone-500">此訂單沒有關聯的自助點單條碼。</p>
              ) : (
                <>
                  {linked.map((order) => (
                    <p key={order.id} className="text-stone-700">
                      條碼 <span className="font-mono font-bold">{order.code}</span>（
                      {orderStatusLabel(order.status)}，共 {order.itemCount} 件 NT$
                      {order.totalAmount}）
                    </p>
                  ))}
                  <p className="text-red-700 font-semibold">
                    以上條碼紀錄會隨訂單一併刪除。
                  </p>
                </>
              )}
            </div>
          )}

          <p className="text-[11px] text-stone-500 leading-relaxed">
            * 刪除後此筆金額與品項會從營收、統計與報表中移除，且不保留任何紀錄，無法復原。
            只想保留紀錄並取消這筆交易，請改用「作廢」。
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
              type="button"
              onClick={handleDelete}
              disabled={isSubmitting || linked === null}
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
