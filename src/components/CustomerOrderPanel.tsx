import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanLine,
  Search,
  RefreshCw,
  Camera,
  X,
  ClipboardList,
  ArrowRight,
  Loader2,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  findCustomerOrderByCode,
  listPendingCustomerOrders,
  subscribeCustomerOrders,
  type CustomerOrder,
} from '../services/customerOrderService';

interface CustomerOrderPanelProps {
  /** 把消費者點單帶入收銀檯購物車 */
  onLoadIntoCart: (order: CustomerOrder) => void;
}

const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });

/**
 * 組長端的「顧客自助單」面板：
 * 可用條碼槍／手動輸入代碼、鏡頭掃 QR，或直接從待處理清單點選。
 */
export const CustomerOrderPanel: React.FC<CustomerOrderPanelProps> = ({ onLoadIntoCart }) => {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState('');
  const [selected, setSelected] = useState<CustomerOrder | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [scanning, setScanning] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const showMessage = (type: 'ok' | 'err', text: string) => {
    setMessage({ type, text });
    window.setTimeout(() => setMessage(null), 3500);
  };

  const load = useCallback(async () => {
    try {
      setOrders(await listPendingCustomerOrders());
    } catch (err) {
      showMessage('err', err instanceof Error ? err.message : '讀取自助點單失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const unsubscribe = subscribeCustomerOrders(() => {
      void load();
    });
    return () => {
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  // 條碼槍輸入：掃描後會自動帶 Enter
  const handleLookup = useCallback(
    async (raw: string) => {
      const code = raw.trim().toUpperCase();
      if (!code) return;

      setSearching(true);
      try {
        const order = await findCustomerOrderByCode(code);
        if (!order) {
          setSelected(null);
          showMessage('err', `找不到點單「${code}」，請確認代碼或請消費者重新產生`);
          return;
        }
        if (order.status !== 'pending') {
          setSelected(null);
          showMessage('err', `點單「${code}」已處理過（${order.status === 'done' ? '已完成' : '已取消'}）`);
          return;
        }
        setSelected(order);
        setCodeInput('');
        showMessage('ok', `已載入點單 ${order.code}（NT$${order.totalAmount}）`);
      } catch (err) {
        showMessage('err', err instanceof Error ? err.message : '查詢失敗');
      } finally {
        setSearching(false);
      }
    },
    []
  );

  const stopCameraScan = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setScanning(false);
  }, []);

  /**
   * 鏡頭掃描：使用 ZXing 解碼（支援 QR Code / Code128）。
   * 桌機 Chrome（macOS）沒有內建 BarcodeDetector，因此不用它。
   * 影片元素只在 scanning 為 true 時才存在，所以綁定鏡頭必須放在 effect 裡。
   */
  useEffect(() => {
    if (!scanning) return;

    let cancelled = false;

    const hints = new Map<DecodeHintType, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.CODE_128,
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);

    const reader = new BrowserMultiFormatReader(hints);

    const start = async () => {
      if (!videoRef.current) return;
      try {
        const controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoRef.current,
          (result) => {
            if (result) {
              stopCameraScan();
              void handleLookup(result.getText());
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
      } catch (err) {
        if (cancelled) return;
        stopCameraScan();

        const name = (err as { name?: string } | null)?.name;
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          showMessage('err', '鏡頭權限被拒絕，請在瀏覽器網址列允許「相機」後再試一次');
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          showMessage('err', '找不到可用的鏡頭裝置，請改用條碼槍或手動輸入');
        } else {
          console.error('鏡頭掃描啟動失敗', err);
          showMessage('err', '無法開啟鏡頭，請改用條碼槍或手動輸入代碼');
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [scanning, handleLookup, stopCameraScan]);

  return (
    <div className="space-y-3">
      {/* 掃描／輸入 */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900">掃描顧客自助單</h2>
          <p className="text-[11px] text-stone-500">
            用條碼槍掃描、輸入代碼後按 Enter，或開啟鏡頭掃 QR Code。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <ScanLine className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLookup(codeInput);
                }
              }}
              placeholder="C-XXXXX"
              autoComplete="off"
              className="w-full pl-9 pr-3 py-2.5 border border-stone-200 rounded-xl text-sm font-mono tracking-widest text-zinc-900 focus:outline-none focus:border-zinc-500 min-h-[44px]"
            />
          </div>
          <button
            onClick={() => void handleLookup(codeInput)}
            disabled={searching || !codeInput.trim()}
            className="px-3.5 py-2.5 bg-zinc-900 text-white rounded-xl text-xs font-bold disabled:opacity-50 min-h-[44px] flex items-center gap-1.5"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            查詢
          </button>
          <button
            onClick={() => (scanning ? stopCameraScan() : setScanning(true))}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border min-h-[44px] flex items-center gap-1.5 ${
              scanning
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'border-stone-300 text-stone-700 hover:bg-stone-50'
            }`}
          >
            {scanning ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {scanning ? '停止' : '鏡頭掃描'}
          </button>
        </div>

        {scanning && (
          <div className="rounded-2xl overflow-hidden border border-stone-200 bg-black">
            <video ref={videoRef} className="w-full h-52 object-cover" muted playsInline />
          </div>
        )}

        {message && (
          <div
            className={`flex items-center gap-1.5 text-[11px] rounded-xl px-2.5 py-2 border ${
              message.type === 'ok'
                ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                : 'bg-red-50 border-red-100 text-red-700'
            }`}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      {/* 選取的點單 */}
      {selected && (
        <div className="bg-white rounded-2xl border-2 border-zinc-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] text-stone-500">顧客自助單</p>
              <p className="text-lg font-mono font-bold tracking-widest text-zinc-900">
                {selected.code}
              </p>
            </div>
            <button
              onClick={() => setSelected(null)}
              className="text-stone-400 hover:text-zinc-900 p-1"
              aria-label="關閉"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5 border-t border-stone-100 pt-2.5">
            {selected.items.map((item) => (
              <div key={item.productId} className="flex items-center justify-between text-xs">
                <span className="text-stone-700">
                  {item.productName}
                  <span className="text-stone-400 font-mono"> ×{item.quantity}</span>
                </span>
                <span className="font-mono text-zinc-900 tabular-nums">NT${item.subtotal}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-stone-200">
            <span className="text-xs font-bold text-zinc-900">應收合計</span>
            <span className="text-base font-bold font-mono text-zinc-900 tabular-nums">
              NT${selected.totalAmount}
            </span>
          </div>

          <button
            onClick={() => {
              onLoadIntoCart(selected);
              setSelected(null);
            }}
            className="w-full py-3 bg-zinc-900 text-white rounded-xl text-sm font-bold min-h-[44px] flex items-center justify-center gap-2"
          >
            <span>帶入點單並結帳</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 待處理清單 */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4 text-stone-500" />
            <h2 className="text-sm font-bold text-zinc-900">
              待處理自助單（{orders.length}）
            </h2>
          </div>
          <button
            onClick={() => void load()}
            className="flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-zinc-900 px-2 py-1.5 rounded-lg border border-stone-200"
          >
            <RefreshCw className="w-3 h-3" />
            重新整理
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex justify-center text-stone-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <div className="py-8 text-center space-y-1">
            <p className="text-xs text-stone-500">目前沒有待處理的自助單</p>
            <p className="text-[11px] text-stone-400">
              消費者於自助點餐頁產生條碼後，會即時出現在這裡。
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => (
              <button
                key={order.id}
                onClick={() => {
                  setSelected(order);
                  setMessage(null);
                }}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selected?.id === order.id
                    ? 'border-zinc-900 bg-stone-50'
                    : 'border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm tracking-widest text-zinc-900">
                    {order.code}
                  </span>
                  <span className="text-sm font-bold font-mono text-zinc-900 tabular-nums">
                    NT${order.totalAmount}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <p className="text-[11px] text-stone-500 truncate pr-2">
                    {order.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                  </p>
                  <span className="text-[10px] text-stone-400 flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3" />
                    {formatTime(order.createdAt)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
