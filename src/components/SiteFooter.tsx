import React from 'react';

/** 全站共用頁尾：每一頁底部都顯示作者標示 */
export const SiteFooter: React.FC<{ className?: string }> = ({ className = '' }) => (
  <footer className={`py-4 text-center text-[11px] text-stone-400 bg-stone-50 ${className}`}>
    作者：楊知頤、林中取
  </footer>
);
