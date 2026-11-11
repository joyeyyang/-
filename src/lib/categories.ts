export const DEFAULT_CATEGORIES: Record<string, string> = {
  bowl: '經典水果碗', addon: '特選加料', beverage: '冷飲良品', other: '其他',
};
export const categoryLabel = (category: string): string =>
  DEFAULT_CATEGORIES[category] ?? category.replace(/^custom:/, '');
