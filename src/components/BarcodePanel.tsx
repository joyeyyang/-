import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

interface BarcodePanelProps {
  /** 條碼內容（點單代碼，例如 C-7K4M2） */
  code: string;
}

/**
 * 同時顯示 QR Code（手機鏡頭可掃）與 Code128 條碼（條碼槍可掃），
 * 下方再放大顯示代碼文字，讓組長也可以用人工輸入。
 */
export const BarcodePanel: React.FC<BarcodePanelProps> = ({ code }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const barcodeRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    QRCode.toDataURL(code, {
      width: 260,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#18181b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => console.error('產生 QR Code 失敗', err));

    return () => {
      cancelled = true;
    };
  }, [code]);

  useEffect(() => {
    if (!barcodeRef.current) return;
    try {
      JsBarcode(barcodeRef.current, code, {
        format: 'CODE128',
        width: 2,
        height: 64,
        displayValue: false,
        margin: 0,
        background: '#ffffff',
        lineColor: '#18181b',
      });
    } catch (err) {
      console.error('產生條碼失敗', err);
    }
  }, [code]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="bg-white p-3 rounded-2xl border border-stone-200">
        {qrDataUrl ? (
          <img src={qrDataUrl} alt={`點單條碼 ${code}`} className="w-52 h-52 sm:w-60 sm:h-60" />
        ) : (
          <div className="w-52 h-52 sm:w-60 sm:h-60 animate-pulse bg-stone-100 rounded-xl" />
        )}
      </div>

      <div className="bg-white px-3 py-2 rounded-xl border border-stone-200 w-full overflow-hidden">
        <svg ref={barcodeRef} className="w-full h-16" />
      </div>

      <div className="text-center">
        <p className="text-[11px] text-stone-500">點單代碼</p>
        <p className="text-2xl font-mono font-bold tracking-[0.2em] text-zinc-900">{code}</p>
      </div>
    </div>
  );
};
