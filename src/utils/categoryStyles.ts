import { Category } from '../types';

export const CATEGORIES: Category[] = [
  'डेयरी',
  'बिस्किट',
  'नूडल्स',
  'मसाले',
  'अनाज',
  'पेय',
  'साबुन',
  'अन्य',
];

export const CATEGORY_EN: Record<Category, string> = {
  डेयरी: 'Dairy',
  बिस्किट: 'Biscuits',
  नूडल्स: 'Noodles',
  मसाले: 'Spices',
  अनाज: 'Grains',
  पेय: 'Drinks',
  साबुन: 'Soap & Care',
  अन्य: 'Other',
};

export const CATEGORY_TILE_BG: Record<Category, string> = {
  डेयरी: '#E6F4EA',
  बिस्किट: '#FDF0C4',
  नूडल्स: '#FEE4E2',
  मसाले: '#FCE8D5',
  अनाज: '#EFEBE0',
  पेय: '#E0F2FE',
  साबुन: '#EDE9FE',
  अन्य: '#F3F1EA',
};