import { doc, setDoc, collection, writeBatch, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { Order, Product, Shop, UdhaarCustomer } from './types';

export const DEMO_PRODUCTS: Omit<Product, 'id'>[] = [
  { name: 'Parle-G', category: 'बिस्किट', price: 10, unit: '100g', inStock: true, updatedAt: Date.now() },
  { name: 'Maggi', category: 'नूडल्स', price: 14, unit: '70g', inStock: false, updatedAt: Date.now() },
  { name: 'Amul बटर', category: 'डेयरी', price: 55, unit: '100g', inStock: true, updatedAt: Date.now() },
  { name: 'Amul Taaza दूध', category: 'डेयरी', price: 27, unit: '500ml', inStock: true, updatedAt: Date.now() },
  { name: 'Tata नमक', category: 'मसाले', price: 28, unit: '1kg', inStock: true, updatedAt: Date.now() },
  { name: 'Britannia ब्रेड', category: 'अन्य', price: 45, unit: '400g', inStock: true, updatedAt: Date.now() },
  { name: 'Fortune तेल', category: 'अनाज', price: 165, unit: '1L', inStock: true, updatedAt: Date.now() },
  { name: 'Surf Excel', category: 'साबुन', price: 99, unit: '500g', inStock: true, updatedAt: Date.now() },
];

export const DEMO_PUBLIC_SHOP: Shop = {
  id: 'demo-sharma-kirana',
  ownerUid: 'demo-showcase',
  name: 'शर्मा किराना स्टोर',
  ownerName: 'रमेश',
  whatsapp: '9423404173',
  upiId: 'demo@upi',
  area: 'दादर वेस्ट, मुंबई',
  radiusKm: 2,
  isDemo: true,
  createdAt: Date.now(),
};

const DAY_MS = 86_400_000;

export async function createSeededDemoShop(ownerUid: string): Promise<string> {
  const shopRef = doc(collection(db, 'shops'));
  const shopId = shopRef.id;
  const now = Date.now();

  await setDoc(shopRef, {
    ownerUid,
    name: 'शर्मा किराना स्टोर',
    ownerName: 'रमेश',
    whatsapp: '9423404173',
    upiId: 'demo@upi',
    area: 'दादर वेस्ट, मुंबई',
    radiusKm: 2,
    isDemo: true,
    createdAt: now,
  });

  const batch = writeBatch(db);

  DEMO_PRODUCTS.forEach((p, idx) => {
    const prodRef = doc(db, 'shops', shopId, 'products', `prod-${idx + 1}`);
    batch.set(prodRef, p);
  });

  const demoOrders: Omit<Order, 'id'>[] = [
    {
      shortId: '1042',
      customerName: 'प्रिया शर्मा',
      customerPhone: '9820112233',
      deliveryType: 'delivery',
      address: 'फ्लैट 402, शांति निकेतन, दादर वेस्ट',
      items: [
        { productId: 'prod-3', name: 'Amul बटर', price: 55, unit: '100g', qty: 1 },
        { productId: 'prod-4', name: 'Amul Taaza दूध', price: 27, unit: '500ml', qty: 2 },
        { productId: 'prod-6', name: 'Britannia ब्रेड', price: 45, unit: '400g', qty: 1 },
      ],
      total: 154,
      status: 'pending',
      paid: false,
      createdAt: now - 15 * 60_000,
    },
    {
      shortId: '1043',
      customerName: 'रोहित पाटील',
      customerPhone: '9819445566',
      deliveryType: 'pickup',
      address: '',
      items: [
        { productId: 'prod-7', name: 'Fortune तेल', price: 165, unit: '1L', qty: 1 },
        { productId: 'prod-5', name: 'Tata नमक', price: 28, unit: '1kg', qty: 1 },
      ],
      total: 193,
      status: 'pending',
      paid: false,
      createdAt: now - 40 * 60_000,
    },
  ];

  demoOrders.forEach((o, idx) => {
    batch.set(doc(db, 'shops', shopId, 'orders', `ord-${idx + 1}`), o);
  });

  const demoUdhaar: Array<{ name: string; totalDue: number; daysAgo: number }> = [
    { name: 'राजेश गुप्ता', totalDue: 850, daysAgo: 22 },
    { name: 'मीना जाधव', totalDue: 620, daysAgo: 18 },
    { name: 'अमित शेख', totalDue: 410, daysAgo: 9 },
    { name: 'सुनीता पाटिल', totalDue: 300, daysAgo: 4 },
    { name: 'विजय मोरे', totalDue: 160, daysAgo: 2 },
  ];

  demoUdhaar.forEach((c, idx) => {
    const custId = `cust-${idx + 1}`;
    const oldest = now - c.daysAgo * DAY_MS;
    batch.set(doc(db, 'shops', shopId, 'customers', custId), {
      name: c.name,
      totalDue: c.totalDue,
      oldestUnpaidAt: oldest,
      updatedAt: oldest,
    } satisfies Omit<UdhaarCustomer, 'id'>);

    batch.set(doc(db, 'shops', shopId, 'customers', custId, 'transactions', 'tx-1'), {
      type: 'credit',
      amount: c.totalDue,
      note: 'राशन उधार',
      date: new Date(oldest).toISOString().slice(0, 10),
      createdAt: oldest,
    });
  });

  await batch.commit();
  return shopId;
}

export async function ensurePublicDemoStorefront(): Promise<void> {
  const ref = doc(db, 'shops', 'demo-sharma-kirana');
  const snap = await getDoc(ref);
  if (snap.exists()) return;

  await setDoc(ref, DEMO_PUBLIC_SHOP);
  const batch = writeBatch(db);
  DEMO_PRODUCTS.forEach((p, idx) => {
    batch.set(doc(db, 'shops', 'demo-sharma-kirana', 'products', `prod-${idx + 1}`), p);
  });
  await batch.commit();
}