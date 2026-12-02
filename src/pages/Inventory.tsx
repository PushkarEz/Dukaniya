import React, { useEffect, useState } from 'react';
import { Search, Plus, Pencil, Image as ImageIcon, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { Header } from '../components/Header';
import { BottomNav } from '../components/BottomNav';
import { DemoBanner } from '../components/DemoBanner';
import { ProductTile } from '../components/ProductTile';
import { Category, Language, Product, Shop } from '../types';
import { STRINGS } from '../i18n/strings';
import { db } from '../firebase';
import { CATEGORIES, CATEGORY_EN } from '../utils/categoryStyles';
import { formatINR } from '../utils/format';

export const Inventory: React.FC<{
  shop: Shop;
  language: Language;
  onToggleLanguage: () => void;
}> = ({ shop, language, onToggleLanguage }) => {
  const t = STRINGS[language];
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);

  useEffect(() => {
    return onSnapshot(collection(db, 'shops', shop.id, 'products'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Product[];
      list.sort((a, b) => a.name.localeCompare(b.name));
      setProducts(list);
    });
  }, [shop.id]);

  const filtered = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesCat = selectedCat === 'ALL' || p.category === selectedCat;
    return matchesSearch && matchesCat;
  });

  const toggleStock = async (p: Product) => {
    await updateDoc(doc(db, 'shops', shop.id, 'products', p.id), {
      inStock: !p.inStock,
      updatedAt: Date.now(),
    });
  };

  const fetchPhoto = async (p: Product) => {
    try {
      setLoadingPhotoId(p.id);
      const res = await fetch(`/api/product-image?q=${encodeURIComponent(p.name)}`);
      const data = await res.json();
      if (data.imageUrl) {
        await updateDoc(doc(db, 'shops', shop.id, 'products', p.id), {
          imageUrl: data.imageUrl,
        });
      }
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;

    if (editing.id) {
      await updateDoc(doc(db, 'shops', shop.id, 'products', editing.id), {
        name: editing.name,
        category: editing.category || 'अन्य',
        price: Number(editing.price) || 0,
        unit: editing.unit || '1 pc',
        updatedAt: Date.now(),
      });
    } else {
      await addDoc(collection(db, 'shops', shop.id, 'products'), {
        name: editing.name,
        category: editing.category || 'अन्य',
        price: Number(editing.price) || 0,
        unit: editing.unit || '1 pc',
        inStock: true,
        updatedAt: Date.now(),
      });
    }
    setEditing(null);
  };

  const removeProduct = async (id: string) => {
    await deleteDoc(doc(db, 'shops', shop.id, 'products', id));
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-24">
      <Header
        title={t.inventoryTitle}
        subtitle={`${products.length} ${t.itemsCount}`}
        language={language}
        onToggleLanguage={onToggleLanguage}
      />
      <DemoBanner language={language} isDemo={shop.isDemo} />

      <main className="p-4 space-y-3">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-borderWarm bg-white"
            />
          </div>
          <button
            onClick={() =>
              setEditing({ name: '', category: 'अन्य', price: 0, unit: '1 pc', inStock: true })
            }
            className="tap-target px-3.5 rounded-xl bg-brandGreen text-white font-bold text-sm flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addManual}</span>
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCat('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 min-h-[36px] ${
              selectedCat === 'ALL'
                ? 'bg-brandGreen text-white border-brandGreen'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.allCategories}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 min-h-[36px] ${
                selectedCat === cat
                  ? 'bg-brandGreen text-white border-brandGreen'
                  : 'bg-white border-borderWarm text-ink'
              }`}
            >
              {language === 'en' ? CATEGORY_EN[cat] : cat}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {filtered.map((p) => (
            <div key={p.id} className="card-base p-3 flex items-center gap-3">
              <ProductTile name={p.name} category={p.category} imageUrl={p.imageUrl} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="font-heading font-bold text-base truncate">{p.name}</p>
                <p className="text-xs text-muted">
                  {p.unit} · <strong className="text-ink">{formatINR(p.price)}</strong>
                  {p.discountPercent ? ` (-${p.discountPercent}%)` : ''}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  {!p.imageUrl && (
                    <button
                      onClick={() => fetchPhoto(p)}
                      disabled={loadingPhotoId === p.id}
                      className="text-xs text-brandGreen font-bold inline-flex items-center gap-1"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{loadingPhotoId === p.id ? '...' : t.fetchPhoto}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => toggleStock(p)}
                  className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold border ${
                    p.inStock
                      ? 'bg-brandGreen text-white border-brandGreen'
                      : 'bg-danger-bg text-danger border-danger'
                  }`}
                >
                  {p.inStock ? t.inStock : t.outOfStock}
                </button>
                <button
                  onClick={() => setEditing(p)}
                  aria-label="Edit"
                  className="tap-target flex items-center justify-center rounded-xl border border-borderWarm"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => removeProduct(p.id)}
                  aria-label="Delete"
                  className="tap-target flex items-center justify-center rounded-xl border border-borderWarm text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>

      {editing && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <form onSubmit={saveEdit} className="card-base w-full max-w-sm p-5 space-y-3">
            <h3 className="font-heading text-xl font-bold">{editing.id ? 'Edit' : t.addManual}</h3>
            <input
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Product Name"
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                value={editing.price ?? 0}
                onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                placeholder="₹ Price"
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm"
              />
              <input
                required
                value={editing.unit || ''}
                onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                placeholder="100g / 1L"
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm"
              />
            </div>
            <select
              value={editing.category || 'अन्य'}
              onChange={(e) => setEditing({ ...editing, category: e.target.value as Category })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {language === 'en' ? CATEGORY_EN[c] : c}
                </option>
              ))}
            </select>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 tap-target rounded-xl border border-borderWarm font-bold"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 tap-target rounded-xl bg-brandGreen text-white font-bold"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      <BottomNav language={language} />
    </div>
  );
};