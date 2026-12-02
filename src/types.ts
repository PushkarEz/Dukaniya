export type Language = 'hi' | 'en';

export type Category =
  | 'डेयरी'
  | 'बिस्किट'
  | 'नूडल्स'
  | 'मसाले'
  | 'अनाज'
  | 'पेय'
  | 'साबुन'
  | 'अन्य';

export interface Shop {
  id: string;
  ownerUid: string;
  name: string;
  ownerName: string;
  whatsapp: string;
  upiId: string;
  area: string;
  radiusKm: number;
  isOpen?: boolean;
  isDemo?: boolean;
  createdAt: number;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  unit: string;
  inStock: boolean;
  discountPercent?: number | null;
  imageUrl?: string | null;
  updatedAt: number;
}

export type OrderStatus = 'pending' | 'accepted' | 'packed' | 'dispatched' | 'completed';

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  unit: string;
  qty: number;
}

export interface Order {
  id: string;
  shortId: string;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup';
  address: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  paid: boolean;
  paymentMethod?: 'upi_now' | 'cod';
  upiRef?: string;
  addedToUdhaar?: boolean;
  createdAt: number;
}

export interface UdhaarCustomer {
  id: string;
  name: string;
  phone?: string;
  totalDue: number;
  oldestUnpaidAt: number;
  updatedAt: number;
}

export interface UdhaarTransaction {
  id: string;
  type: 'credit' | 'payment';
  amount: number;
  note?: string;
  date: string;
  createdAt: number;
}

export interface ParsedCatalogAction {
  id: string;
  type: 'add' | 'update_price' | 'out_of_stock' | 'back_in_stock' | 'remove' | 'discount';
  productName: string;
  matchedProductId: string | null;
  category: Category;
  price: number | null;
  unit: string | null;
  discountPercent: number | null;
  appliesToCategory: string | null;
  confidence: number;
}

export interface ParsedLedgerEntry {
  id: string;
  customerName: string;
  amount: number;
  date: string | null;
  type: 'credit' | 'payment';
  confidence: number;
}