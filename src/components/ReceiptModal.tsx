import React, { useEffect, useState } from 'react';
import { getShopDisplayName } from '../lib/shop';
import { createPortal } from 'react-dom';
import { Transaction } from '../types';
import { Printer, X, Check } from 'lucide-react';
import { FruitBowlSvg } from './FruitBowlSvg';

interface ReceiptModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ transaction, onClose }) => {
  // 收據以 Portal 掛到 body，列印時才能用 display:none 把整個 App 排除
  const [portalRoot] = useState(() => {
    const el = document.createElement('div');
    el.id = 'print-root';
    return el;
  });

  useEffect(() => {
    document.body.appendChild(portalRoot);
    return () => {
      document.body.removeChild(portalRoot);
    };
  }, [portalRoot]);

  if (!transaction) return null;

  const handlePrint = () => {
    const previousTitle = document.title;
    const stamp = new Date(transaction.timestamp)
      .toLocaleString('zh-TW', { hour12: false })
      .replace(/[\\/:]/g, '-');

    // 讓「另存為 PDF」的預設檔名可直接辨識
    document.title = `${transaction.orderNumber}_${stamp}`;
    const restore = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);

    try {
      window.print();
    } catch (err) {
      console.error('列印失敗', err);
      restore();
    }
  };

  const paymentLabel =
    transaction.paymentMethod === 'cash'
      ? '現金支付'
      : transaction.paymentMethod === 'voucher'
      ? '園遊會點券'
      : '行動支付';

  return createPortal(
    <div className="receipt-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div
        id="receipt-print-area"
        className="print-exact bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-stone-200 flex flex-col max-h-[90vh]"
      >
        {/* Header Icon */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-zinc-900 text-white flex items-center justify-center">
              <Check className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-zinc-900 text-base">結帳完成</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="關閉"
            className="no-print text-stone-400 hover:text-zinc-900 p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Content - Clean Monospace Paper Styling */}
        <div className="receipt-scroll overflow-y-auto py-4 space-y-3 font-mono text-xs">
          <div className="text-center pb-2 border-b border-dashed border-stone-300">
            <div className="w-8 h-8 mx-auto mb-1 text-zinc-900">
              <FruitBowlSvg size={32} className="w-8 h-8 mx-auto" />
            </div>
            <p className="font-bold text-sm text-zinc-900 font-sans tracking-wide">
              {getShopDisplayName()}
            </p>
            <p className="text-stone-500 font-sans text-[11px]">即時結帳收據聯</p>
            <p className="text-stone-400 mt-1 font-mono">單號：{transaction.orderNumber}</p>
            <p className="text-stone-400 font-mono">
              時間：
              {new Date(transaction.timestamp).toLocaleTimeString('zh-TW', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </p>
            <p className="text-stone-600 font-medium mt-0.5 font-sans">
              負責窗口：{transaction.leaderName}
            </p>
          </div>

          {/* Items */}
          <div className="space-y-1.5 py-1">
            {transaction.items.map((item, index) => (
              <div key={index} className="flex justify-between items-start text-stone-700">
                <div className="flex-1 pr-2">
                  <span className="font-medium font-sans text-zinc-900">{item.productName}</span>
                  <span className="text-stone-400 ml-1">x{item.quantity}</span>
                </div>
                <span className="tabular-nums font-bold text-zinc-900">NT${item.subtotal}</span>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="border-t border-dashed border-stone-300 pt-3 space-y-1">
            <div className="flex justify-between text-zinc-900 font-bold text-sm">
              <span>應收總計</span>
              <span className="tabular-nums font-mono text-base">NT${transaction.totalAmount}</span>
            </div>
            <div className="flex justify-between text-stone-500">
              <span>付款方式</span>
              <span>{paymentLabel}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>收取金額</span>
              <span className="tabular-nums">NT${transaction.cashReceived}</span>
            </div>
            <div className="flex justify-between text-zinc-900 font-bold">
              <span>找零金額</span>
              <span className="tabular-nums font-mono">NT${transaction.changeGiven}</span>
            </div>
            {transaction.note && (
              <div className="pt-1 text-stone-500 italic">
                <span>備註：{transaction.note}</span>
              </div>
            )}
          </div>

          <div className="text-center pt-2 text-[10px] text-stone-400 font-sans tracking-wider">
            謝謝光臨 · 祝您園遊會玩得愉快
          </div>
        </div>

        {/* Buttons */}
        <div className="no-print flex gap-2 pt-2 border-t border-stone-100">
          <button
            onClick={handlePrint}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 border border-stone-200 rounded-xl text-stone-700 text-xs font-semibold hover:bg-stone-50 transition-colors"
          >
            <Printer className="w-4 h-4" />
            列印明細
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs"
          >
            下一筆點單
          </button>
        </div>
      </div>
    </div>,
    portalRoot
  );
};
