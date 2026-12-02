import React from 'react';
import { Category } from '../types';
import { CATEGORY_TILE_BG } from '../utils/categoryStyles';

interface ProductTileProps {
  name: string;
  category: Category;
  imageUrl?: string | null;
  size?: 'sm' | 'md';
}

export const ProductTile: React.FC<ProductTileProps> = ({
  name,
  category,
  imageUrl,
  size = 'md',
}) => {
  const brandWord = name.split(' ')[0].slice(0, 10);
  const bg = CATEGORY_TILE_BG[category] || '#F3F1EA';
  const dim = size === 'sm' ? 'w-12 h-12 text-xs' : 'w-full h-24 text-sm';

  if (imageUrl) {
    return (
      <div
        className={`${dim} rounded-xl border border-borderWarm bg-white overflow-hidden flex items-center justify-center shrink-0`}
      >
        <img src={imageUrl} alt={name} className="w-full h-full object-contain p-1" />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: bg }}
      className={`${dim} rounded-xl border border-borderWarm flex flex-col items-center justify-center px-2 text-center font-heading font-bold text-ink shrink-0`}
    >
      <span className="leading-tight break-words">{brandWord}</span>
      {size === 'md' && <span className="text-[11px] font-body font-medium text-muted">{category}</span>}
    </div>
  );
};