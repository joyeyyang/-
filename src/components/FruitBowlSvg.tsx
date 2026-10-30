import React from 'react';

interface FruitBowlSvgProps {
  className?: string;
  size?: number;
}

export const FruitBowlSvg: React.FC<FruitBowlSvgProps> = ({ className = 'w-10 h-10', size = 48 }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Wooden / Glass Bowl base */}
      <path d="M10 28c0 14 9.5 24 22 24s22-10 22-24H10z" />
      <path d="M24 52h16" />
      <path d="M28 52v4h8v-4" />

      {/* Fresh fruit elements overflowing */}
      {/* Watermelon / Melon crescent */}
      <path d="M16 28c1-6 6-12 14-12 3 0 5 1 7 2" />
      <path d="M19 28c1-4 4-8 10-8" strokeDasharray="1 3" />

      {/* Kiwi / Orange Wheel */}
      <circle cx="44" cy="22" r="7" />
      <circle cx="44" cy="22" r="3" strokeDasharray="1 2" />

      {/* Berry / Grape Clusters */}
      <circle cx="28" cy="18" r="3.5" />
      <circle cx="34" cy="21" r="3" />
      <circle cx="23" cy="23" r="2.5" />

      {/* Mint Leaf Accent */}
      <path d="M32 14c-2-4 1-8 6-8-1 4-3 7-6 8z" />
      <path d="M34 10c-1 2-2 3-3 4" />

      {/* Dessert Spoon / Wooden Stick */}
      <line x1="49" y1="11" x2="38" y2="28" />
      <path d="M49 11c1.5-1.5 3.5-1.5 5 0s1.5 3.5 0 5l-2.5 2.5" />
    </svg>
  );
};
