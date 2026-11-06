import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import nailongPointUp from '../assets/images/nailong_point_up.png';
import nailongPointDown from '../assets/images/nailong_point_down.png';

/**
 * 自助點餐頁的奶龍操作教學（2026-11-07）。
 *
 * - 進入畫面時播放一次（localStorage 記住，可從「操作教學」重看）
 * - 奶龍從螢幕右緣探出、指向目標；背景調暗、目標聚光
 * - 不代按加入、不代送單；只指向頁面上實際存在的元素，不偽造按鈕
 * - 系統設「減少動態效果」時停用進場動畫
 */

export interface TourStep {
  /** 要聚光的元素 data-tour 值；省略則整體調暗、僅顯示說明 */
  target?: string;
  /** 對話框文字 */
  bubble: string;
  /** 無 target 時奶龍位置（有 target 時一律跟在目標旁） */
  mascotAnchor?: 'bottom' | 'center';
}

interface OrderTutorialProps {
  steps: TourStep[];
  storageKey: string;
  onClose: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SPOTLIGHT_PAD = 6;

export const OrderTutorial: React.FC<OrderTutorialProps> = ({ steps, storageKey, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = steps[stepIdx];
  const isLast = stepIdx === steps.length - 1;

  const measure = useCallback(() => {
    if (!step?.target) {
      setRect(null);
      return;
    }
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step?.target]);

  useEffect(() => {
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const finish = () => {
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      /* 私密模式等無法寫入時，下次進頁仍會出現教學 */
    }
    onClose();
  };

  if (!step) return null;

  // 對話框位置：優先放目標下方，空間不夠放上方；無目標時置中下緣
  const viewportH = window.innerHeight;
  let bubbleStyle: React.CSSProperties;
  let bubbleBelowTarget = false;
  if (rect) {
    const belowTop = rect.top + rect.height + SPOTLIGHT_PAD + 12;
    bubbleBelowTarget = belowTop + 170 < viewportH;
    bubbleStyle = bubbleBelowTarget
      ? { top: belowTop, left: 16, right: 16 }
      : { bottom: viewportH - rect.top + SPOTLIGHT_PAD + 12, left: 16, right: 16 };
  } else {
    bubbleStyle =
      step.mascotAnchor === 'center'
        ? { top: '38%', left: 16, right: 16 }
        : { bottom: 96, left: 16, right: 16 };
  }

  // 奶龍指向實際目標：目標在對話框上方用「指斜上」素材並貼在對話框右上角；
  // 目標在下方（或無目標、指向將出現的底部列）用「指斜下」素材貼右下角
  const pointUp = bubbleBelowTarget;
  const mascotSrc = pointUp ? nailongPointUp : nailongPointDown;
  const mascotCls = pointUp
    ? 'anim-peek-in absolute -right-3 -top-14 w-24 select-none drop-shadow-lg'
    : 'anim-peek-in absolute -right-3 -bottom-10 w-24 select-none drop-shadow-lg';

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" role="dialog" aria-label="操作教學">
      {/* 調暗背景：有目標用聚光（挖洞），無目標整體調暗；皆不擋點擊 */}
      {rect ? (
        <div
          className="anim-spotlight-pulse absolute rounded-2xl ring-2 ring-amber-300 pointer-events-none"
          style={{
            top: rect.top - SPOTLIGHT_PAD,
            left: rect.left - SPOTLIGHT_PAD,
            width: rect.width + SPOTLIGHT_PAD * 2,
            height: rect.height + SPOTLIGHT_PAD * 2,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/45 pointer-events-none" />
      )}

      {/* 略過 */}
      <button
        onClick={finish}
        className="absolute top-4 right-4 z-10 flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-stone-600 shadow pointer-events-auto"
      >
        <X className="w-3.5 h-3.5" />
        略過教學
      </button>

      {/* 奶龍＋對話框 */}
      <div className="absolute pointer-events-none" style={bubbleStyle}>
        <div key={stepIdx} className="anim-bubble-pop relative">
          <div className="rounded-2xl bg-white p-3.5 pr-24 shadow-xl border border-stone-200">
            <p className="text-[13px] leading-relaxed text-zinc-900 font-medium">{step.bubble}</p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[10px] text-stone-400">
                {stepIdx + 1} / {steps.length}
              </span>
              <div className="flex items-center gap-2 pointer-events-auto">
                {stepIdx > 0 && (
                  <button
                    onClick={() => setStepIdx(stepIdx - 1)}
                    className="px-3 py-1.5 text-[11px] font-semibold text-stone-500"
                  >
                    上一步
                  </button>
                )}
                <button
                  onClick={() => (isLast ? finish() : setStepIdx(stepIdx + 1))}
                  className="px-4 py-1.5 rounded-full bg-zinc-900 text-white text-[11px] font-bold min-h-[32px]"
                >
                  {isLast ? '知道了' : '下一步'}
                </button>
              </div>
            </div>
          </div>
          {/* 奶龍從右緣探出，手指朝向聚光目標 */}
          <img
            src={mascotSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={mascotCls}
          />
        </div>
      </div>
    </div>
  );
};
